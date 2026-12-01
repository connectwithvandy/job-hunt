// Free growth on autopilot. Each morning the owner gets one small email (sendMorning): anything broken, the LinkedIn
// post saved as a draft (one line), who's waiting, errors, and the strongest open-to-work people to comment on. Each Monday,
// a post about sales roles that keep getting reposted; and anyone let in who hasn't finished setup gets one nudge.
// The posts never name where the jobs come from.
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { api, internal } from "./_generated/api";
import { type ActionCtx, env, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { isOwnerEmail } from "./lib/auth";
import { trialOver } from "./lib/trial";
import { AUTOPILOT_SCORES } from "./lib/defaults";
import { healthSection } from "./lib/health";
import { nightLines } from "./lib/nightStats";
import { aiCostLines, costByFeature } from "./lib/aiPrice";
import { CAREER_BOARDS } from "./lib/careerBoards";
import { companyKey, notPublic, roleKey } from "./lib/company";
import { searchJobs, searchPosts } from "./lib/apify";
import { appUrl, emailOn, feedbackEmail, matchNudgeEmail, noteEmail, sendEmail, setupNudgeEmail, setupReminderEmail } from "./lib/email";
import { MATCH_ACTIVE, MATCH_GAP, MATCH_MAX, matchNudgeDue } from "./lib/matchNudge";
import { bestOf } from "./lib/bestJob";
import { isLender } from "./lib/quickFit";
import { dayCode, postCode } from "./postedJobs";
import { postHook } from "./lib/postLine";
import { type HiringIndex, indexPost } from "./lib/hiringIndex";
import { backOffice, SALES_ROLES, titleMatches } from "./lib/salesRoles";

const DAY = 86_400_000;
const ALL_TITLES = [...new Set(SALES_ROLES.flatMap((r) => r.titles))];

/** A sales job by its title, leaving out finance roles that only borrow sales words. */
export function isSalesTitle(title: string) {
  return !backOffice(title) && ALL_TITLES.some((t) => titleMatches(t, title));
}

const PICKED_COMPANIES = new Set(CAREER_BOARDS.map((b) => companyKey(b.name)));
// Startups hire on these. Big non-tech firms (Dr Reddy's, Equifax) arrive through Workday and SmartRecruiters
// boards found in job links, so a company on those counts only if it was picked by hand.
const STARTUP_BOARD = /(^|\.)(ashbyhq\.com|greenhouse\.io|lever\.co|rippling\.com)(\/|$)/i;

/** A SaaS, tech or AI company, as far as its name and job link can tell: the public post lists only these. */
export function isTechCompany(company: string, title: string, url: string) {
  if (PICKED_COMPANIES.has(companyKey(company))) return true;
  return STARTUP_BOARD.test(url.replace(/^https?:\/\//i, "")) && !isLender(title, company);
}

const ownerEmail = () => (env.OWNER_EMAILS ?? "").split(",").map((s) => s.trim()).filter(Boolean)[0];

/** "Bengaluru, Karnataka, India" or "Pune-Maharashtra-India" as "Bengaluru" / "Pune"; remote roles say "Remote". */
export function place(location: string, workSetting?: string) {
  if (/remote|anywhere/i.test(location) && !/hybrid/i.test(location)) return "Remote";
  // "Hybrid - Bengaluru" or "Remote, India": the first part that names a place. Workday joins with bare dashes.
  const parts = location.split(/[,;|/()]|\s-\s|-(?=[A-Z])/).map((p) => p.trim()).filter(Boolean);
  const city = (parts.find((p) => !/^(hybrid|remote|on-?site|office|india)$/i.test(p)) ?? "India").slice(0, 30);
  return /remote/i.test(workSetting ?? "") ? `${city} or remote` : city;
}

const jobV = v.object({ company: v.string(), title: v.string(), where: v.string(), url: v.string(), externalId: v.optional(v.string()) });

/** True when a job was posted in the last 24 hours. A date with no time counts as the end of that day. */
export function postedInLastDay(postedAt: string | undefined, now: number) {
  const t = postedAt ? Date.parse(postedAt) : NaN;
  if (Number.isNaN(t)) return false;
  return (/^\d{4}-\d{2}-\d{2}$/.test(postedAt!.trim()) ? t + DAY : t) >= now - DAY;
}

/** Which part of the post a job belongs to: SDRs, AEs, sales managers or account managers. Null keeps it out of the post. */
export function postGroup(title: string): "sdr" | "ae" | "manager" | "am" | null {
  // "Lead Generation Virtual Assistant" shares words with an SDR role but is admin work.
  if (/operations|enablement|engineer|marketing|partner|channel|customer success|assistant|virtual|catering/i.test(title)) return null;
  // Account managers (added 21 Nov 2026): checked before sales managers, since the title also says "manager".
  if (/\b(account manager|kam)\b/i.test(title)) return "am";
  if (/\b(manager|head|director|vp|vice president|lead)\b/i.test(title)) return /\b(sales|sdr|bdr|business development|revenue)\b/i.test(title) ? "manager" : null;
  // "Senior Account Executive - Inside Sales" closes deals: an AE, though "inside sales" alone reads as SDR work (28 Nov).
  if (/\baccount executive\b/i.test(title)) return "ae";
  if (/\b(sdr|bdr|bde|sales development|business development|inside sales|lead development|market development|account development|outbound sales)\b/i.test(title)) return "sdr";
  if (/\b(account executive|ae|sales executive)\b/i.test(title)) return "ae";
  return null;
}

/** Up to n jobs, half SDRs and half the closing side (AEs and sales managers). A side with too few leaves room for the other. */
export function mixJobs<T extends { title: string }>(jobs: T[], n: number) {
  const groups: Record<"sdr" | "ae" | "manager" | "am", T[]> = { sdr: [], ae: [], manager: [], am: [] };
  for (const j of jobs) {
    const g = postGroup(j.title);
    if (g) groups[g].push(j);
  }
  const turns = ["sdr", "ae", "sdr", "manager", "am"] as const;
  const out: T[] = [];
  for (let i = 0; out.length < n && i < jobs.length * turns.length; i++) {
    const next = groups[turns[i % turns.length]].shift();
    if (next) out.push(next);
  }
  return out;
}

/** One job in the post: title, company and place, then what the job is about and its link (26 Nov 2026).
 * "KAM - Manager (Mumbai)" in Mumbai reads "KAM - Manager": the place is shown once, after the company. */
export function jobLine(j: { company: string; title: string; where: string; url: string; line?: string }) {
  const title = j.title.replace(/\s*\(([^)]*)\)\s*$/, (all, inside: string) => (inside.trim().toLowerCase() === j.where.toLowerCase() ? "" : all));
  return [`🔹 ${title} · ${j.company} (${j.where})`, j.line, j.url].filter(Boolean).join("\n");
}

type PostJob = { company: string; title: string; where: string; url: string; externalId?: string; description?: string };

/** True for a job from the morning LinkedIn pull (careersRefresh.linkedInPool), already saved in careerJobs. */
export function fromLinkedInPool(externalId: string) {
  return externalId.startsWith("linkedin:") || externalId.startsWith("lipost:");
}

/** Sales roles at tech companies in India posted in the last 24 hours and new on careers boards, one or two per company.
 * `pooled` holds today's jobs from the morning LinkedIn pull: their links say nothing about the company, so the
 * post checks those companies by name (30 Nov 2026: with the paid LinkedIn search off, boards alone gave 3 jobs). */
export const newSalesJobs = internalQuery({
  args: { now: v.number() },
  returns: v.object({ boards: v.array(jobV), pooled: v.array(jobV) }),
  handler: async (ctx, { now }) => {
    const out: PostJob[] = [];
    const pooled: PostJob[] = [];
    const perCompany = new Map<string, number>();
    const titles = new Set<string>();
    // Newest first; stop at the first one older than a day, so only today's arrivals are read.
    for await (const j of ctx.db.query("careerJobs").order("desc")) {
      if (j._creationTime < now - DAY) break;
      // Internships aren't what sales people following the post are after.
      if (!j.india || !isSalesTitle(j.title) || /\bintern(ship)?\b/i.test(j.title)) continue;
      if (notPublic(j.company)) continue;
      // The post promises the last 24 hours. A board seen for the first time brings old roles too,
      // and no date could mean months old, so both stay out.
      if (!postedInLastDay(j.postedAt, now)) continue;
      if (fromLinkedInPool(j.externalId) && !isTechCompany(j.company, j.title, j.url)) {
        if (postGroup(j.title) && !isLender(j.title, j.company) && pooled.length < 60)
          pooled.push({ company: j.company, title: j.title, where: place(j.location, j.workSetting), url: j.url, externalId: j.externalId });
        continue;
      }
      if (!isTechCompany(j.company, j.title, j.url)) continue;
      const n = perCompany.get(j.company) ?? 0;
      const key = roleKey(j.company, j.title);
      if (n >= 2 || titles.has(key)) continue;
      titles.add(key);
      perCompany.set(j.company, n + 1);
      out.push({ company: j.company, title: j.title, where: place(j.location, j.workSetting), url: j.url, externalId: j.externalId });
    }
    return { boards: out, pooled };
  },
});

/** Open sales roles in India that have come back after being taken down, most reposted first. */
export const repostedSalesJobs = internalQuery({
  args: {},
  returns: v.array(v.object({ company: v.string(), title: v.string(), reposts: v.number(), since: v.number() })),
  handler: async (ctx) => {
    const seen = new Map<string, { company: string; title: string; reposts: number; since: number }>();
    for (const term of ALL_TITLES) {
      const rows = await ctx.db
        .query("careerJobs")
        .withSearchIndex("search_title", (q) => q.search("title", term).eq("india", true))
        .take(30);
      for (const j of rows) {
        const key = roleKey(j.company, j.title);
        if (seen.has(key) || !isSalesTitle(j.title)) continue;
        const s = await ctx.db.query("roleSightings").withIndex("by_key", (q) => q.eq("key", key)).first();
        if (s && s.reposts >= 1) seen.set(key, { company: j.company, title: j.title, reposts: s.reposts, since: s.firstSeen });
      }
    }
    return [...seen.values()].sort((a, b) => b.reposts - a.reposts).slice(0, 10);
  },
});

const TAGS = "#salesjobs #hiring #SDR #AccountExecutive #salesindia";



// One search per side of the post, so sales managers don't crowd out the rest.
const POST_SEARCHES = [
  `"Sales Development Representative" OR "SDR" OR "Business Development Representative" OR "BDR"`,
  `"Account Executive" OR "Enterprise Account Executive" OR "Senior Account Executive"`,
  `"Sales Manager" OR "Head of Sales" OR "Sales Development Manager" OR "Business Development Manager"`,
  `"Account Manager" OR "Key Account Manager" OR "Strategic Account Manager" OR "Enterprise Account Manager"`,
];

/** Today's sales jobs from LinkedIn at tech companies in India: about $0.12 a day, capped at $0.16 (4 searches). Empty when the search fails. */
async function linkedInPostJobs(ctx: ActionCtx, now: number): Promise<PostJob[]> {
  if (!env.APIFY_TOKEN) return [];
  const settled = await Promise.allSettled(POST_SEARCHES.map((q) => searchJobs([q], "India", false, "24h", 30, 0.04)));
  for (const r of settled) if (r.status === "rejected") console.warn("Post job search failed:", String(r.reason));
  const rows = settled
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((j) => !notPublic(j.company) && isSalesTitle(j.title) && postGroup(j.title) && !/\bintern(ship)?\b/i.test(j.title) && !isLender(j.title, j.company))
    .filter((j) => !j.postedAt || postedInLastDay(j.postedAt, now));
  // A LinkedIn link says nothing about the company, so the AI picks out the tech ones by name.
  const names = [...new Set(rows.map((j) => j.company))];
  const tech = new Set<string>((await ctx.runAction(internal.growthNotes.techCompanies, { names })).map(companyKey));
  return rows
    .filter((j) => tech.has(companyKey(j.company)) || isTechCompany(j.company, j.title, j.applyUrl ?? j.url))
    .map((j) => ({ company: j.company, title: j.title, where: place(j.location, j.workSetting), url: j.applyUrl ?? j.url, description: j.description }));
}

/** Today's LinkedIn post: new SDR, AE and sales manager jobs, each with a line on the work and its own link. `post` is the public text,
 * `yesterday` one line on how yesterday's post did. Null when too few to post. */
async function jobsPostSection(ctx: ActionCtx): Promise<{ post: string; jobs: number; yesterday: string | null } | null> {
  const now = Date.now();
  const [fromDb, searched]: [{ boards: PostJob[]; pooled: PostJob[] }, PostJob[]] = await Promise.all([ctx.runQuery(internal.growth.newSalesJobs, { now }), linkedInPostJobs(ctx, now)]);
  const boards = fromDb.boards;
  // The morning LinkedIn pull costs nothing extra here; the AI keeps the tech companies by name (one small call).
  const poolNames = [...new Set(fromDb.pooled.map((j) => j.company))];
  const poolTech = new Set<string>((await ctx.runAction(internal.growthNotes.techCompanies, { names: poolNames })).map(companyKey));
  const linkedIn = [...searched, ...fromDb.pooled.filter((j) => poolTech.has(companyKey(j.company)))];
  // Careers boards first: they link straight to the company. One role once, two per company at most.
  const seen = new Set<string>();
  const perCompany = new Map<string, number>();
  const pool = [...boards, ...linkedIn].filter((j) => {
    const key = roleKey(j.company, j.title);
    const company = companyKey(j.company);
    const n = perCompany.get(company) ?? 0;
    if (seen.has(key) || n >= 2) return false;
    seen.add(key);
    perCompany.set(company, n + 1);
    return true;
  });
  // A few spare, so field-sales jobs the AI spots can be dropped and the post still has five.
  const candidates = mixJobs(pool, JOBS_PER_POST + 4);
  if (candidates.length < 3) return null;
  // Each job: one line on what the work is and its own link to its JobPipe page, where Apply asks people to sign
  // up and then opens the role in JobPipe. The post itself never names JobPipe: readers click jobs, not products
  // (owner, 26 Nov 2026). The day's list (jobpipe.in/p/YYYYMMDD) is saved too, for anyone who wants all of them.
  const texts: { externalId: string; description: string }[] = await ctx.runQuery(internal.careers.texts, {
    externalIds: candidates.flatMap((j) => (j.externalId ? [j.externalId] : [])),
  });
  const text = new Map(texts.map((t) => [t.externalId, t.description]));
  const described = candidates.map((j) => ({ ...j, description: j.description ?? (j.externalId ? text.get(j.externalId) : undefined) }));
  const lines: { line: string | null; field: boolean }[] = await ctx.runAction(internal.growthNotes.jobLines, {
    jobs: described.map((j) => ({ title: j.title, company: j.company, description: j.description })),
  });
  // Field sales (shop and merchant visits) isn't what our readers are after (26 Nov 2026: a Paytm card-machine role).
  const kept = described.map((j, i) => ({ ...j, line: lines[i]?.line ?? undefined })).filter((_, i) => !lines[i]?.field);
  const picked = mixJobs(kept, JOBS_PER_POST);
  // Too few to be worth a post: skip today rather than post something thin.
  if (picked.length < 3) return null;
  const jobs = picked.map((j) => ({ company: j.company, title: j.title, where: j.where, url: j.url, externalId: j.externalId, line: j.line, description: j.description?.slice(0, 12_000), code: postCode(j.url) }));
  await ctx.runMutation(internal.postedJobs.save, {
    jobs: jobs.map(({ externalId, line, description, ...j }) => ({ ...j, ...(externalId ? { externalId } : {}), ...(line ? { line } : {}), ...(description ? { description } : {}) })),
    day: dayCode(now),
  });
  const shown = jobs.map((j) => ({ ...j, url: `${appUrl()}/p/${j.code}` }));
  const post = `${postHook(shown.map((j) => j.company), shown.length)}

${shown.map(jobLine).join("\n\n")}

What gets replies: a CV that speaks to the role, and a short personal note to the right person. Each link helps you do both.

${TAGS}`;
  // Yesterday's post, counted: visits to its job pages, Apply clicks and sign-ups from it.
  const y: { jobs: number; visits: number; applyClicks: number; reachedJob: number; signUps: number } | null = await ctx.runQuery(internal.postedJobs.results, { day: dayCode(now - DAY), since: now - DAY });
  const yesterday = y ? `Yesterday's post: ${y.visits} job page visits, ${y.applyClicks} Apply clicks, ${y.signUps} sign-ups` : null;
  // The post itself goes to LinkedIn as a draft, so the email only says it's there (owner, 1 Dec 2026: "really small").
  return { post, jobs: jobs.length, yesterday };
}
const JOBS_PER_POST = 5;

/** Builds today's post and returns it, without saving a draft or emailing (it does save the job pages it links to).
 * npx convex run --prod growth:previewPost */
export const previewPost = internalAction({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const p = await jobsPostSection(ctx);
    return p ? `${p.yesterday ?? "(no numbers for yesterday's post)"}\n\n${p.post}` : "Too few new jobs for a post today.";
  },
});

/**
 * Monday's Hiring Index post, when this week's index was built in the last 12 hours (it builds 6:30 IST Mondays).
 * A second, separate draft: the daily jobs post keeps its own numbers.
 */
type Latest = { week: string; builtAt: number; data: string; previous: string | null } | null;
async function indexPostText(ctx: ActionCtx, now: number): Promise<string | null> {
  const latest: Latest = await ctx.runQuery(api.hiringIndex.latest, {});
  if (!latest || now - latest.builtAt > 12 * 3_600_000) return null;
  const prev = latest.previous ? (JSON.parse(latest.previous) as HiringIndex) : null;
  return indexPost(JSON.parse(latest.data) as HiringIndex, prev, `${appUrl()}/sales-jobs/india-sales-hiring-index`);
}

/** The newest index as a post, whatever the day; saves nothing. npx convex run --prod growth:previewIndexPost */
export const previewIndexPost = internalAction({
  args: {},
  returns: v.string(),
  handler: async (ctx): Promise<string> => {
    const latest: Latest = await ctx.runQuery(api.hiringIndex.latest, {});
    if (!latest) return "No index built yet.";
    return indexPost(JSON.parse(latest.data) as HiringIndex, latest.previous ? (JSON.parse(latest.previous) as HiringIndex) : null, `${appUrl()}/sales-jobs/india-sales-hiring-index`);
  },
});

// Buffer posts to the owner's LinkedIn (meet-vandana). Set BUFFER_API_KEY in Convex to turn auto posting on.
const BUFFER_LINKEDIN_CHANNEL = "6afde15bece6dfde5f0e978d";
const POST_DELAY_MS = 15 * 60_000;

// The owner's LinkedIn profile, as LinkedIn's API names it (checked 25 Nov 2026 through Composio).
const OWNER_LINKEDIN_URN = "urn:li:person:ObhsK6qG0W";

/**
 * Saves today's jobs post as a LinkedIn draft on the owner's profile, through Composio. LinkedIn only lets you add a
 * collaborator (the JobPipe page) in its own composer, and adding one by editing a live post cut reach (24-25 Nov),
 * so she opens the draft, adds JobPipe and posts. Returns the email line, or null when it can't, so Buffer posts instead.
 */
async function saveLinkedInDraft(text: string, why?: (reason: string) => void): Promise<string | null> {
  const key = env.COMPOSIO_USER_API_KEY;
  if (!key || !env.COMPOSIO_USER_ID) {
    why?.(!key ? "COMPOSIO_USER_API_KEY is not set" : "COMPOSIO_USER_ID is not set");
    return null;
  }
  try {
    const res = await fetch("https://backend.composio.dev/api/v3.1/tools/execute/LINKEDIN_CREATE_LINKED_IN_POST", {
      method: "POST",
      // A user key needs the project that holds the LinkedIn connection; without it Composio answered "not found" (25 Nov 2026).
      headers: { "Content-Type": "application/json", "x-user-api-key": key, ...(env.COMPOSIO_PROJECT_ID && { "x-project-id": env.COMPOSIO_PROJECT_ID }) },
      body: JSON.stringify({
        // Composio needs the user who owns the LinkedIn connection along with the key (25 Nov 2026 test).
        user_id: env.COMPOSIO_USER_ID,
        // The LinkedIn connection itself (ca_…); the user id alone didn't find it (25 Nov 2026 test).
        ...(env.COMPOSIO_LINKEDIN_ACCOUNT && { connected_account_id: env.COMPOSIO_LINKEDIN_ACCOUNT }),
        arguments: { author: env.LINKEDIN_AUTHOR_URN || OWNER_LINKEDIN_URN, commentary: text.slice(0, 3000), visibility: "PUBLIC", lifecycleState: "DRAFT" },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await res.json().catch(() => null)) as { successful?: boolean; error?: unknown } | null;
    if (body?.successful) return "Saved as a LinkedIn DRAFT on your profile. Open LinkedIn, start a post to find the draft, add JobPipe as a collaborator, then post.";
    console.warn("LinkedIn draft failed", res.status, body?.error);
    why?.(`HTTP ${res.status}: ${cut(typeof body?.error === "string" ? body.error : JSON.stringify(body?.error ?? body), 300)}`);
    return null;
  } catch (err) {
    console.warn("LinkedIn draft failed", String(err));
    why?.(String(err));
    return null;
  }
}

/** One test: saves a short DRAFT (never published) on the owner's LinkedIn and says whether it worked.
 * npx convex run --prod growth:testLinkedInDraft */
export const testLinkedInDraft = internalAction({
  args: {},
  returns: v.string(),
  handler: async () => {
    let reason = "";
    const note = await saveLinkedInDraft("TEST draft from JobPipe, please discard. Checking the morning post can be saved as a draft.", (r) => (reason = r));
    return note ? `Worked. ${note}` : `Failed: ${reason}`;
  },
});

/** Schedules today's jobs post on LinkedIn through Buffer, 15 minutes from now. Returns a line for the email. */
async function scheduleOnBuffer(text: string, now: number): Promise<string> {
  const key = env.BUFFER_API_KEY;
  if (!key) return "Not posted automatically: BUFFER_API_KEY is not set. Paste it yourself.";
  const dueAt = new Date(now + POST_DELAY_MS).toISOString();
  const query = `mutation { createPost(input: { text: ${JSON.stringify(text)}, channelId: "${BUFFER_LINKEDIN_CHANNEL}", schedulingType: automatic, mode: customScheduled, dueAt: "${dueAt}" }) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }`;
  const res = await fetch("https://api.buffer.com", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query }),
  });
  const body = (await res.json().catch(() => null)) as
    | { data?: { createPost?: { post?: { id: string }; message?: string } }; errors?: { message: string }[] }
    | null;
  const id = body?.data?.createPost?.post?.id;
  if (id) return `Scheduled on LinkedIn through Buffer for ${new Date(now + POST_DELAY_MS).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })} (Buffer post ${id}). No need to paste it.`;
  const why = body?.data?.createPost?.message ?? body?.errors?.[0]?.message ?? `HTTP ${res.status}`;
  return `Not posted automatically: Buffer said ${cut(why, 200)}. Paste it yourself.`;
}

/** Emails the owner a weekly post on sales roles that keep coming back, framed as a question to ask, not an accusation. */
export const sendRepostPost = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const owner = ownerEmail();
    if (!emailOn() || !owner) return null;
    const roles = await ctx.runQuery(internal.growth.repostedSalesJobs, {});
    if (roles.length < 3) return null;
    const month = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { month: "long", timeZone: "Asia/Kolkata" });
    const post = `These sales roles in India keep coming back. Each was taken down and then posted again:

${roles.map((r) => `• ${r.company}: ${r.title} (posted ${r.reposts + 1} times since ${month(r.since)})`).join("\n")}

A role that keeps coming back could mean a tough hire, people leaving fast, or a job that's "always open". It doesn't have to put you off, but it's worth asking in the interview: "How long has this role been open, and why?"

I track every repost with JobPipe, the tool I built for my own sales job hunt: jobpipe.in

#jobsearch #salesjobs #ghostjobs #hiring`;
    await sendEmail({
      to: owner,
      subject: `This week's LinkedIn post: ${roles.length} sales roles that keep coming back`,
      text: `Copy the post below into LinkedIn. It states facts (how often a role was reposted) and suggests a question to ask, without calling any company names.

--- Post ---
${post}
------------

${appUrl()}/admin`,
    });
    return null;
  },
});

