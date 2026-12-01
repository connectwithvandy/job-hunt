"use node";

// Reads one company's careers board. Most systems publish open roles as free public JSON, no key.

import { request as httpsRequest } from "node:https";
import type { CareerBoard } from "./careerBoards";
import { htmlToText, titleMatches } from "./sources";
import { coreTitles } from "./salesRoles";

export type CareerJob = {
  externalId: string;
  company: string;
  title: string;
  location: string;
  workSetting?: string;
  salary?: string;
  postedAt?: string;
  url: string;
  description?: string;
};

// Descriptions are kept short: scoring needs the gist, the full text is one click away.
// Drops half an emoji left at the cut, which the database refuses.
const cut = (text?: string | null) => (text ? text.slice(0, 4000).replace(/[\uD800-\uDBFF]$/, "") : undefined);
const unescape = (html: string) => html.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return (await res.json()) as T;
}

type AshbyJob = {
  id: string; title: string; location?: string; secondaryLocations?: { location: string }[]; isRemote?: boolean; isListed?: boolean;
  jobUrl: string; publishedAt?: string; descriptionPlain?: string;
  shouldDisplayCompensationOnJobPostings?: boolean; compensation?: { compensationTierSummary?: string };
};

type GreenhouseJob = { id: number; title: string; absolute_url: string; location?: { name?: string }; first_published?: string; updated_at?: string; content?: string };

type LeverJob = {
  id: string; text: string; hostedUrl: string; createdAt?: number; workplaceType?: string;
  categories?: { location?: string; allLocations?: string[] };
  descriptionPlain?: string; lists?: { text: string; content: string }[]; additionalPlain?: string;
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
};

type WorkdayHit = { title: string; externalPath: string };
type WorkdayJob = {
  title: string; jobDescription?: string; location?: string; additionalLocations?: string[]; remoteType?: string;
  startDate?: string; externalUrl: string; country?: { descriptor?: string };
};

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * One plain HTTPS request through Node's own client, not fetch(). 23 Nov: Workday's Cloudflare shield answers
 * every fetch() with a 429 "challenge" page (header cf-mitigated: challenge), whatever the headers or speed,
 * while the same request from Node's https module or curl gets 200. That, not reading too fast, was why every
 * Workday board "answered 429" from 17 Nov on.
 */
function nodeRequest(url: string, body?: unknown): Promise<{ status: number; text: string; retryAfter: string | null }> {
  const data = body === undefined ? undefined : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      url,
      {
        method: data ? "POST" : "GET",
        headers: { Accept: "application/json", ...(data ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) } : {}) },
        timeout: 30_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8"), retryAfter: (res.headers["retry-after"] as string | undefined) ?? null }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error(`${new URL(url).host} timed out`)));
    req.on("error", reject);
    req.end(data);
  });
}

/** One Workday request, retried after a pause when it answers 429 (too many requests). */
async function workdayCall<T>(url: string, body?: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await nodeRequest(url, body);
    if (res.status >= 200 && res.status < 300) return JSON.parse(res.text) as T;
    // One retry only. 18 Nov: every Workday board still answered 429 after 3 waited retries, so the waits
    // (about 30s a board, 16 boards, 3 reads a day) were paid server time that brought nothing.
    if (res.status !== 429 || attempt >= 1) throw new Error(`${new URL(url).host} answered ${res.status}`);
    const wait = Number(res.retryAfter);
    await pause(Number.isFinite(wait) && wait > 0 ? Math.min(wait, 30) * 1000 : 5_000 * (attempt + 1));
  }
}

type WorkdayFacet = { facetParameter?: string; descriptor?: string; id?: string; count?: number; values?: WorkdayFacet[] };

/** The location filter values meaning India, under whichever filter name this company's site uses. */
export function indiaFacet(facets: WorkdayFacet[]): { param: string; ids: string[] } | null {
  // Ids are grouped under the filter name closest to them. Some sites nest filters: Adobe's "locationMainGroup"
  // holds "locationCountry" and "locations", and sending an India id under the outer name answers 400 (21 Nov).
  const byParam = new Map<string, { ids: string[]; count: number }>();
  const walk = (vals: WorkdayFacet[] = [], param: string | undefined) => {
    for (const x of vals) {
      if (param && x.id && /\bindia\b/i.test(x.descriptor ?? "")) {
        const g = byParam.get(param) ?? { ids: [], count: 0 };
        g.ids.push(x.id);
        g.count += x.count ?? 0;
        byParam.set(param, g);
      }
      walk(x.values, x.facetParameter ?? param);
    }
  };
  for (const f of facets) walk(f.values, f.facetParameter);
  let best: { param: string; ids: string[]; count: number } | null = null;
  for (const [param, g] of byParam) if (!best || g.count > best.count) best = { param, ...g };
  return best && { param: best.param, ids: best.ids };
}

