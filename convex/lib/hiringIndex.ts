// What the India Sales Hiring Index shows, worked out from the open roles. Kept apart from the build so it can be tested.

export type IndexRole = { externalId: string; company: string; title: string; location: string; workSetting?: string; salary?: string; url: string; at: number };

export type HiringIndex = {
  totals: { open: number; newWeek: number; companies: number; withSalary: number };
  families: { name: string; open: number; newWeek: number }[];
  cities: { city: string; open: number; newWeek: number }[];
  /** Different roles open, not postings. */
  topCompanies: { company: string; open: number }[];
  bengaluru: { family: string; companies: { company: string; open: number }[] }[];
  reposted: { company: string; title: string; reposts: number }[];
  newest: { title: string; company: string; location: string; url: string }[];
  salaries: { title: string; company: string; location: string; salary: string }[];
};

const WEEK = 7 * 86_400_000;

/** A title without the place or team tacked on: "Field Sales Executive - Patna" and "... (Pune)" are one role. */
export function baseTitle(title: string) {
  return title.split(/\s+[-–—|]\s+|\s*[,(/]\s*/)[0].toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** "PHONEPE LIMITED" as "PhonePe"-ish "Phonepe", "Acme Pvt. Ltd." as "Acme", "&amp;" as "&". */
export function cleanCompany(name: string) {
  let n = name.replace(/&amp;/gi, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').trim();
  n = n.replace(/[\s,]+(private limited|pvt\.? ?ltd\.?|limited|ltd\.?|inc\.?|llp|llc)$/i, "").trim();
  if (n.length > 4 && n === n.toUpperCase() && /[A-Z]{4}/.test(n)) n = n.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  // Short names are initials: "3m" is 3M.
  if (n.length <= 3 && n === n.toLowerCase()) n = n.toUpperCase();
  // Some boards repeat the name ("Gamlaa Gamlaa").
  return n.replace(/^(.+?)\s+\1$/i, "$1");
}

/**
 * One name per company: "Paytm Payments Services" goes under "Paytm" when both appear, because its first word is
 * another company's whole name. Single words never merge ("Metabase" stays apart from "Meta").
 */
export function mergeCompanies(names: string[], postings: { company: string; title: string; location: string }[] = []) {
  const single = new Map(names.filter((n) => !/\s/.test(n)).map((n) => [n.toLowerCase(), n]));
  // "Dentsuaegis" and "Dentsu": one name starts with the other and they list the same roles, so they're one company
  // read from two boards. Without the shared roles they stay apart ("Metabase" and "Meta").
  const roleSet = new Map<string, Set<string>>();
  for (const p of postings) roleSet.set(p.company, (roleSet.get(p.company) ?? new Set()).add(`${baseTitle(p.title)}|${p.location.toLowerCase()}`));
  const same = new Map<string, string>();
  for (const a of names) {
    for (const b of names) {
      const [ka, kb] = [a.toLowerCase().replace(/[^a-z0-9]/g, ""), b.toLowerCase().replace(/[^a-z0-9]/g, "")];
      if (a === b || ka === kb) continue;
      const ra = roleSet.get(a);
      const rb = roleSet.get(b);
      if (!ra || !rb) continue;
      const shared = [...ra].filter((x) => rb.has(x)).length;
      if (kb.length >= 4 && ka.startsWith(kb)) {
        if (shared >= Math.min(ra.size, rb.size) / 2) same.set(a, b);
      } else if (shared >= 3 && shared === ra.size && shared === rb.size && (b.length > a.length || (b.length === a.length && b < a))) {
        // Exactly the same 3+ roles and places under two names ("JCI" and "Johnson Controls"): one company. The longer name stays.
        same.set(a, b);
      }
    }
  }
  return (name: string) => same.get(name) ?? (/\s/.test(name) ? (single.get(name.split(/\s+/)[0].toLowerCase()) ?? name) : name);
}

/**
 * Companies by how many different roles they have open, biggest first, at most `n`. Different titles, not postings:
 * one role posted in twenty cities counts once, so a company copying the same ad everywhere can't top the list.
 */
function top(roles: { company: string; title: string }[], n: number) {
  const by = new Map<string, Set<string>>();
  for (const r of roles) by.set(r.company, (by.get(r.company) ?? new Set()).add(baseTitle(r.title)));
  return [...by].map(([c, t]) => [c, t.size] as const).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
}

/**
 * The Index from India sales roles already sorted into a role family and the cities they're open to.
 * `reposts` holds the times each role (by roleKey) came back after being taken down.
 */
export function buildIndex(
  roles: (IndexRole & { family: string; cities: string[]; key: string })[],
  reposts: Map<string, number>,
  families: string[],
  cities: string[],
  now: number,
): HiringIndex {
  const fresh = (r: IndexRole) => now - r.at < WEEK;
  return {
    totals: {
      open: roles.length,
      newWeek: roles.filter(fresh).length,
      companies: new Set(roles.map((r) => r.company.toLowerCase())).size,
      withSalary: roles.filter((r) => r.salary).length,
    },
    families: families.map((name) => {
      const mine = roles.filter((r) => r.family === name);
      return { name, open: mine.length, newWeek: mine.filter(fresh).length };
    }).filter((f) => f.open),
    cities: cities.map((city) => {
      const mine = roles.filter((r) => r.cities.includes(city));
      return { city, open: mine.length, newWeek: mine.filter(fresh).length };
    }),
    topCompanies: top(roles, 15).map(([company, open]) => ({ company, open })),
    bengaluru: ["SDR / BDR", "Account Executive"].map((family) => ({
      family,
      companies: top(roles.filter((r) => r.family === family && r.cities.includes("Bengaluru")), 10).map(([company, open]) => ({ company, open })),
    })),
    reposted: roles
      .map((r) => ({ company: r.company, title: r.title, reposts: reposts.get(r.key) ?? 0 }))
      .filter((r) => r.reposts > 0)
      .sort((a, b) => b.reposts - a.reposts)
      .filter((r, i, all) => all.findIndex((x) => x.company === r.company && x.title === r.title) === i)
      .slice(0, 10),
    newest: [...roles].sort((a, b) => b.at - a.at).slice(0, 10).map((r) => ({ title: r.title, company: r.company, location: r.location, url: r.url })),
    salaries: roles.filter((r) => r.salary).sort((a, b) => b.at - a.at).slice(0, 10).map((r) => ({ title: r.title, company: r.company, location: r.location, salary: r.salary! })),
  };
}

// Names a careers board sometimes puts where the company goes ("US" on 30 Nov); never shown as a hirer in the post.
const NOT_A_COMPANY = /^(us|usa|uk|india|remote|global|apac|emea)$/i;

/**
 * The Monday LinkedIn post: one striking fact up top, three short points, a link to the full index. Only numbers from
 * the snapshot; no product name and no "follow us", same as the daily jobs post. No week-on-week change: the 30 Nov
 * clean-up of non-sales jobs made that drop look like a market fall when it wasn't.
 */
export function indexPost(x: HiringIndex, link: string): string {
  const n = (v: number) => v.toLocaleString("en-IN");
  const companies = (list: { company: string }[], k: number) => list.filter((c) => !NOT_A_COMPANY.test(c.company)).slice(0, k).map((c) => c.company);
  const { open, newWeek, withSalary } = x.totals;
  // Pay hidden is the strongest fact while it stays rare; otherwise lead with the week's new roles.
  const hook =
    withSalary && withSalary / open < 0.05
      ? [`Only ${n(withSalary)} of ${n(open)} sales jobs in India show the pay.`, "", `That's 1 in ${Math.round(open / withSalary)}. Everyone else wants you to name a number first.`]
      : [`${n(newWeek)} new sales jobs went up in India in the last 7 days.`, "", `${n(open)} are open right now.`];
  const points: string[] = [];
  const city = [...x.cities].sort((a, b) => b.open - a.open)[0];
  if (city) points.push(`${city.city} has the most roles: ${n(city.open)}`);
  const sdr = x.families.find((f) => f.name === "SDR / BDR");
  if (sdr?.newWeek) points.push(`SDR/BDR: ${n(sdr.newWeek)} new in 7 days`);
  // SDRs already have a point of their own, so AEs come first here.
  const isSdr = (f: string) => (f === "SDR / BDR" ? 1 : 0);
  for (const b of [...x.bengaluru].sort((a, c) => isSdr(a.family) - isSdr(c.family))) {
    const names = companies(b.companies, 3);
    if (!names.length || points.length >= 3) continue;
    points.push(`${b.family === "SDR / BDR" ? "SDRs and BDRs" : "AEs"} wanted in Bengaluru at ${names.join(", ")}`);
  }
  return [
    ...hook,
    "",
    "What else this week's sales job market shows:",
    ...points.map((p) => `🔹 ${p}`),
    "",
    `Full breakdown by role, city and company: ${link}`,
    "",
    "#SalesJobs #SDR #AccountExecutive #Bengaluru",
  ].join("\n");
}