/** People let in 2+ days ago who haven't finished setup and haven't had the nudge. */
export const needSetupNudge = internalQuery({
  args: { now: v.number() },
  returns: v.array(v.object({ accessId: v.id("access"), email: v.string(), name: v.optional(v.string()), role: v.optional(v.string()) })),
  handler: async (ctx, { now }) => {
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out = [];
    for (const row of rows) {
      if (row.setupNudgeAt || !row.email || isOwnerEmail(row.email)) continue;
      if (!row.decidedAt || now - row.decidedAt < 2 * DAY) continue;
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      if (profile?.onboarded) continue;
      out.push({ accessId: row._id, email: row.email, name: row.name, role: row.role });
    }
    return out;
  },
});

/** People let in 5 to 21 days ago, nudged at least 2 days ago, still not set up, and not yet asked what got stuck. */
export const needSecondNudge = internalQuery({
  args: { now: v.number() },
  returns: v.array(v.object({ accessId: v.id("access"), email: v.string(), name: v.optional(v.string()) })),
  handler: async (ctx, { now }) => {
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out = [];
    for (const row of rows) {
      if (!row.setupNudgeAt || row.setupNudge2At || !row.email || isOwnerEmail(row.email)) continue;
      if (now - row.setupNudgeAt < 2 * DAY || !row.decidedAt || now - row.decidedAt < 5 * DAY || now - row.decidedAt > 21 * DAY) continue;
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      if (profile?.onboarded) continue;
      out.push({ accessId: row._id, email: row.email, name: row.name });
    }
    return out;
  },
});