/**
 * Workday has no public full list, but its search takes a location filter. So it asks once for every India
 * role (pages of 20, one request at a time) and checks titles here. Until 17 Nov it searched each of ~117
 * titles at once, up to 234 requests per company, and every Workday site answered 429. Roles already saved
 * (`known`) come back as ids only.
 */
async function readWorkday(board: CareerBoard, titles: string[], known: Set<string>): Promise<(CareerJob | { externalId: string; known: true })[]> {
  const [host, tenant, site] = board.slug.split("/");
  const base = `https://${host}.myworkdayjobs.com/wday/cxs/${tenant}/${site}`;
  const hits = new Map<string, WorkdayHit>();
  type Page = { total?: number; jobPostings?: WorkdayHit[]; facets?: WorkdayFacet[] };
  const first = await workdayCall<Page>(`${base}/jobs`, { appliedFacets: {}, limit: 20, offset: 0, searchText: "" });
  const india = indiaFacet(first.facets ?? []);
  // No India filter on this site: search the word instead, which matches the location text.
  const query = india ? { appliedFacets: { [india.param]: india.ids }, searchText: "" } : { appliedFacets: {}, searchText: "India" };
  // Ten pages (200 roles) covers India at every company on the list.
  for (let offset = 0; offset < 200; offset += 20) {
    if (offset) await pause(400);
    const page = await workdayCall<Page>(`${base}/jobs`, { ...query, limit: 20, offset });
    // Some sites (HPE) list a row with no title, which would stop the whole board.
    for (const h of page.jobPostings ?? []) if (h.title && h.externalPath && titles.some((t) => titleMatches(t, h.title))) hits.set(h.externalPath, h);
    if ((page.jobPostings ?? []).length < 20) break;
  }
  const open = async (h: WorkdayHit): Promise<CareerJob | { externalId: string; known: true }> => {
    const externalId = `workday:${board.slug}:${h.externalPath}`;
    if (known.has(externalId)) return { externalId, known: true };
    const j = (await workdayCall<{ jobPostingInfo: WorkdayJob }>(`${base}${h.externalPath}`)).jobPostingInfo;
    const places = [j.location, ...(j.additionalLocations ?? []), j.country?.descriptor].filter(Boolean).join("; ");
    const remote = /remote/i.test(`${j.remoteType ?? ""} ${places}`);
    return {
      externalId,
      company: board.name,
      title: j.title.trim(),
      location: places || "Not listed",
      workSetting: remote ? "remote" : undefined,
      postedAt: j.startDate,
      url: j.externalUrl,
      description: cut(j.jobDescription && htmlToText(j.jobDescription)),
    };
  };
  const list = [...hits.values()].slice(0, 80);
  const out: (CareerJob | { externalId: string; known: true })[] = [];
  for (let i = 0; i < list.length; i += 3) out.push(...(await Promise.all(list.slice(i, i + 3).map(open))));
  return out;
}

type EightfoldPosition = { id: number; name: string; locations?: string[]; positionUrl?: string; postedTs?: number; workLocationOption?: string };

/**
 * Eightfold (Autodesk's careers site): its public search takes a location, so one India search, ten roles a
 * page. Slug is "host|domain", like "jobs.autodesk.com|autodesk.com".
 */
async function readEightfold(board: CareerBoard, titles: string[]): Promise<CareerJob[]> {
  const [host, domain] = board.slug.split("|");
  const out: CareerJob[] = [];
  for (let start = 0; start < 300; start += 10) {
    const res = await fetch(`https://${host}/api/pcsx/search?domain=${encodeURIComponent(domain)}&query=&location=India&start=${start}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`${host} answered ${res.status}`);
    const positions = ((await res.json()) as { data?: { positions?: EightfoldPosition[] } }).data?.positions ?? [];
    for (const p of positions) {
      if (titles.length && !titles.some((t) => titleMatches(t, p.name))) continue;
      const remote = p.workLocationOption === "remote_local" || p.workLocationOption === "remote";
      out.push({
        externalId: `eightfold:${domain}:${p.id}`,
        company: board.name,
        title: p.name.trim(),
        location: (p.locations ?? []).join("; ") || "India",
        workSetting: remote ? "remote" : p.workLocationOption === "hybrid" ? "hybrid" : undefined,
        postedAt: p.postedTs ? new Date(p.postedTs * 1000).toISOString() : undefined,
        url: `https://${host}${p.positionUrl ?? `/careers/job/${p.id}`}`,
      });
    }
    if (positions.length < 10) break;
  }
  return out;
}

type KekaJob = {
  id: string | number; title: string; description?: string; publishedOn?: string;
  jobLocations?: { name?: string; city?: string; countryName?: string }[];
};

