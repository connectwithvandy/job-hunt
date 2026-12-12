const NOISE = /\b(inc|llc|ltd|limited|pvt|private|corp|corporation|co|company|technologies|technology|tech|software|solutions|labs|group|india|global|the)\b/g;

/** "Thermo Fisher Scientific India Pvt Ltd" and "ThermoFisher" both start with "thermofisher". */
export function companyKey(name: string) {
  return name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").replace(NOISE, " ").replace(/\s+/g, "");
}

/**
 * Rank who to ask first. A referral lands best from someone near the hiring team
 * (sales, revenue, GTM), senior enough to be heard, or in talent who can route it.
 */
export function referralRank(position: string) {
  const p = position.toLowerCase();
  let rank = 0;
  if (/(sales|revenue|gtm|go.to.market|business development|bdr|sdr|growth|account)/.test(p)) rank += 3;
  if (/(recruit|talent|people|hr\b|human resources)/.test(p)) rank += 2;
  if (/(vp|vice president|head|director|chief|cro|ceo|founder)/.test(p)) rank += 2;
  else if (/(manager|lead)/.test(p)) rank += 1;
  if (/(intern|student)/.test(p)) rank -= 2;
  return rank;
}

/**
 * The company name as LinkedIn profiles write it: "Salt in India" → "Salt", "Acme India Pvt Ltd" → "Acme".
 * Board wording and legal suffixes make LinkedIn's company filter miss the people who work there.
 */
export function linkedInCompanyName(company: string) {
  const name = company
    .replace(/\s*\(for a client\)$/i, "")
    .replace(/\s+(in|-|–)\s+(india|bengaluru|bangalore|mumbai|delhi|ncr|gurgaon|gurugram|noida|pune|hyderabad|chennai|uae|dubai)\b.*$/i, "")
    .replace(/[,.]?\s+(india\s+)?(pvt\.?|private)?\s*(ltd\.?|limited|llp|inc\.?|llc|gmbh)\.?$/i, "")
    .replace(/\s+india$/i, "")
    .trim();
  return name || company.trim();
}

/**
 * LinkedIn people search using its Company and Title filters, not free keywords. Keywords matched any profile that
 * mentioned the words, so "Talent Acquisition LinkedIn" found recruiters at other firms who use "LinkedIn Recruiter"
 * (1 Dec, owner test). The Company filter still matches by name, so a short name like "Salt" can pull in a
 * "Salt Edge" too; that is the best a plain link can do without LinkedIn's internal company number.
 */
export function linkedInPeopleSearch(company: string, title?: string, network?: "F" | "S") {
  const q = new URLSearchParams({ company: linkedInCompanyName(company) });
  if (title) q.set("title", title);
  if (network) q.set("network", JSON.stringify([network]));
  q.set("origin", "FACETED_SEARCH");
  return `https://www.linkedin.com/search/results/people/?${q.toString()}`;
}