export const markSecondNudge = internalMutation({
  args: { accessId: v.id("access") },
  returns: v.null(),
  handler: async (ctx, { accessId }) => {
    await ctx.db.patch("access", accessId, { setupNudge2At: Date.now() });
    return null;
  },
});

export const markNudged = internalMutation({
  args: { accessId: v.id("access") },
  returns: v.null(),
  handler: async (ctx, { accessId }) => {
    await ctx.db.patch("access", accessId, { setupNudgeAt: Date.now() });
    return null;
  },
});

export const sendSetupNudges = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!emailOn()) return null;
    const people = await ctx.runQuery(internal.growth.needSetupNudge, { now: Date.now() });
    for (const p of people) {
      try {
        await sendEmail({ to: p.email, ...setupNudgeEmail(p) });
        await ctx.runMutation(internal.growth.markNudged, { accessId: p.accessId });
      } catch (err) {
        // One bad address doesn't stop the rest; it is tried again tomorrow.
        console.warn("Setup nudge failed for", p.email, String(err));
      }
    }
    const stuck = await ctx.runQuery(internal.growth.needSecondNudge, { now: Date.now() });
    for (const p of stuck) {
      try {
        await sendEmail({ to: p.email, ...setupReminderEmail(p) });
        await ctx.runMutation(internal.growth.markSecondNudge, { accessId: p.accessId });
      } catch (err) {
        console.warn("Second nudge failed for", p.email, String(err));
      }
    }
    return null;
  },
});