/** Keka's careers page names the company's board id; the open roles come from that board. */
async function readKeka(board: CareerBoard): Promise<CareerJob[]> {
  const base = `https://${board.slug}.keka.com/careers`;
  const page = await fetch(base, { signal: AbortSignal.timeout(30_000) });
  if (!page.ok) throw new Error(`${board.slug}.keka.com answered ${page.status}`);
  const boardId = (await page.text()).match(/ats\/documents\/([0-9a-f-]{36})\//)?.[1];
  if (!boardId) throw new Error(`${board.slug}.keka.com has no careers board`);
  const jobs = await getJson<KekaJob[]>(`${base}/api/embedjobs/default/active/${boardId}`);
  return jobs.map((j) => {
    const places = [...new Set((j.jobLocations ?? []).flatMap((l) => [l.city || l.name, l.countryName]).filter(Boolean))].join("; ");
    const remote = /remote/i.test(places);
    return {
      externalId: `keka:${board.slug}:${j.id}`,
      company: board.name,
      title: j.title.trim(),
      location: places || "Not listed",
      workSetting: remote ? "remote" : undefined,
      postedAt: j.publishedOn,
      url: `${base}/jobdetails/${j.id}`,
      description: cut(j.description && htmlToText(j.description)),
    };
  });
}

type ZohoJob = {
  id: string; Posting_Title?: string; Job_Opening_Name?: string; City?: string; State?: string; Country?: string;
  Remote_Job?: boolean; Job_Description?: string; Date_Opened?: string; Publish?: boolean;
};

/** Zoho Recruit puts the open roles in the careers page itself, as a hidden list. */
async function readZoho(board: CareerBoard): Promise<CareerJob[]> {
  const base = `https://${board.slug}/jobs/Careers`;
  const res = await fetch(base, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${board.slug} answered ${res.status}`);
  const page = await res.text();
  const raw = page.match(/<input[^>]*id="jobs"[^>]*value="([^"]*)"/)?.[1] ?? page.match(/value="([^"]*)"[^>]*id="jobs"/)?.[1];
  if (!raw) throw new Error(`${board.slug} has no careers list`);
  const jobs = JSON.parse(unescape(raw).replace(/&#34;/g, '"')) as ZohoJob[];
  return jobs.filter((j) => j.Publish !== false).map((j) => {
    const title = (j.Posting_Title || j.Job_Opening_Name || "").trim();
    const places = [...new Set([j.City, j.State, j.Country].filter(Boolean))].join(", ");
    return {
      externalId: `zoho:${board.slug}:${j.id}`,
      company: board.name,
      title,
      location: j.Remote_Job ? `${places || "Anywhere"} (Remote)` : places || "Not listed",
      workSetting: j.Remote_Job ? "remote" : undefined,
      postedAt: j.Date_Opened,
      url: `${base}/${j.id}/${title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
      description: cut(j.Job_Description && htmlToText(j.Job_Description)),
    };
  }).filter((j) => j.title);
}