/** Same company and title, ignoring case and punctuation: one role seen on several boards or searches. */
export function roleKey(company: string, title: string) {
  return `${companyKey(company)}|${title.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
}

/** Number codes some boards leave in text ("&#xa0;" is a space, "&#8217;" an apostrophe) turned back into characters (1 Dec walk: LinkedIn SDR description full of "&#xa0;"). */
export function decodeNumberCodes(text: string) {
  return text.replace(/&#(x[0-9a-f]+|\d+);/gi, (m, code: string) => {
    const n = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code);
    if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff) return m;
    return n === 0xa0 ? " " : String.fromCodePoint(n);
  });
}

// Names some boards put in place of a hidden employer, or a page heading read as the company.
const NO_NAME =
  /^(important company of the sector|leading|leading company|leading (mnc|organi[sz]ation|client|firm)|nameless|confidential|undisclosed|company confidential|stealth|stealth startup|recognized|reputed (company|mnc|organi[sz]ation)|talent acquisition team|hiring team|recruitment team|our client|a client|client of .*|t\d{2,4}|company not (named|listed|disclosed)|(bengaluru|bangalore|mumbai|delhi|gurugram|gurgaon|noida|pune|chennai|hyderabad|kolkata) office)$/i;

/**
 * A careers-site tenant id used as the name: "CheckPointSoftwareTechnologies2" becomes "Check Point". Only names with
 * no spaces that end in digits, so a real name written in one word ("HubSpot") is left alone (2 Dec 2026).
 */
export function tenantName(name: string) {
  const m = /^([A-Za-z]+?)\d+$/.exec(name);
  if (!m || !/[a-z][A-Z]/.test(m[1])) return name;
  const words = m[1].replace(/((?:Software|Technologies|Technology|Solutions|Services|India|Inc|Ltd|Limited))+$/, "") || m[1];
  return words.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/** A company name as a person would write it: escaped symbols put back, and hidden employers left blank. */
export function cleanCompany(name: string) {
  const fixed = name
    .replace(/\\?u0026/gi, "&")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    // A web-escaped name: "Espire%20Education%20Pvt.%20Ltd" (4 Dec review).
    .replace(/%20/g, " ")
    // A numbered heading from the posting's text: "1. About iDream Education" (7 Dec review, 88 people).
    .replace(/^\d+\.\s*about\s+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    // Some boards repeat the name: "GoKwik GoKwik".
    .replace(/^(.+?) \1$/i, "$1");
  // A careers-site id with the legal suffix glued on: "Razorpaysoftwareprivatelimited" becomes "Razorpay".
  const glued = /^([a-z]{3,}?)(?:software|technologies|technology|solutions|services|india)?(?:privatelimited|pvtltd)$/i.exec(fixed);
  const named = glued ? glued[1][0].toUpperCase() + glued[1].slice(1).toLowerCase() : tenantName(fixed);
  // A country code, or a tagline with several commas ("Rewards, Payouts, Perks, Loyalty & Engagement"), isn't a company.
  if (/^(us|usa|uk|in|india|global|remote)$/i.test(named) || (named.match(/,/g) ?? []).length >= 2) return "";
  return NO_NAME.test(named) ? "" : named;
}

// Short names for the same employer, so "HPE" and "Hewlett Packard Enterprise" count as one.
const ALIASES: Record<string, string> = { hpe: "hewlettpackardenterprise", gskcareers: "gsk", aws: "amazonwebservices" };

/**
 * A looser key than roleKey for spotting the same role listed twice: ignores the company's aside in
 * brackets ("Lyric (lyric.tech)") and places in brackets after the title ("… (Hybrid- Bangalore) (Bangalore East)").
 */
// Indian places and work settings a title can end with: "Enterprise AE | New Logo | Mumbai" and "… | Bangalore" are one
// role posted per city (27 Nov review: Jamf three times). Other countries stay apart: a UK role isn't an Australian one.
const TITLE_PLACE = /^(bengaluru|bangalore|mumbai|delhi|new delhi|ncr|delhi ncr|gurgaon|gurugram|noida|pune|chennai|hyderabad|kolkata|ahmedabad|kochi|jaipur|chandigarh|lucknow|indore|surat|nagpur|bhopal|coimbatore|kanpur|patna|vadodara|visakhapatnam|vizag|thane|navi mumbai|ludhiana|india|pan india|remote|hybrid|on-?site|east|west|north|south)$/;

/**
 * One row per role a company posts again and again with small changes after a dash: Frost & Sullivan listed
 * "Business Development Executive – Industrial", "– Healthcare", "– Mobility" and three more (2 Dec 2026 review).
 * Only when a company has 3 or more rows with the same title before the dash, so two real roles like
 * "AE - Enterprise" and "AE - Mid-Market" both stay. The newest row of each group is kept; order is unchanged.
 */
export function mergeRepeats<T>(rows: T[], read: (r: T) => { company: string; title: string; time: number }) {
  const keyOf = (r: T) => {
    const { company, title } = read(r);
    const base = title.replace(/([a-z])\d{1,2}\s*$/i, "$1").split(/\s*[–—|(]\s*|\s+-\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    return `${companyKey(company.replace(/\(.*?\)/g, " "))}|${base}`;
  };
  const groups = new Map<string, T[]>();
  for (const r of rows) groups.set(keyOf(r), [...(groups.get(keyOf(r)) ?? []), r]);
  const drop = new Set<T>();
  for (const g of groups.values()) {
    if (g.length < 3) continue;
    const newest = g.reduce((a, b) => (read(b).time > read(a).time ? b : a));
    for (const r of g) if (r !== newest) drop.add(r);
  }
  return rows.filter((r) => !drop.has(r));
}

export function sameRoleKey(company: string, title: string) {
  const c = companyKey(company.replace(/\(.*?\)/g, " "));
  const t = title
    // A store or requisition code at the end ("Sales Executive Fmb 02", "Sales Executive 1344") is one role per store.
    .replace(/(\s+[a-z]{0,4}\s?\d{1,5})+\s*$/i, "")
    // A copy number glued to the last word ("…Bangalore2", "…Bangalore3": PhonePe, 12 Dec) is the same role.
    .replace(/([a-z])\d{1,2}\s*$/i, "$1")
    .toLowerCase()
    .replace(/\((?:[^()]*\b(bengaluru|bangalore|india|remote|hybrid|on-?site|east|west|north|south)\b[^()]*)\)/g, " ")
    // Drop trailing "| Mumbai", " - Chennai/Hyderabad", ", Bengaluru" parts made only of Indian places.
    .split(/\s*[|–—]\s*|\s+-\s+|\s*,\s*/)
    .filter((part, i) => i === 0 || !part.split(/\s*\/\s*|\s+or\s+|\s*&\s*/).every((w) => TITLE_PLACE.test(w.trim())))
    .join(" ")
    .replace(/[^a-z0-9]/g, "");
  return `${ALIASES[c] ?? c}|${t}`;
}

/**
 * Job boards that repost other companies' roles under their own name (Jobgether, beBee). Their link opens the
 * board, not the employer, and the same role comes back under new ids: kept out of every list.
 */
/**
 * True for a shared role read from LinkedIn: a LinkedIn listing ("linkedin:") or a hiring post ("lipost:", which
 * names the person who posted it). These show inside the app only, never on public pages or in emails to non-members.
 */
/** A role someone shared in a LinkedIn post (careersRefresh.postPool), saved for a member as careers:lipost:… */
export const isHiringPost = (externalId?: string) => !!externalId?.includes("lipost:");

/** Who shared a hiring post, from the first lines postPool writes: "Shared in a LinkedIn post by Name (headline)." */
export function hiringPoster(description?: string): { name?: string; profile?: string } {
  const first = description?.split("\n", 1)[0] ?? "";
  const by = first.match(/^Shared in a LinkedIn post by (.+?)\.?$/)?.[1];
  const name = by && by !== "someone at the company" ? by.split(" (")[0].trim() : undefined;
  const profile = description?.match(/^Their profile: (https?:\/\/\S+)/m)?.[1];
  return { name: name || undefined, profile };
}

export function inAppOnly(externalId: string) {
  return externalId.startsWith("linkedin:") || externalId.startsWith("lipost:");
}

// Job boards that repost others' roles, and recruiting agencies hiring for unnamed clients (added 17 Nov after a
// review of everyone's lists: HuntingCube, 2coms, "Hiring Specialist | BFSI…", SKS HR…). Agency-style names count too,
// but not "consultancy services" (that would catch Tata Consultancy Services).
export const AGGREGATORS =
  /\b(jobgether|bebee|talent\.com|jooble|careerjet|huntingcube|2coms|weekday ai|careerbloc|remotestar|corporate stalwarts|insight global|n human resources|headway tek|h3 technologies|hiring specialist|hr solutions?|human resources?|staffing|recruitment|recruiters?|placements?|manpower)\b/i;

/**
 * Agencies let in on purpose (1 Dec 2026): Michael Page posts India sales roles for clients that never reach the
 * client's own careers page. Members see them, labelled "for a client", with no referral or HR help (the agency is
 * not the employer). They stay out of everything public: the Hiring Index, LinkedIn posts, role pages, the connector.
 */
export const CLIENT_AGENCY = /^michael page$/i;
export const forClient = (company: string) => CLIENT_AGENCY.test(company.trim());
/** Not shown on public pages or posts: a reposting board or agency, or an agency let in for members only. */
export const notPublic = (company: string) => AGGREGATORS.test(company) || forClient(company);

/**
 * A company name that isn't one: a legal suffix alone ("LLP"), a placeholder ("Company not listed"), or a scrap of
 * sentence the board put in the company field ("due to several reasons."). Such listings look scraped and can't be
 * checked, so they're skipped when saved and hidden from lists (27 Nov 2026 review).
 */
export function junkCompany(name: string) {
  const n = name.trim();
  if (n.length < 2) return true;
  // A country code in the company slot ("US"), as cleanCompany blanks it.
  if (/^(us|usa|uk|in|india|global|remote)$/i.test(n)) return true;
  if (/^(llp|pvt|pvt\.? ltd\.?|ltd\.?|inc\.?|limited|private limited|company|careers?|n\/?a|none|null|undefined|unknown|confidential|role|job|jobs|hiring)$/i.test(n)) return true;
  if (/\b(not (listed|disclosed|mentioned|specified)|undisclosed|company name)\b/i.test(n)) return true;
  // A job board's name in the company slot means the employer is unknown ("Company not listed" on cards).
  if (/^(indeed(\.com|\.co\.in)?|naukri(\.com)?|foundit|monster|glassdoor|shine(\.com)?|timesjobs|linkedin jobs)$/i.test(n)) return true;
  const words = n.split(/\s+/);
  // Reads as a clause, or every word in lower case like a sentence: a company name doesn't ("boAt", "iMerit" are fine).
  if (/\b(due to|several|reasons?|because|we are|you will)\b/i.test(n)) return true;
  // A job ad's button text in the company slot: "Apply for the Customer Success Manager job" (30 Nov review).
  if (/^apply (for|to|now)\b/i.test(n)) return true;
  // A page heading, not an employer: "Best Omnichannel and Multichannel Retail Software Solutions".
  if (/^(best|top)\s/i.test(n) && words.length >= 4) return true;
  // A category, not an employer: "IT Training and Certification Courses".
  if (/\b(courses|certification courses|training and certification)\b/i.test(n)) return true;
  if (words.length >= 3 && words.every((w) => /^[a-z]/.test(w))) return true;
  // Ends with a full stop that isn't a legal suffix ("Ltd.", "Inc." are fine).
  if (/\.$/.test(n) && words.length >= 3 && !/\b(ltd|inc|co|corp|llc|plc|pvt|bros|ag|sa|bv)\.$/i.test(n)) return true;
  return false;
}

/**
 * A shop-floor retail job (owner, 27 Nov: "biba shouldnt be included"): sales staff in a store, mall or showroom,
 * or at a fashion, apparel or jewellery retail brand. JobPipe is for B2B sales people, so these are never saved
 * or shown.
 */
export function storeRetailJob(j: { company: string; title: string; location?: string }) {
  if (/\b(biba|w for woman|fabindia|westside|pantaloons|lifestyle stores|max fashion|reliance trends|tanishq|caratlane|kalyan jewellers|malabar gold|bluestone|lenskart|decathlon|ikea|croma|reliance digital)\b/i.test(j.company)) return true;
  if (/\b(apparel|fashion|boutique|jewel+e?rs?|retail stores?)\b/i.test(j.company)) return true;
  if (/\b(mall|showroom|outlet|store)\b/i.test(j.location ?? "")) return true;
  if (/\b(store|showroom|retail|floor|counter)\s+(sales|executive|associate|staff)\b|\bsales (associate|staff|girl|boy)\b|\bfashion consultant\b/i.test(j.title)) return true;
  return false;
}

// Job boards whose own page is a fine place to apply when the company's isn't known: since 13 Nov their
// listings are kept (most India SDR roles are only there). Reposting boards (AGGREGATORS) still aren't.
const APPLY_BOARDS: [RegExp, string][] = [
  [/(^|\.)linkedin\.com$/i, "LinkedIn"],
  [/(^|\.)naukri\.com$/i, "Naukri"],
  [/(^|\.)indeed\.[a-z.]+$/i, "Indeed"],
  [/(^|\.)foundit\.[a-z.]+$/i, "Foundit"],
  [/(^|\.)instahyre\.com$/i, "Instahyre"],
  [/(^|\.)iimjobs\.com$/i, "iimjobs"],
  [/(^|\.)hirist\.[a-z.]+$/i, "Hirist"],
  [/(^|\.)cutshort\.io$/i, "Cutshort"],
  [/(^|\.)wellfound\.com$/i, "Wellfound"],
  [/(^|\.)glassdoor\.[a-z.]+$/i, "Glassdoor"],
  [/(^|\.)shine\.com$/i, "Shine"],
];

/** "Naukri" for a Naukri link: the job board a link opens, when it's one people apply through. Null otherwise. */
export function applyBoard(url?: string | null) {
  if (!url) return null;
  try {
    const host = new URL(url).hostname;
    return APPLY_BOARDS.find(([re]) => re.test(host))?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * The application form itself, not the job's overview page. Ashby and Lever show the description first and keep
 * the form on its own page (/application, /apply), so Apply and the autofill bookmark used to land a click short
 * (found 23 Nov on CodeRabbit's Ashby posting). Other links come back unchanged.
 */
export function formLink(url?: string | null) {
  if (!url) return url ?? undefined;
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    if (u.hostname === "jobs.ashbyhq.com" && parts.length === 2) u.pathname = `/${parts[0]}/${parts[1]}/application`;
    else if (/^jobs\.(eu\.)?lever\.co$/.test(u.hostname) && parts.length === 2) u.pathname = `/${parts[0]}/${parts[1]}/apply`;
    else return url;
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * The employer a recruiter's posting is really for, when its text opens by naming another company ("Buildesk is a
 * fast-growing PropTech platform…" under Cravingcode): shown as "Hiring for Buildesk" so the header and the text
 * never disagree (27 Nov review). Null when the text doesn't clearly name a different company.
 */
export function hiringFor(description: string | undefined, company: string): string | null {
  if (!description) return null;
  // Only the first line counts, and words must sit on it with plain spaces: "About Us\n\nWe…" or a heading
  // like "Company Description" is never a company (28 Nov dry run found 600+ of those).
  const start = description.trim().slice(0, 300).split(/\r?\n/)[0];
  const word = "[A-Z][A-Za-z0-9&.'-]+";
  const nameRe = `(${word}(?: ${word}){0,2})`;
  const m = start.match(new RegExp(`^(?:About )?${nameRe} (?:is|are|was) (?:a|an|the|one|india's|a leading)\\b`)) ?? start.match(new RegExp(`^About ${nameRe} ?:`));
  if (!m) return null;
  // "Buildesk Buildesk" (a logo's alt text before the name) → "Buildesk".
  const name = m[1].trim().replace(/^(\S+)(?: \1)+$/, "$1");
  const NOT_NAMES = /^(we|us|uswe|our|the|this|it|here|there|these|those|next|collect|construction|revit|company|description|role|job|position|team|client|about|overview|summary|you|they|he|she|who|what|why|opportunity|responsibilities|requirements)$/i;
  if (name.split(" ").some((w) => NOT_NAMES.test(w))) return null;
  // Shouty headings ("ABOUT MORPHO") aren't trusted.
  if (name.length > 4 && name === name.toUpperCase() && !/\d|\./.test(name)) return null;
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const [a, b] = [key(name), key(company)];
  if (!a || !b || a.includes(b) || b.includes(a) || a.slice(0, 5) === b.slice(0, 5)) return null;
  return name;
}