// Searches for sales and GTM people anywhere saying they're looking for work.
// Short searches: LinkedIn matches every word, so long ones come back nearly empty.
// Each search pairs the #opentowork tag (job seekers use it, hiring ads and advice posts don't) with one role.
const OPEN_TO_WORK_SEARCHES = [
  "#opentowork SDR",
  "#opentowork BDR",
  "#opentowork account executive",
  "#opentowork sales manager",
  "#opentowork GTM",
];
// The author talking about their own search ("I'm looking", "open to work"), not advice to people who are looking.
const LOOKING = /open to work|#opentowork|\bi(['’]m| am)( now| currently)? (actively )?(looking|seeking|exploring|open|available)|\bi (was|got) (laid off|let go|impacted)|\bmy (next|new) (role|opportunit|chapter)|\bimmediate joiner/i;
// Hiring posts say "looking for" too: "We're looking for an SDR". Those are recruiters, not job seekers.
// Not "#hiring", "is hiring" or "hiring a": job seekers write "if your team is hiring a…". LinkedIn often uses curly apostrophes ("We’re hiring"), so both kinds are matched.
const HIRING = /we(['’]| a)re (hiring|looking|growing)|we are hiring|i(['’]| a)m hiring|i am hiring|join (our|my) team|now hiring|urgent(ly)? (hiring|role|requirement)|\bhiring\s*[:|–—]|apply (now|here|via|at)|dm me your (cv|resume)|(send|share) (your|me your) (cv|resume)|share resume/i;
// Recruiters and hiring managers post about roles; they aren't the people JobPipe is for.
const RECRUITER = /recruit|talent acquisition|sourcer|\bhr\b|human resources|hiring manager/i;
/** The first n characters, never splitting an emoji in half (half an emoji is invalid text and broke a run). */
export function cut(text: string, n: number) {
  const chars = Array.from(text);
  return chars.length > n ? `${chars.slice(0, n).join("")}…` : text;
}