/** Freshteam has no feed, but its careers page lists each role with its place in plain HTML. */
async function readFreshteam(board: CareerBoard): Promise<CareerJob[]> {
  const base = `https://${board.slug}.freshteam.com`;
  const res = await fetch(`${base}/jobs`, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${board.slug}.freshteam.com answered ${res.status}`);
  const page = await res.text();
  if (page.includes("couldn't find")) throw new Error(`${board.slug}.freshteam.com has no careers page`);
  const out: CareerJob[] = [];
  const re = /<a href="(\/jobs\/([A-Za-z0-9_-]+)\/[^"]*)"[^>]*data-portal-location="([^"]*)"[^>]*data-portal-remote-location=(true|false)[^>]*>([\s\S]*?)<\/a>/g;
  for (const m of page.matchAll(re)) {
    const title = htmlToText(m[5].match(/class="job-title">([\s\S]*?)<\/div>/)?.[1] ?? "");
    if (!title) continue;
    const remote = m[4] === "true";
    out.push({
      externalId: `freshteam:${board.slug}:${m[2]}`,
      company: board.name,
      title,
      location: remote ? `${m[3] || "Anywhere"} (Remote)` : m[3] || "Not listed",
      workSetting: remote ? "remote" : undefined,
      url: `${base}${m[1]}`,
      // Only the opening lines are on the list page; the full text is a click away.
      description: cut(htmlToText(m[5].match(/class="job-desc[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? "")),
    });
  }
  return out;
}

type SmartRecruitersHit = { id: string; name: string; releasedDate?: string; location?: { city?: string; country?: string; remote?: boolean; fullLocation?: string } };
type SmartRecruitersJob = { postingUrl: string; jobAd?: { sections?: Record<string, { text?: string } | undefined> } };

/**
 * SmartRecruiters lists roles in pages of 100, without descriptions. Each new role is opened for its
 * description; roles already saved (`known`) come back as ids only.
 */
async function readSmartRecruiters(board: CareerBoard, known: Set<string>): Promise<(CareerJob | { externalId: string; known: true })[]> {
  const base = `https://api.smartrecruiters.com/v1/companies/${board.slug}/postings`;
  const hits: SmartRecruitersHit[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = await getJson<{ totalFound: number; content: SmartRecruitersHit[] }>(`${base}?limit=100&offset=${offset}`);
    hits.push(...page.content);
    if (page.content.length < 100) break;
  }
  const open = async (h: SmartRecruitersHit): Promise<CareerJob | { externalId: string; known: true }> => {
    const externalId = `smartrecruiters:${board.slug}:${h.id}`;
    if (known.has(externalId)) return { externalId, known: true };
    const j = await getJson<SmartRecruitersJob>(`${base}/${h.id}`);
    const s = j.jobAd?.sections ?? {};
    const text = [s.jobDescription?.text, s.qualifications?.text].filter(Boolean).join("\n\n");
    // The full place is "city, region code, country"; the region code is left out.
    const country = h.location?.fullLocation?.split(",").pop()?.trim() || h.location?.country?.toUpperCase();
    const places = [...new Set([h.location?.city, country].filter(Boolean))].join(", ");
    const remote = !!h.location?.remote;
    return {
      externalId,
      company: board.name,
      title: h.name.trim(),
      location: remote ? `${places || "Anywhere"} (Remote)` : places || "Not listed",
      workSetting: remote ? "remote" : undefined,
      postedAt: h.releasedDate,
      url: j.postingUrl,
      description: cut(text && htmlToText(text)),
    };
  };
  const list = hits.slice(0, 300);
  const out: (CareerJob | { externalId: string; known: true })[] = [];
  for (let i = 0; i < list.length; i += 8) out.push(...(await Promise.all(list.slice(i, i + 8).map(open))));
  return out;
}

type RipplingHit = { uuid: string; name: string; url: string; workLocation?: { label?: string } };
type RipplingJob = { description?: Record<string, string | null>; workLocations?: string[]; createdOn?: string; url: string };

/**
 * Rippling lists every role in one go, without descriptions, and big companies list hundreds. So only titles
 * someone's tracks ask for are opened for their description; roles already saved (`known`) come back as ids only.
 */
async function readRippling(board: CareerBoard, titles: string[], known: Set<string>): Promise<(CareerJob | { externalId: string; known: true })[]> {
  const base = `https://api.rippling.com/platform/api/ats/v1/board/${board.slug}/jobs`;
  const hits = await getJson<RipplingHit[]>(base);
  const wanted = titles.length ? hits.filter((h) => titles.some((t) => titleMatches(t, h.name.trim()))) : hits;
  const open = async (h: RipplingHit): Promise<CareerJob | { externalId: string; known: true }> => {
    const externalId = `rippling:${board.slug}:${h.uuid}`;
    if (known.has(externalId)) return { externalId, known: true };
    const j = await getJson<RipplingJob>(`${base}/${h.uuid}`);
    const places = [...new Set([h.workLocation?.label, ...(j.workLocations ?? [])].filter(Boolean))].join("; ");
    const remote = /remote/i.test(places);
    const text = Object.values(j.description ?? {}).filter(Boolean).join("\n\n");
    return {
      externalId,
      company: board.name,
      title: h.name.trim(),
      location: places || "Not listed",
      workSetting: remote ? "remote" : undefined,
      postedAt: j.createdOn,
      url: j.url || h.url,
      description: cut(text && htmlToText(text)),
    };
  };
  const list = wanted.slice(0, 300);
  const out: (CareerJob | { externalId: string; known: true })[] = [];
  for (let i = 0; i < list.length; i += 8) out.push(...(await Promise.all(list.slice(i, i + 8).map(open))));
  return out;
}

/**
 * Google's careers site has no feed, but each search page carries its results as data inside the page.
 * It's searched for each title in India only; the description comes with the result.
 */
async function readGoogle(board: CareerBoard, titles: string[]): Promise<CareerJob[]> {
  const jobs = new Map<string, CareerJob>();
  const searchTitle = async (title: string) => {
    // Three pages of 20: the close ones come first, and a short title ("account executive") stands in for its longer ones.
    for (let page = 1; page <= 3; page++) {
      const q = new URLSearchParams({ location: "India", q: title, page: String(page) });
      const res = await fetch(`https://www.google.com/about/careers/applications/jobs/results?${q}`, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`google.com answered ${res.status}`);
      const raw = (await res.text()).match(/AF_initDataCallback\(\{key: 'ds:1'[\s\S]*?data:([\s\S]*?), sideChannel/)?.[1];
      if (!raw) throw new Error("google.com sent no results");
      // Each result is a list: id, title, link, duties, qualifications, …, places, about, …, posted time.
      const found = ((JSON.parse(raw) as unknown[][])[0] ?? []) as unknown[][];
      for (const r of found) {
        const id = String(r[0]);
        const name = String(r[1] ?? "").trim();
        if (!name || !titles.some((t) => titleMatches(t, name))) continue;
        const places = ((r[9] as [string][] | null) ?? []).map((p) => p[0]).filter(Boolean).join("; ");
        const html = (x: unknown) => (Array.isArray(x) && typeof x[1] === "string" ? x[1] : "");
        const posted = (r[12] as [number] | null)?.[0];
        jobs.set(id, {
          externalId: `google:${board.slug}:${id}`,
          company: board.name,
          title: name,
          location: places || "India",
          workSetting: /remote/i.test(places) ? "remote" : undefined,
          postedAt: posted ? new Date(posted * 1000).toISOString() : undefined,
          url: `https://www.google.com/about/careers/applications/jobs/results/${id}`,
          description: cut(htmlToText([html(r[10]), html(r[3]), html(r[4]), html(r[19])].filter(Boolean).join("\n\n"))),
        });
      }
      if (found.length < 20) break;
    }
  };
  // Each search sends a ~1.3 MB page: one per title (74, two pages each) was 164 MB a read (17 Nov).
  await Promise.all(coreTitles(titles).map(searchTitle));
  return [...jobs.values()];
}

type Known = { externalId: string; known: true };

/** Opens up to 300 roles, 8 at a time. */
async function inBatches<T>(items: T[], open: (item: T) => Promise<CareerJob | Known>) {
  const list = items.slice(0, 300);
  const out: (CareerJob | Known)[] = [];
  for (let i = 0; i < list.length; i += 8) out.push(...(await Promise.all(list.slice(i, i + 8).map(open))));
  return out;
}

const placeLine = (places: string, remote: boolean) => (remote ? `${places || "Anywhere"} (Remote)` : places || "Not listed");

type WorkableHit = { shortcode: string; title: string; remote?: boolean; workplace?: string; published?: string; location?: { city?: string; country?: string }; locations?: { city?: string; country?: string }[] };

/**
 * Workable searches its board in pages, without descriptions; each new role is opened for one.
 * Roles already saved (`known`) come back as ids only.
 */
async function readWorkable(board: CareerBoard, known: Set<string>): Promise<(CareerJob | Known)[]> {
  const hits: WorkableHit[] = [];
  let token: string | undefined;
  for (let page = 0; page < 10; page++) {
    const res = await fetch(`https://apply.workable.com/api/v3/accounts/${board.slug}/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "", location: [], department: [], worktype: [], remote: [], ...(token ? { token } : {}) }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`apply.workable.com answered ${res.status}`);
    const body = (await res.json()) as { results: WorkableHit[]; nextPage?: string };
    hits.push(...body.results);
    if (!body.nextPage) break;
    token = body.nextPage;
  }
  return await inBatches(hits, async (h) => {
    const externalId = `workable:${board.slug}:${h.shortcode}`;
    if (known.has(externalId)) return { externalId, known: true };
    const j = await getJson<{ description?: string; requirements?: string }>(`https://apply.workable.com/api/v2/accounts/${board.slug}/jobs/${h.shortcode}`).catch(() => null);
    const places = [...new Set([h.location, ...(h.locations ?? [])].flatMap((l) => [l?.city, l?.country]).filter(Boolean))].join(", ");
    const remote = !!h.remote || h.workplace === "remote";
    return {
      externalId,
      company: board.name,
      title: h.title.trim(),
      location: placeLine(places, remote),
      workSetting: remote ? "remote" : h.workplace === "hybrid" ? "hybrid" : undefined,
      postedAt: h.published,
      url: `https://apply.workable.com/${board.slug}/j/${h.shortcode}/`,
      description: cut(htmlToText([j?.description, j?.requirements].filter(Boolean).join("\n\n"))),
    };
  });
}

type RecruiteeOffer = {
  id: number; title: string; location?: string; city?: string; country?: string; remote?: boolean; hybrid?: boolean;
  careers_url: string; published_at?: string; description?: string; requirements?: string; status?: string;
};

/** Recruitee lists every open role with its description in one public feed. */
async function readRecruitee(board: CareerBoard): Promise<CareerJob[]> {
  const { offers } = await getJson<{ offers: RecruiteeOffer[] }>(`https://${board.slug}.recruitee.com/api/offers/`);
  return offers.filter((o) => !o.status || o.status === "published").map((o) => {
    const places = o.location || [o.city, o.country].filter(Boolean).join(", ");
    const remote = !!o.remote;
    return {
      externalId: `recruitee:${board.slug}:${o.id}`,
      company: board.name,
      title: o.title.trim(),
      location: placeLine(places, remote),
      workSetting: remote ? "remote" : o.hybrid ? "hybrid" : undefined,
      // "2026-11-11 13:21:40 UTC" as a standard date.
      postedAt: o.published_at && !Number.isNaN(Date.parse(o.published_at.replace(" UTC", "Z").replace(" ", "T"))) ? new Date(o.published_at.replace(" UTC", "Z").replace(" ", "T")).toISOString() : undefined,
      url: o.careers_url,
      description: cut(htmlToText([o.description, o.requirements].filter(Boolean).join("\n\n"))),
    };
  });
}

type RecruiterboxOpening = {
  id: string;
  title: string;
  description?: string;
  location?: { city?: string | null; state?: string | null; country?: string | null };
  hosted_url: string;
  allows_remote?: boolean;
};

/**
 * Recruiterbox (now Trakstar Hire) has a public list of openings with descriptions. The slug is the client name.
 * Ten at a time: a bigger page arrived cut off mid-description (Whatfix, 17 Nov).
 */
async function readRecruiterbox(board: CareerBoard): Promise<CareerJob[]> {
  const out: CareerJob[] = [];
  for (let offset = 0; offset < 500; offset += 10) {
    const page = await getJson<{ meta: { total: number }; objects: RecruiterboxOpening[] }>(
      `https://jsapi.recruiterbox.com/v1/openings?client_name=${encodeURIComponent(board.slug)}&limit=10&offset=${offset}`,
    );
    for (const o of page.objects) {
      const l = o.location ?? {};
      const places = [l.city, l.state, l.country].filter(Boolean).join(", ");
      out.push({
        externalId: `recruiterbox:${board.slug}:${o.id}`,
        company: board.name,
        title: o.title.trim(),
        location: placeLine(places, !!o.allows_remote),
        workSetting: o.allows_remote ? "remote" : undefined,
        url: o.hosted_url,
        description: cut(o.description && htmlToText(o.description)),
      });
    }
    if (offset + 10 >= page.meta.total || !page.objects.length) break;
  }
  return out;
}

/** Teamtailor has no open feed of JSON, but every careers site has an RSS list with descriptions. The slug is the site's host. */
async function readTeamtailor(board: CareerBoard): Promise<CareerJob[]> {
  const res = await fetch(`https://${board.slug}/jobs.rss`, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${board.slug} answered ${res.status}`);
  const xml = await res.text();
  const tag = (block: string, name: string) => block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1]?.trim() ?? "";
  const out: CareerJob[] = [];
  for (const item of xml.split("<item>").slice(1)) {
    const block = item.split("</item>")[0];
    const title = htmlToText(unescape(tag(block, "title")));
    const link = tag(block, "link");
    if (!title || !link) continue;
    const id = link.match(/\/jobs\/(\d+)/)?.[1] ?? tag(block, "guid");
    const places = [...new Set([...block.matchAll(/<tt:location>([\s\S]*?)<\/tt:location>/g)].flatMap((m) => [tag(m[1], "tt:city"), tag(m[1], "tt:country")]).filter(Boolean))].join(", ");
    const status = tag(block, "remoteStatus").toLowerCase();
    const remote = status === "fully" || status.includes("remote");
    const posted = tag(block, "pubDate");
    out.push({
      externalId: `teamtailor:${board.slug}:${id}`,
      company: board.name,
      title,
      location: placeLine(places, remote),
      workSetting: remote ? "remote" : status === "hybrid" ? "hybrid" : undefined,
      postedAt: posted ? new Date(posted).toISOString() : undefined,
      url: link,
      description: cut(htmlToText(unescape(tag(block, "description")))),
    });
  }
  return out;
}

/** One Michael Page job card from a list page: the link holds the reference, like /job-detail/<slug>/ref/jn-092026-7112812. */
export function michaelPageCards(html: string) {
  const out: { path: string; ref: string; title: string; place: string; hybrid: boolean; summary: string }[] = [];
  for (const block of html.split('<li class="views-row">').slice(1)) {
    const link = block.match(/<h3><a href="(\/job-detail\/[^"]+\/ref\/([a-z0-9-]+))"[^>]*>([\s\S]*?)<\/a>/i);
    if (!link) continue;
    const place = htmlToText(block.match(/class="job-location">([\s\S]*?)<\/div>/)?.[1] ?? "").trim();
    const nature = htmlToText(block.match(/class="job-nature">([\s\S]*?)<\/div>/)?.[1] ?? "");
    const summary = htmlToText(unescape(block.match(/class="job_advert__job-summary-text">([\s\S]*?)<\/div>/)?.[1] ?? ""));
    out.push({ path: link[1], ref: link[2], title: htmlToText(unescape(link[3])).trim(), place, hybrid: /home|hybrid/i.test(nature), summary });
  }
  return out;
}

/** The full description and posting date from a Michael Page job page's schema block. Its JSON has raw line breaks, so it's read by pattern. */
export function michaelPageDetail(html: string) {
  const description = html.match(/"description"\s*:\s*"([\s\S]*?)"\s*,\s*"/)?.[1];
  const posted = html.match(/"datePosted"\s*:\s*"(\d{4}-\d{2}-\d{2})"/)?.[1];
  return { description: description ? htmlToText(unescape(description.replace(/\\u0026/g, "&").replace(/\\\//g, "/"))) : undefined, postedAt: posted };
}

/**
 * Michael Page, a recruitment agency let in on purpose (1 Dec): its India sales list is plain pages of 30. Only
 * roles whose titles someone's tracks ask for are opened, and only new ones, for the description and date.
 * Roles already saved (`known`) come back as ids only. Slug is the job area in the address, like "sales".
 */
async function readMichaelPage(board: CareerBoard, titles: string[], known: Set<string>): Promise<(CareerJob | Known)[]> {
  const base = "https://www.michaelpage.co.in";
  const get = async (url: string) => {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`michaelpage.co.in answered ${res.status}`);
    return await res.text();
  };
  const cards = new Map<string, ReturnType<typeof michaelPageCards>[number]>();
  // ~370 sales roles on 13 pages (1 Dec); 30 pages is a stop, not a target.
  for (let page = 0; page < 30; page++) {
    if (page) await pause(400);
    const found = michaelPageCards(await get(`${base}/jobs/${board.slug}${page ? `?page=${page}` : ""}`));
    for (const c of found) cards.set(c.ref, c);
    if (found.length < 30) break;
  }
  const wanted = [...cards.values()].filter((c) => !titles.length || titles.some((t) => titleMatches(t, c.title)));
  const open = async (c: (typeof wanted)[number]): Promise<CareerJob | Known> => {
    const externalId = `michaelpage:${board.slug}:${c.ref}`;
    if (known.has(externalId)) return { externalId, known: true };
    const detail = await get(`${base}${c.path}`).then(michaelPageDetail, () => ({ description: undefined, postedAt: undefined }));
    return {
      externalId,
      company: board.name,
      title: c.title,
      location: c.place ? `${c.place}, India` : "India",
      workSetting: c.hybrid ? "hybrid" : undefined,
      postedAt: detail.postedAt,
      url: `${base}${c.path}`,
      description: cut(detail.description ?? c.summary),
    };
  };
  const out: (CareerJob | Known)[] = [];
  for (let i = 0; i < wanted.length; i += 3) out.push(...(await Promise.all(wanted.slice(i, i + 3).map(open))));
  return out;
}

type BambooHit ={ id: string; jobOpeningName: string; location?: { city?: string | null; state?: string | null }; atsLocation?: { country?: string | null; city?: string | null }; isRemote?: boolean | null; locationType?: string };

/** BambooHR lists roles without descriptions; each new role is opened for one. Roles already saved come back as ids only. */
async function readBamboo(board: CareerBoard, known: Set<string>): Promise<(CareerJob | Known)[]> {
  const base = `https://${board.slug}.bamboohr.com/careers`;
  const res = await fetch(`${base}/list`, { headers: { Accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(30_000) });
  if (res.status !== 200) throw new Error(`${board.slug}.bamboohr.com answered ${res.status}`);
  const { result } = (await res.json()) as { result: BambooHit[] };
  return await inBatches(result, async (h) => {
    const externalId = `bamboohr:${board.slug}:${h.id}`;
    if (known.has(externalId)) return { externalId, known: true };
    const detail = await fetch(`${base}/${h.id}/detail`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(30_000) })
      .then((r) => (r.ok ? (r.json() as Promise<{ result?: { jobOpening?: { description?: string; datePosted?: string; location?: { addressCountry?: string } } } }>) : null))
      .catch(() => null);
    const job = detail?.result?.jobOpening;
    const places = [...new Set([h.location?.city ?? h.atsLocation?.city, h.location?.state, job?.location?.addressCountry ?? h.atsLocation?.country].filter(Boolean))].join(", ");
    // BambooHR's location types: 0 in office, 1 remote, 2 hybrid.
    const remote = !!h.isRemote || h.locationType === "1";
    return {
      externalId,
      company: board.name,
      title: h.jobOpeningName.trim(),
      location: placeLine(places, remote),
      workSetting: remote ? "remote" : h.locationType === "2" ? "hybrid" : undefined,
      postedAt: job?.datePosted,
      url: `${base}/${h.id}`,
      description: cut(job?.description && htmlToText(job.description)),
    };
  });
}

/** Whether the company has switched off its jobs.ashbyhq.com page (it answers "Page not found"). */
async function ashbyPageOff(slug: string) {
  try {
    const res = await fetch(`https://jobs.ashbyhq.com/${slug}`, { method: "HEAD", signal: AbortSignal.timeout(10_000) });
    return res.status === 404;
  } catch {
    return false;
  }
}

/** Boards with a small public job list, cheap enough to check every 15 minutes. */
// Light-list fingerprints live in boardPrint.ts, which runs in the cheaper default runtime (25 Nov 2026).
export { FAST_ATS, boardKey, fingerprintOf, boardFingerprint } from "./boardPrint";

export async function readBoard(board: CareerBoard, titles: string[] = [], known = new Set<string>()): Promise<(CareerJob | { externalId: string; known: true })[]> {
  if (board.ats === "workday") return await readWorkday(board, titles, known);
  if (board.ats === "eightfold") return await readEightfold(board, titles);
  if (board.ats === "google") return await readGoogle(board, titles);
  if (board.ats === "smartrecruiters") return await readSmartRecruiters(board, known);
  if (board.ats === "rippling") return await readRippling(board, titles, known);
  if (board.ats === "keka") return await readKeka(board);
  if (board.ats === "zoho") return await readZoho(board);
  if (board.ats === "freshteam") return await readFreshteam(board);
  if (board.ats === "workable") return await readWorkable(board, known);
  if (board.ats === "recruitee") return await readRecruitee(board);
  if (board.ats === "teamtailor") return await readTeamtailor(board);
  if (board.ats === "bamboohr") return await readBamboo(board, known);
  if (board.ats === "recruiterbox") return await readRecruiterbox(board);
  if (board.ats === "michaelpage") return await readMichaelPage(board, titles, known);
  const id = (jobId: string | number) => `${board.ats}:${board.slug}:${jobId}`;
  if (board.ats === "ashby") {
    const body = await getJson<{ jobs: AshbyJob[] }>(`https://api.ashbyhq.com/posting-api/job-board/${board.slug}?includeCompensation=true`);
    // Some companies switch off Ashby's hosted page and list jobs on their own site, so Ashby's job links are dead ends.
    const ownSite = board.careersUrl ?? (board.website && (await ashbyPageOff(board.slug)) ? `https://${board.website}/careers` : null);
    return body.jobs.filter((j) => j.isListed !== false).map((j) => {
      const places = [j.location, ...(j.secondaryLocations ?? []).map((s) => s.location)].filter(Boolean).join("; ");
      return {
        externalId: id(j.id),
        company: board.name,
        title: j.title.trim(),
        location: j.isRemote ? `${places || "Anywhere"} (Remote)` : places || "Not listed",
        workSetting: j.isRemote ? "remote" : undefined,
        salary: j.shouldDisplayCompensationOnJobPostings ? j.compensation?.compensationTierSummary || undefined : undefined,
        postedAt: j.publishedAt,
        url: ownSite ?? j.jobUrl,
        description: cut(j.descriptionPlain),
      };
    });
  }
  if (board.ats === "greenhouse") {
    const body = await getJson<{ jobs: GreenhouseJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${board.slug}/jobs?content=true`);
    return body.jobs.map((j) => {
      const location = j.location?.name?.trim() || "Not listed";
      return {
        externalId: id(j.id),
        company: board.name,
        title: j.title.trim(),
        location,
        workSetting: /remote/i.test(location) ? "remote" : undefined,
        postedAt: j.first_published ?? j.updated_at,
        url: j.absolute_url,
        // Greenhouse sends the description as escaped HTML.
        description: cut(j.content && htmlToText(unescape(j.content))),
      };
    });
  }
  const jobs = await getJson<LeverJob[]>(`https://api.lever.co/v0/postings/${board.slug}?mode=json`);
  return jobs.map((j) => {
    const places = [...new Set([j.categories?.location, ...(j.categories?.allLocations ?? [])].filter(Boolean))].join("; ");
    const remote = j.workplaceType === "remote";
    const lists = (j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`).join("\n\n");
    const s = j.salaryRange;
    return {
      externalId: id(j.id),
      company: board.name,
      title: j.text.trim(),
      location: remote ? `${places || "Anywhere"} (Remote)` : places || "Not listed",
      workSetting: remote ? "remote" : undefined,
      salary: s?.min && s?.max ? `${s.currency ?? ""} ${s.min.toLocaleString()} – ${s.max.toLocaleString()}${s.interval ? ` ${s.interval}` : ""}`.trim() : undefined,
      postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : undefined,
      url: j.hostedUrl,
      description: cut([j.descriptionPlain, lists, j.additionalPlain].filter(Boolean).join("\n\n")),
    };
  });
}