/** A sales person saying they're looking for work, not someone hiring for a role. */
/**
 * How strong a fit someone is for JobPipe, from their post and headline. 3 or more makes the email.
 * Up: a clear sales title in the headline, SaaS/B2B, an outright "open to work", years of experience.
 * Down: posts not in English (the message is in English), and stories without a clear ask.
 */
export function fitScore(text: string, headline: string) {
  const all = `${text} ${headline}`;
  let n = 0;
  if (/\b(sdr|bdr|sales development|business development|account executive|\bae\b|sales (leader|manager|director|executive|representative)|head of sales|vp,? sales|gtm|go-to-market|revops|revenue operations|account manager)/i.test(headline)) n += 2;
  if (/\b(saas|b2b|tech sales|enterprise)\b/i.test(all)) n += 1;
  if (/open to work|#opentowork|\bi(['’]m| am) (actively |currently )?(looking|seeking)/i.test(text)) n += 1;
  if (/\b\d+\+?\s*(years|yrs)\b/i.test(text)) n += 1;
  if (/\b(estoy|estou|busca|vagas|olá|hoy|experiencia|oportunidades|ricerca|recherche|suche)\b/i.test(text)) n -= 2;
  if (!/open to work|#opentowork|looking for|seeking|exploring|open to/i.test(text.slice(0, 300))) n -= 1;
  return n;
}
const STRONG = 3;
const PER_EMAIL = 3;

export function isSeekerPost(text: string, headline: string) {
  return !whyNot(text, headline);
}

/** The first check a post fails, or "" when it's a sales person looking for work. */
export function whyNot(text: string, headline: string) {
  const all = `${text} ${headline}`;
  if (!LOOKING.test(text)) return "not looking";
  if (HIRING.test(text)) return "hiring post";
  if (RECRUITER.test(headline)) return "recruiter";
  if (!SALES.test(headline)) return "not a sales/GTM headline";
  if (NOT_OUR_SALES.test(all)) return "field/consumer sales";
  return "";
}
// Sales and GTM roles JobPipe finds jobs for, read from the person's own headline so a passing mention doesn't count.
const SALES = /\b(sdr|bdr|sales development|business development|(it|b2b|saas|tech|software|enterprise|corporate|solution) sales|sales (professional|executive|specialist|representative|rep)\b|account executive|\bae\b|inside sales|enterprise sales|sales (manager|leader|director|head|lead)|head of sales|vp,? sales|chief revenue|cro\b|gtm|go-to-market|revenue operations|revops|key account manager|account manager|partnerships? manager)/i;
// Field and consumer sales are a different job market from the B2B and SaaS roles JobPipe covers.
const NOT_OUR_SALES = /\b(area sales|regional sales|territory|asm\b|rsm\b|retail|insurance|real estate|pharma|medical rep|fmcg|solar|channel sales|dealer|distributor|banking sales|loan|admissions?|test prep|printing|packaging)/i;

/** The owner's own comment, used only when the personal one can't be written. Same words on many posts look copied, so the email says when this happens. */
export function plainComment(name: string) {
  const word = name.trim().split(/\s+/)[0]?.replace(/[^\p{L}'-]/gu, "") ?? "";
  // "PRAASHANT" reads as shouting: write it "Praashant".
  const first = word ? word[0].toUpperCase() + (word === word.toUpperCase() ? word.slice(1).toLowerCase() : word.slice(1)) : "";
  return `${first ? `${first}, job` : "Job"} hunting is very similar to sales, you got to reach out to folks at the right time with the right context!

You can try https://jobpipe.in. It's built with sales mindset :) Happy to help either way.`;
}

/** Of these people, the ones not yet sent to the owner. */
export const unsentSeekers = internalQuery({
  args: { keys: v.array(v.string()) },
  returns: v.array(v.string()),
  handler: async (ctx, { keys }) => {
    const out: string[] = [];
    for (const key of keys) {
      const seen = await ctx.db.query("seekersSent").withIndex("by_key", (q) => q.eq("key", key)).first();
      if (!seen) out.push(key);
    }
    return out;
  },
});

export const markSeekersSent = internalMutation({
  args: { keys: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { keys }) => {
    for (const key of keys) await ctx.db.insert("seekersSent", { key, at: Date.now() });
    return null;
  },
});

/**
 * Each morning: LinkedIn posts from the last day by sales people looking for work, emailed to the owner to comment on
 * by hand. Never comments or messages on its own: LinkedIn bans accounts for that.
 */
type SeekerPost = Awaited<ReturnType<typeof searchPosts>>[number];
const keyOf = (p: SeekerPost) => p.author.url || p.url;

/** The strongest new open-to-work people this week, best first, not sent before. A string when the search failed. */
async function pickSeekers(ctx: ActionCtx): Promise<{ posts: SeekerPost[]; picked: SeekerPost[] } | string> {
  if (!env.APIFY_TOKEN) return "Apify key missing.";
  let posts: SeekerPost[];
  try {
    // The past week, 20 a search (about $0.20): one day only turned up one or two people.
    posts = await searchPosts(OPEN_TO_WORK_SEARCHES, 20, "week");
  } catch (err) {
    console.warn("Open-to-work search failed", String(err));
    return `Search failed: ${String(err)}`;
  }
  // One entry per person, keyed by their profile (or the post when there's no profile link).
  const byPerson = new Map<string, SeekerPost>();
  for (const p of posts) if (p.url && isSeekerPost(p.text, p.author.headline) && !byPerson.has(keyOf(p))) byPerson.set(keyOf(p), p);
  const unsent: string[] = await ctx.runQuery(internal.growth.unsentSeekers, { keys: [...byPerson.keys()] });
  const fresh = new Set(unsent);
  // Only the strongest fits, best first.
  const picked = [...byPerson.values()]
    .filter((p) => fresh.has(keyOf(p)) && fitScore(p.text, p.author.headline) >= STRONG)
    .sort((a, b) => fitScore(b.text, b.author.headline) - fitScore(a.text, a.author.headline))
    .slice(0, PER_EMAIL);
  return { posts, picked };
}

function seekersSection(picked: SeekerPost[], comments: (string | null)[], error?: string) {
  const snippet = (t: string) => cut(t.replace(/\s+/g, " ").trim(), 220);
  return `SALES PEOPLE LOOKING FOR WORK (about 5 minutes: paste each comment under their post by hand; never automate this)${error ? `\n\nThe personal comments failed today, so these are your plain one. Change the words before posting. Reason: ${cut(error, 160)}` : ""}

${picked
  .map((p, i) => `${i + 1}. ${p.author.name}${p.author.headline ? `, ${cut(p.author.headline, 90)}` : ""}
   "${snippet(p.text)}"
   Post: ${p.url}${p.author.url ? `\n   Profile: ${p.author.url}` : ""}
   Comment:

${comments[i] ?? plainComment(p.author.name)}`)
  .join("\n\n")}`;
}

/** Shows every open-to-work post found and why each was kept or left out, without sending anything. */
export const previewSeekers = internalAction({
  args: {},
  returns: v.string(),
  handler: async () => {
    if (!env.APIFY_TOKEN) return "Apify key missing.";
    const posts = await searchPosts(OPEN_TO_WORK_SEARCHES, 20, "week");
    return posts
      .map((p) => `[${whyNot(p.text, p.author.headline) || `KEEP ${fitScore(p.text, p.author.headline)}`}] ${p.author.name} | ${cut(p.author.headline, 70)} | ${cut(p.text.replace(/\s+/g, " "), 90)}`)
      .join("\n");
  },
});

/** People waiting to be let in, oldest first. */
export const waiting = internalQuery({
  args: {},
  returns: v.array(v.object({ email: v.string(), name: v.optional(v.string()), role: v.optional(v.string()), linkedin: v.optional(v.string()) })),
  handler: async (ctx) => {
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", false)).take(200);
    return rows.filter((r) => !r.rejected).map((r) => ({ email: r.email, name: r.name, role: r.role, linkedin: r.linkedin }));
  },
});

/**
 * The owner's small morning email (9:15 IST): anything broken, a to-do list (LinkedIn draft saved, who's waiting,
 * errors), one line on the morning run, and the strongest open-to-work people. Full numbers go in the night email.
 * `dryRun` returns the email instead of sending it, and doesn't mark anything as sent.
 */
export const sendMorning = internalAction({
  args: { dryRun: v.optional(v.boolean()) },
  returns: v.string(),
  handler: async (ctx, { dryRun }): Promise<string> => {
    const owner = ownerEmail();
    if (!emailOn() || !owner) return "Email or owner missing.";
    const now = Date.now();
    // One section failing mustn't stop the whole email: it's how the owner hears about failures.
    let postError = "";
    const [waitingList, post, seekers, errors, facts, services] = await Promise.all([
      ctx.runQuery(internal.growth.waiting, {}),
      jobsPostSection(ctx).catch((err) => {
        postError = String(err);
        return null;
      }),
      pickSeekers(ctx).catch((err) => `failed: ${String(err)}`),
      ctx.runQuery(internal.errors.unsent, {}),
      ctx.runQuery(internal.stats.healthFacts, { now }),
      ctx.runAction(internal.serviceCheck.section, {}).catch((err) => ({ text: `SERVICES\nWARNING: the service check itself failed: ${cut(String(err), 200)}`, alarm: true })),
    ]);
    const picked = typeof seekers === "string" ? [] : seekers.picked;
    const health = healthSection(facts, now, AUTOPILOT_SCORES);
    // Small on purpose (owner, 1 Dec 2026): what broke, what to do today, nothing else. Numbers and costs go in the night email.
    const todo: string[] = [];
    if (post) {
      // Dry runs never post. A LinkedIn draft first (she adds JobPipe as collaborator, then posts); Buffer only when the draft can't be saved.
      const draft = dryRun ? null : await saveLinkedInDraft(post.post);
      const fallback = env.COMPOSIO_USER_API_KEY ? "Draft couldn't be saved, so Buffer posts it. " : "";
      const note = dryRun
        ? `LinkedIn post ready (${post.jobs} jobs). (Dry run: not saved.)`
        : draft
        ? `LinkedIn draft saved (${post.jobs} jobs): post it before 10 am.`
        : fallback + (await scheduleOnBuffer(post.post, now).catch((err) => `LinkedIn post not saved or posted: ${cut(String(err), 160)}. Run growth:previewPost to get the text.`));
      todo.push(note);
      if (post.yesterday) todo.push(post.yesterday);
    } else if (postError) todo.push(`LinkedIn post failed: ${cut(postError, 160)}`);
    else todo.push("No LinkedIn post today: too few new jobs.");
    // Mondays only: the Hiring Index as its own draft, so it can earn links back to the index page.
    const indexText = await indexPostText(ctx, now).catch((err) => `failed: ${String(err)}`);
    if (indexText?.startsWith("failed: ")) todo.push(`Hiring Index post ${cut(indexText, 160)}`);
    else if (indexText) {
      const saved = dryRun ? "(Dry run: not saved.)" : await saveLinkedInDraft(indexText);
      todo.push(saved ? "Hiring Index draft saved too: post it on another day." : "Hiring Index draft couldn't be saved. Run growth:previewIndexPost to get the text.");
    }
    if (waitingList.length) todo.push(`${waitingList.length} waiting to be let in: ${waitingList.slice(0, 5).map((w) => `${w.name || w.email} (${w.role || "no role"})`).join(", ")}${waitingList.length > 5 ? ", ..." : ""}. ${appUrl()}/admin`);
    if (errors.length) todo.push(`${errors.length} error${errors.length === 1 ? "" : "s"} since yesterday, newest: ${cut(errors[0].message.split("\n")[0], 120)} (${errors[0].page}). ${appUrl()}/admin`);
    if (typeof seekers === "string") todo.push(`Open-to-work search: ${cut(seekers, 160)}`);
    const parts: string[] = [];
    if (health.alarm || services.alarm) parts.push(`NEEDS A LOOK\n${[health.alarm && health.short.split("\n").filter((l) => l.startsWith("WARNING")).join("\n"), services.alarm && services.text].filter(Boolean).join("\n")}`);
    parts.push(`TODAY\n${todo.map((t) => `- ${t}`).join("\n")}`);
    parts.push(health.short.split("\n").filter((l) => !l.startsWith("WARNING")).join("\n"));
    if (picked.length) {
      // A personal comment per person, written from their post; the plain one if that fails.
      const written: { comments: (string | null)[]; error?: string } = await ctx.runAction(internal.growthNotes.write, {
        people: picked.map((p) => ({ name: p.author.name, headline: p.author.headline, post: p.text })),
      });
      parts.push(seekersSection(picked, written.comments, written.error));
    }
    const bits = [(health.alarm || services.alarm) && "NEEDS A LOOK", health.headline, waitingList.length && `${waitingList.length} waiting`, picked.length && `${picked.length} to comment on`, errors.length && `${errors.length} error${errors.length === 1 ? "" : "s"}`].filter(Boolean);
    const subject = `JobPipe this morning: ${bits.join(", ")}`;
    const text = `${parts.join("\n\n")}\n`;
    if (dryRun) return `${subject}\n\n${text}`;
    await sendEmail({ to: owner, subject, text });
    if (picked.length) await ctx.runMutation(internal.growth.markSeekersSent, { keys: picked.map(keyOf) });
    if (errors.length) await ctx.runMutation(internal.errors.markSent, { ids: errors.map((r) => r._id) });
    return `Sent: ${subject}`;
  },
});

/**
 * The owner's night email, 10 pm IST (owner, 1 Dec 2026): the day in numbers, the full health block, services, and what it
 * cost, with AI cost split by feature. The morning email stays small; everything else lives here.
 */
export const sendNight = internalAction({
  args: { dryRun: v.optional(v.boolean()) },
  returns: v.string(),
  handler: async (ctx, { dryRun }): Promise<string> => {
    const owner = ownerEmail();
    // A dry run shows the text even where email isn't set up (the dev backend).
    if (!dryRun && (!emailOn() || !owner)) return "Email or owner missing.";
    const now = Date.now();
    const failed = (name: string) => (err: unknown) => `${name}\nWARNING: couldn't read this: ${cut(String(err), 200)}`;
    const [facts, healthFacts, services, costs, aiRows] = await Promise.all([
      ctx.runQuery(internal.stats.nightFacts, { now }),
      ctx.runQuery(internal.stats.healthFacts, { now }),
      ctx.runAction(internal.serviceCheck.section, {}).then((s) => s.text).catch(failed("SERVICES")),
      ctx.runAction(internal.costs.section, {}).then((c) => c.text).catch(failed("COSTS")),
      ctx.runQuery(internal.aiUse.since, { since: now - 86_400_000 }),
    ]);
    const health = healthSection(healthFacts, now, AUTOPILOT_SCORES);
    const aiTotal = costByFeature(aiRows).reduce((n, f) => n + f.usd, 0);
    const parts = [
      nightLines(facts),
      `AI TODAY\n${aiCostLines(aiRows, Number(env.USD_INR ?? 88))}`,
      health.text,
      services,
      costs,
    ];
    const subject = `JobPipe tonight: ${facts.signedUp} new, ${facts.activeToday} active, ${facts.paidToday.count} paid, AI $${aiTotal.toFixed(2)}${health.alarm ? ", NEEDS A LOOK" : ""}`;
    const text = `${parts.join("\n\n")}\n`;
    if (dryRun || !owner) return `${subject}\n\n${text}`;
    await sendEmail({ to: owner, subject, text });
    await ctx.runMutation(internal.stats.saveNightTotals, facts.totals);
    return `Sent: ${subject}`;
  },
});

/** People let in 21+ days ago who used JobPipe but never answered the day-12 pop-up, and haven't had this email. */
export const needFeedbackAsk = internalQuery({
  args: { now: v.number() },
  returns: v.array(v.object({ accessId: v.id("access"), email: v.string(), name: v.optional(v.string()) })),
  handler: async (ctx, { now }) => {
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out = [];
    for (const row of rows) {
      if (row.feedbackAskedAt || !row.email || isOwnerEmail(row.email)) continue;
      if (!row.decidedAt || now - row.decidedAt < 21 * DAY) continue;
      // Never used it: the setup nudge covers them, not a feedback ask.
      if (!(await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", row.userId)).first())) continue;
      const answered = await ctx.db
        .query("surveyAnswers")
        .withIndex("by_userId_and_kind_and_round", (q) => q.eq("userId", row.userId).eq("kind", "recommend").eq("round", 0))
        .first();
      if (answered && !answered.skipped) continue;
      out.push({ accessId: row._id, email: row.email, name: row.name });
    }
    return out;
  },
});

export const markFeedbackAsked = internalMutation({
  args: { accessId: v.id("access") },
  returns: v.null(),
  handler: async (ctx, { accessId }) => {
    await ctx.db.patch("access", accessId, { feedbackAskedAt: Date.now() });
    return null;
  },
});

export const sendFeedbackAsks = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!emailOn()) return null;
    const people = await ctx.runQuery(internal.growth.needFeedbackAsk, { now: Date.now() });
    for (const p of people) {
      try {
        await sendEmail({ to: p.email, ...feedbackEmail(p) });
        await ctx.runMutation(internal.growth.markFeedbackAsked, { accessId: p.accessId });
      } catch (err) {
        // One bad address doesn't stop the rest; it is tried again tomorrow.
        console.warn("Feedback ask failed for", p.email, String(err));
      }
    }
    return null;
  },
});

/**
 * Everyone let in who hasn't finished setup, with how far they got, for the owner to write to by hand.
 * Read-only: npx convex run --prod growth:notSetUp
 */
export const notSetUp = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out = [];
    for (const row of rows) {
      if (!row.email || isOwnerEmail(row.email)) continue;
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      if (profile?.onboarded) continue;
      const cv = await ctx.db.query("resumes").withIndex("by_userId", (q) => q.eq("userId", row.userId)).first();
      const roles = await ctx.db.query("tracks").withIndex("by_userId_and_key", (q) => q.eq("userId", row.userId)).take(5);
      const days = (t?: number) => (t ? Math.floor((now - t) / DAY) : null);
      out.push({
        name: row.name ?? "",
        email: row.email,
        waitlistRole: row.role ?? "",
        linkedin: row.linkedin ?? "",
        partner: row.partner?.name ?? "",
        daysSinceLetIn: days(row.decidedAt),
        lastSeenDaysAgo: days(profile?.lastSeenAt),
        hasCv: !!cv,
        roles: roles.map((t) => t.name),
        nudges: [row.setupNudgeAt && "first", row.setupNudge2At && "second"].filter(Boolean),
      });
    }
    return out.sort((a, b) => (a.daysSinceLetIn ?? 0) - (b.daysSinceLetIn ?? 0));
  },
});

/**
 * Read-only: people on the free plan (trial over, not paid) who used JobPipe in the last 3 days, warmest first,
 * with what they've done and any paid-only limit they hit. The ones to write to personally about the Job Hunt Pass.
 * npx convex run --prod growth:warmFree
 */
export const warmFree = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out = [];
    for (const row of rows) {
      if (!row.email || isOwnerEmail(row.email) || (row.paidUntil ?? 0) > now || (row.partner && row.partner.until > now) || !trialOver(row, now)) continue;
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      const seen = profile?.lastSeenAt;
      if (!seen || now - seen > 3 * DAY) continue;
      const jobs = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", row.userId)).order("desc").take(300);
      const fit = (j: (typeof jobs)[number]) => Math.max(-1, ...(j.scores ?? []).map((s) => s.score));
      const best = [...jobs].filter((j) => j.status === "new").sort((a, b) => fit(b) - fit(a))[0];
      out.push({
        name: row.name ?? "",
        email: row.email,
        lastSeenDaysAgo: Math.floor((now - seen) / DAY),
        scored: jobs.filter((j) => j.scores?.length).length,
        tailored: jobs.filter((j) => j.hasPack).length,
        applied: jobs.filter((j) => j.status !== "new" && j.status !== "dismissed").length,
        bestJob: best && fit(best) >= 0 ? `${best.title} at ${best.company} (fit ${fit(best)})` : "",
        hitPaywall: row.paywallAt ? `${row.paywallCount ?? 1}x, last ${Math.floor((now - row.paywallAt) / DAY)}d ago: ${row.paywallWhat ?? ""}` : "",
      });
    }
    return out.sort((a, b) => Number(!!b.hitPaywall) - Number(!!a.hitPaywall) || b.tailored + b.applied - (a.tailored + a.applied) || a.lastSeenDaysAgo - b.lastSeenDaysAgo);
  },
});

// `always`: send even if they've set up since (notes to active people, like a tip for a free-plan user).
const noteV = v.object({ email: v.string(), subject: v.string(), text: v.string(), button: v.optional(v.string()), always: v.optional(v.boolean()) });

/**
 * The owner's hand-written notes, sent one at a time from `startAt`, `gapMinutes` apart.
 * The notes ride in the arguments, never in the code: npx convex run --prod growth:scheduleNotes "$(cat notes.json)"
 */
export const scheduleNotes = internalMutation({
  args: { notes: v.array(noteV), startAt: v.number(), gapMinutes: v.number() },
  handler: async (ctx, { notes, startAt, gapMinutes }) => {
    const wait = Math.max(0, startAt - Date.now());
    for (const [i, note] of notes.entries()) await ctx.scheduler.runAfter(wait + i * gapMinutes * 60_000, internal.growth.sendNote, note);
    return { scheduled: notes.length, first: new Date(Date.now() + wait).toISOString(), last: new Date(Date.now() + wait + (notes.length - 1) * gapMinutes * 60_000).toISOString() };
  },
});

/** True when this email's person has finished setup since the note was written. */
export const setUpNow = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const row = rows.find((r) => r.email.toLowerCase() === email.toLowerCase());
    if (!row) return false;
    const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
    return !!profile?.onboarded;
  },
});

/** One hand-written note, skipped when the person finished setup in the meantime. */
export const sendNote = internalAction({
  args: noteV,
  handler: async (ctx, note) => {
    if (!note.always && (await ctx.runQuery(internal.growth.setUpNow, { email: note.email }))) {
      console.log("Note skipped, already set up:", note.email);
      return null;
    }
    // The button signs them in with their email filled in, like the welcome email's link.
    const button = note.button ? { label: note.button, url: `${appUrl()}/?signin=1&email=${encodeURIComponent(note.email)}` } : undefined;
    await sendEmail({ to: note.email, subject: note.subject, ...noteEmail(note.text, button) });
    console.log("Note sent:", note.email);
    return null;
  },
});

/** Cancels every hand-written note still waiting to go, so they can be rewritten and scheduled again. */
export const cancelNotes = internalMutation({
  args: {},
  handler: async (ctx) => {
    // Newest first: the notes were scheduled recently, behind weeks of finished morning runs.
    const waiting = await ctx.db.system.query("_scheduled_functions").order("desc").take(2000);
    let cancelled = 0;
    for (const job of waiting) {
      if (job.name.includes("sendNote") && job.state.kind === "pending") {
        await ctx.scheduler.cancel(job._id);
        cancelled++;
      }
    }
    return { cancelled };
  },
});

// ---- Daily win-back: a 70+ match and no tailored CV yet (owner, 2 Dec 2026: "walk on a daily basis to get that money out") ----

/** Free members who used JobPipe in the last 14 days, set up, and never tailored a CV. Cheap checks only; jobs are read per person. */
export const matchNudgePeople = internalQuery({
  args: { now: v.number() },
  returns: v.array(
    v.object({
      accessId: v.id("access"),
      userId: v.id("users"),
      email: v.string(),
      name: v.optional(v.string()),
      at: v.optional(v.number()),
      job: v.optional(v.string()),
      count: v.optional(v.number()),
    }),
  ),
  handler: async (ctx, { now }) => {
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out = [];
    for (const row of rows) {
      if (!row.email || isOwnerEmail(row.email) || row.internal) continue;
      // Paying or on a partner deal: "your first one is free" would be wrong for them.
      if ((row.paidUntil ?? 0) > now || (row.partner?.until ?? 0) > now) continue;
      if (row.email.toLowerCase() === "vijeth@saaspire.co") continue;
      if ((row.matchNudgeCount ?? 0) >= MATCH_MAX) continue;
      if (row.matchNudgeAt && now - row.matchNudgeAt < MATCH_GAP) continue;
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      if (!profile?.onboarded || !profile.lastSeenAt || now - profile.lastSeenAt > MATCH_ACTIVE) continue;
      const totals = await ctx.db.query("usageTotals").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      if ((totals?.tailored ?? 0) > 0) continue;
      out.push({ accessId: row._id, userId: row.userId, email: row.email, name: row.name, at: row.matchNudgeAt, job: row.matchNudgeJob, count: row.matchNudgeCount });
    }
    return out;
  },
});

/** This person's best scored job they haven't tailored for yet (newest 1000 untouched jobs). */
export const bestUntailored = internalQuery({
  args: { userId: v.id("users") },
  returns: v.union(v.null(), v.object({ id: v.string(), title: v.string(), company: v.string(), score: v.number(), reason: v.string() })),
  handler: async (ctx, { userId }) => {
    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_userId_and_status", (q) => q.eq("userId", userId).eq("status", "new"))
      .order("desc")
      .take(1000);
    return bestOf(jobs) ?? null;
  },
});

export const markMatchNudged = internalMutation({
  args: { accessId: v.id("access"), job: v.string() },
  returns: v.null(),
  handler: async (ctx, { accessId, job }) => {
    const row = await ctx.db.get("access", accessId);
    if (!row) return null;
    await ctx.db.patch("access", accessId, { matchNudgeAt: Date.now(), matchNudgeJob: job, matchNudgeCount: (row.matchNudgeCount ?? 0) + 1 });
    return null;
  },
});

/** Sends the win-back email to everyone due it. dryRun: send nothing, return who would get it and one sample email. */
export const sendMatchNudges = internalAction({
  args: { dryRun: v.optional(v.boolean()) },
  returns: v.object({
    due: v.array(v.object({ email: v.string(), score: v.number(), job: v.string(), subject: v.string() })),
    checked: v.number(),
    sent: v.number(),
    sample: v.optional(v.string()),
  }),
  handler: async (ctx, { dryRun }): Promise<{ due: Array<{ email: string; score: number; job: string; subject: string }>; checked: number; sent: number; sample?: string }> => {
    const now = Date.now();
    const people: Array<{ accessId: Id<"access">; userId: Id<"users">; email: string; name?: string; at?: number; job?: string; count?: number }> =
      await ctx.runQuery(internal.growth.matchNudgePeople, { now });
    const due: Array<{ email: string; score: number; job: string; subject: string }> = [];
    let sent = 0;
    let sample: string | undefined;
    for (const p of people) {
      const best: { id: string; title: string; company: string; score: number; reason: string } | null = await ctx.runQuery(internal.growth.bestUntailored, {
        userId: p.userId,
      });
      if (!best || !matchNudgeDue({ at: p.at, job: p.job, count: p.count }, best, now)) continue;
      const mail = matchNudgeEmail({ name: p.name, best });
      due.push({ email: p.email, score: best.score, job: `${best.title} at ${best.company}`, subject: mail.subject });
      sample ??= `Subject: ${mail.subject}\n\n${mail.text}`;
      if (dryRun || !emailOn()) continue;
      try {
        await sendEmail({ to: p.email, ...mail });
        await ctx.runMutation(internal.growth.markMatchNudged, { accessId: p.accessId, job: best.id });
        sent++;
      } catch (err) {
        // One bad address doesn't stop the rest; it is tried again tomorrow.
        console.warn("Match nudge failed for", p.email, String(err));
      }
    }
    console.log(`Match nudges: ${sent} sent, ${due.length} due, ${people.length} checked${dryRun ? " (dry run)" : ""}`);
    return { due, checked: people.length, sent, sample };
  },
});
