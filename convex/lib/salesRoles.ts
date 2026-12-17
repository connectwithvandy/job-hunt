// Every kind of sales job JobPipe covers, with the different names companies use for each.
// Offered when picking roles; the short forms below also let "SDR" match "Sales Development Representative".

/** Team-lead titles added on 3 Nov 2026: AE leads were missed because no leadership title fit them. Also added to existing tracks (users.addLeaderTitles). */
export const SALES_LEADER_EXTRAS = ["Account Executive Team Lead", "Account Executive Manager", "Sales Team Lead"];

export const SALES_ROLES = [
  {
    key: "sdr",
    name: "SDR / BDR",
    color: "#A78BFA",
    titles: [
      "Sales Development Representative",
      "SDR",
      "Business Development Representative",
      "BDR",
      "Business Development Executive",
      "Inside Sales Representative",
      "Inside Sales Executive",
      "Lead Development Representative",
      "Market Development Representative",
      "Account Development Representative",
      "Outbound Sales Representative",
    ],
    pitch: "Books meetings that turn into real pipeline, and keeps the activity numbers up.",
  },
  {
    key: "sdr-leadership",
    name: "Sales and Business Development Leadership",
    color: "#C6FF3D",
    titles: [
      "Sales Development Manager",
      "SDR Manager",
      "BDR Manager",
      "Senior Manager Sales Development",
      "Head of Sales Development",
      "Director of Sales Development",
      "Inside Sales Manager",
      "SDR Team Lead",
      "Business Development Manager",
      "Head of Business Development",
      "Director of Business Development",
      "Senior Manager Business Development",
      "Outbound Sales Manager",
      "Business Development Lead",
      "VP Business Development",
      "AVP Business Development",
    ],
    pitch: "Builds and scales SDR teams across regions that beat pipeline targets.",
  },
  {
    key: "account-executive",
    name: "Account Executive",
    color: "#FB923C",
    titles: ["Account Executive", "Senior Account Executive", "Enterprise Account Executive", "Mid-Market Account Executive", "SMB Account Executive", "Commercial Account Executive", "Strategic Account Executive", "Full Cycle Account Executive", "Founding Account Executive"],
    // No "Sales Executive" (17 Nov): it matched every inside, field and corporate sales executive in India and buried
    // the real AE roles (20 of 35 AE people had no strong fit in a week).
    pitch: "Knows the full cycle from first call to close, and how pipeline is really built.",
  },
  {
    // Its own role since 23 Nov (a member had to type it under "Others"). Before Account Management, so a
    // "Customer Success Manager" job is sorted here; Account Management keeps the title for tracks made earlier.
    key: "customer-success",
    name: "Customer Success",
    color: "#2DD4BF",
    titles: [
      "Customer Success Manager",
      "Senior Customer Success Manager",
      "Enterprise Customer Success Manager",
      "Strategic Customer Success Manager",
      "Customer Success Lead",
      "Customer Success Team Lead",
      "Head of Customer Success",
      "Director of Customer Success",
      "Customer Success Associate",
      "Customer Success Executive",
      "Client Success Manager",
    ],
    pitch: "Keeps customers getting value: onboarding, adoption, renewals and expansion.",
  },
  {
    key: "account-management",
    name: "Account Management",
    color: "#34D399",
    titles: ["Account Manager", "Key Account Manager", "Strategic Account Manager", "Enterprise Account Manager", "Renewals Manager", "Customer Success Manager"],
    pitch: "Grows existing customers: renewals, upsell and expansion.",
  },
  {
    key: "sales-leadership",
    name: "Sales Leadership",
    color: "#F87171",
    titles: ["Sales Manager", "Regional Sales Manager", "Area Sales Manager", "Head of Sales", "Director of Sales", "VP Sales", "Country Manager", "Chief Revenue Officer", ...SALES_LEADER_EXTRAS],
    pitch: "Leads sales teams to a number: hiring, coaching, forecasting and territory planning.",
  },
  {
    key: "partnerships",
    name: "Partnerships and Business Development",
    color: "#FACC15",
    // More partner titles added 17 Dec 2026 (owner's call, GTM positioning).
    titles: ["Business Development Manager", "Partner Manager", "Channel Sales Manager", "Alliances Manager", "Partnerships Manager", "Head of Partnerships", "Strategic Partnerships Manager", "Partnerships Lead", "Director of Partnerships", "Partner Development Manager", "Channel Partner Manager", "Partner Success Manager", "Head of Alliances"],
    pitch: "Opens new revenue through partners, channels and new markets.",
  },
  {
    key: "presales",
    name: "Pre-sales and Solutions",
    color: "#60A5FA",
    titles: ["Solutions Engineer", "Sales Engineer", "Presales Consultant", "Solutions Consultant", "Presales Engineer"],
    pitch: "Wins the technical side of the deal: demos, proofs of concept and solution design.",
  },
  {
    key: "gtm-strategy",
    name: "GTM Strategy and RevOps",
    color: "#F472B6",
    titles: ["GTM Strategy", "Revenue Operations", "Sales Operations", "Founder's Office GTM", "Founder's Office", "Business Operations"],
    pitch: "Fixes funnels with data: conversion, territory and handoff design.",
  },
  {
    key: "ai-gtm",
    name: "AI GTM",
    color: "#38BDF8",
    titles: ["GTM Engineer", "AI GTM", "Growth Engineer Sales", "GTM Automation"],
    pitch: "A sales leader who builds the AI workflows that make reps faster.",
  },
  {
    // Added 29 Nov 2026 (owner's call). AI GTM stays as it is: 22 members had picked it.
    key: "gtm-engineering",
    name: "GTM Engineering",
    color: "#22D3EE",
    titles: ["GTM Engineer", "GTM Engineering", "GTM Engineering Lead", "Head of GTM Engineering", "GTM Systems Engineer", "GTM Automation Engineer", "Revenue Engineer"],
    pitch: "Builds the data, tools and automations behind pipeline: enrichment, routing and outbound systems.",
  },
  {
    // Added 17 Dec 2026 (owner's call): JobPipe now covers GTM roles, and B2B marketing is the GTM group it was missing.
    key: "marketing",
    name: "B2B Marketing",
    color: "#A3E635",
    titles: [
      "Product Marketing Manager",
      "Senior Product Marketing Manager",
      "Head of Product Marketing",
      "Demand Generation Manager",
      "Growth Marketing Manager",
      "Field Marketing Manager",
      "Account Based Marketing Manager",
      "Partner Marketing Manager",
      "Lifecycle Marketing Manager",
      "Marketing Operations Manager",
      "B2B Marketing Manager",
      "Head of Marketing",
      "Director of Marketing",
      "VP Marketing",
    ],
    pitch: "Builds pipeline with sales: positioning, demand generation, launches and campaigns that turn into revenue.",
  },
];

/** Short forms companies put in job titles, written out, so a search for one finds the other. */
const SHORT_FORMS: Record<string, string> = {
  sdr: "sales development representative",
  bdr: "business development representative",
  bde: "business development executive",
  bdm: "business development manager",
  bd: "business development",
  ldr: "lead development representative",
  mdr: "market development representative",
  adr: "account development representative",
  isr: "inside sales representative",
  ae: "account executive",
  kam: "key account manager",
  csm: "customer success manager",
  cro: "chief revenue officer",
  vp: "vice president",
  avp: "assistant vice president",
  rep: "representative",
  sr: "senior",
  mgr: "manager",
  exec: "executive",
  biz: "business",
  gtm: "go to market",
  revops: "revenue operations",
  ops: "operations",
};

/** A title in lowercase words, with short forms written out: "Sr. SDR" becomes "senior sales development representative". */
export function fullTitle(title: string) {
  return title
    .toLowerCase()
    .replace(/go-to-market/g, "go to market")
    .split(/[^a-z0-9']+/)
    .filter(Boolean)
    .map((w) => SHORT_FORMS[w] ?? w)
    .join(" ");
}

/** True when the job title holds every word searched for. Loose boards also match descriptions. */
export function titleMatches(searched: string, title: string) {
  // Short forms written out on both sides, so a search for "SDR" keeps "Sales Development Rep" and the other way round.
  const t = fullTitle(title);
  const s = fullTitle(searched);
  // Any Account Executive search takes every title holding "account executive", whatever comes before or after:
  // "Enterprise AE" also finds "Account Executive, Commercial & SMB (India)" and "Technical Account Executive" (owner's call, 17 Nov).
  if (/\baccount executive\b/.test(s) && /\baccount executive\b/.test(t)) return true;
  if (otherFunction(searched, title)) return false;
  const words = s.split(" ").filter((w) => w && !FILLER.has(w));
  // Whole words only (a plural is fine): "Salesforce Engineer" doesn't hold "sales", "Sales Managers" holds "manager".
  const tw = new Set(t.split(" "));
  const has = (w: string) => tw.has(w) || tw.has(`${w}s`) || (w.endsWith("s") && tw.has(w.slice(0, -1)));
  // "Account Executive" isn't "Accounting Executive", "Accounts Executive" or "Executive - Accounts Payable".
  const accounting = /\baccount(ing|ant)|\baccounts (executive|payable|receivable|assistant|officer)|\bexecutive\W+accounts\b/;
  if (accounting.test(t) && !accounting.test(words.join(" "))) return false;
  // "Business Operations", "Sales Operations": the word before "operations" must sit right next to it. Any order let in
  // "HR Business Partner (m/w/d) Operations", "Revenue & People Operations Supervisor" and "Sales & Operations
  // Execution Manager" (29 Nov). "&" is kept as "and" so "Sales & Operations" doesn't read as "Sales Operations".
  if (!opsTogether(words, fullTitle(title.replace(/&/g, " and ")))) return false;
  // A rep search leaves out the reps' team leads and managers; the leadership role finds those.
  if (!isLeader(words)) return words.every(has) && !(words.includes("representative") && isLeader(t.split(" ")));
  // A leader search takes any leader word: "SDR Manager" also finds "Head of Sales Development" and
  // "Director, Sales Development". Leaders run the reps, so their titles rarely say "representative".
  const rest = words.filter((w) => !LEADER.has(w) && w !== "representative" && w !== "team");
  // A search with nothing but leader words ("Team lead", "Manager") would take every lead in every field: on 29 Nov
  // one member's "Team lead" pulled ~6,900 roles like "React Team Lead" and "Clinical Trial Manager" into the shared
  // list. Such a search keeps only leads of a sales-side team: "Sales Team Lead", "Partnerships Lead", "GTM Lead".
  if (!rest.length) return isLeader(t.split(" ")) && SALES_SIDE.test(t);
  return isLeader(t.split(" ")) && rest.every(has);
}

/**
 * The fewest titles whose searches still find every role: a title holding all the words of a shorter one goes
 * ("enterprise account executive" is found by searching "account executive"), and short forms count once ("SDR").
 */
export function coreTitles(titles: string[]) {
  const sets = [...new Map(titles.map((t) => [fullTitle(t), t])).entries()].map(([full, t]) => ({ t, w: new Set(full.split(" ").filter((x) => x && !FILLER.has(x))) }));
  return sets.filter((a) => !sets.some((b) => b !== a && b.w.size < a.w.size && [...b.w].every((x) => a.w.has(x)))).map((a) => a.t);
}

/**
 * The track whose titles fit a job title most closely: "Sales Development Manager" matches both "Sales Manager"
 * (sales leadership) and "Sales Development Manager" (SDR leadership), and the second shares more words, so it wins.
 * Ties go to the earlier track. Undefined when no track's titles fit.
 */
export function trackForTitle(tracks: { key: string; titles: string[] }[], title: string) {
  const have = new Set(fullTitle(title).split(" "));
  let best: { key: string; n: number } | undefined;
  for (const t of tracks) {
    for (const x of t.titles) {
      if (!titleMatches(x, title)) continue;
      const n = fullTitle(x).split(" ").filter((w) => w && !FILLER.has(w) && have.has(w)).length;
      if (!best || n > best.n) best = { key: t.key, n };
    }
  }
  return best?.key;
}

/** Jobs in another function, technical roles included. "Senior Engineer - Business Operations" holds "business operations" but isn't a GTM role. */
const OTHER_FUNCTION =
  /\b(engineer|engineering|developer|software engineer|software developer|software development (manager|engineer)|full ?stack|fullstack|frontend|front end|backend|back end|delivery|programmer|devops|sre|scientist|designer|architect|product manager|product owner|program manager|tech|technical|technology manager|presales|pre sales|pre-sales|solutions consultant|data analyst|qa|tester|recruiter|talent acquisition|accountant|nurse|physician|pharmacist|teacher|lawyer|paralegal|counsel)\b/;

/** Whether a title belongs to another function than the one searched for; "Sales Engineer" still matches a "Sales Engineer" search. */
export function otherFunction(searched: string, title: string) {
  const s = searched.toLowerCase();
  const t = title.toLowerCase();
  const found = t.match(new RegExp(OTHER_FUNCTION.source, "g")) ?? [];
  if (found.some((f) => !s.includes(f))) return true;
  // A "Solutions Engineer" search took factory, chip-plant and in-house IT engineers (24 Nov: "Engineer - Manufacturing
  // Solutions" at Kone, "Senior Systems and Solutions Engineer" at GlobalFoundries). An engineer or consultant title
  // naming one of these fields isn't a pre-sales job, unless the title also says sales.
  return /\b(engineer|consultant)\b/.test(t) && !/\bsales\b/.test(t) && INTERNAL_FIELD.test(t) && !INTERNAL_FIELD.test(s);
}

/** Words that put a title on the sales side, after fullTitle (so "SDR" and "GTM" are already written out). */
const SALES_SIDE =
  /\b(sales|selling|account|accounts|business development|customer success|client success|partner|partners|partnerships?|alliances?|channels?|revenue|go to market|presales|pre sales|solutions (engineer|engineering|consultant|consulting)|renewals?|inside sales|country manager|relationship manager|client manager|commercial (director|officer|lead|head)|head of commercial|business expansion|expansion manager|territory|territories|deal desk|(?:product|growth|demand|field|partner|lifecycle|performance|b2b|account based) marketing|demand gen(?:eration)?|marketing (?:manager|lead|director|operations|ops)|head of marketing|director of marketing|vp marketing|cmo)\b/;

const INTERNAL_FIELD = /\b(manufacturing|systems|productivity|clinical|bpm|plant|mechanical|electrical|civil|firmware|hardware|embedded|salesforce)\b/;

const FILLER = new Set(["of", "the", "and", "for", "&"]);
const LEADER = new Set(["manager", "managers", "head", "director", "lead", "leader", "leadership", "vice", "president", "chief", "supervisor"]);

/**
 * True when each "<word> operations" in the search is a phrase in the title too, and not an IT or HR one
 * ("IT Business Operations Manager" at a tribal nation's IT office, 29 Nov).
 */
function opsTogether(words: string[], title: string) {
  return words.every((w, i) => {
    if (w !== "operations" || i === 0 || LEADER.has(words[i - 1])) return true;
    const phrase = `${words[i - 1]} operations?\\b`;
    return new RegExp(`\\b${phrase}`).test(title) && !new RegExp(`\\b(it|hr|people) ${phrase}`).test(title);
  });
}

/** Whether a title names a leader. "Lead Development Representative" is a rep who works leads, not a team lead. */
function isLeader(words: string[]) {
  return words.some((w, i) => LEADER.has(w) && !(w === "lead" && words[i + 1] === "development"));
}

// Finance and back-office jobs that borrow sales words: in India an "Accounts Executive" keeps the books.
// 12 Dec review: "Ecommerce Finance Account Executive (GST)" (Beyond Border) went to 4 people.
const BACK_OFFICE =
  /\b(accounts? (payable|receivable)|accountant|accounting|bookkeep\w*|revenue accounting|f&a|fp&a|taxation|payroll|audit(or)?|(?<!key )(?<!strategic )accounts (executive|assistant|officer|manager))\b|\b(executive|manager)\W+accounts\b|\bfinance (accounts? )?executive\b|\baccounts? (and|&) finance\b|\bfinance (and|&) accounts?\b|\btally\b(?! solutions)/i;

const SHOP_TITLE = /\b(jewell?e?ry|showroom|retail store|store (sales|executive|manager)|food (and|&) beverage|f&b|banquets?|counter sales|beauty advisor)\b/i;

/** A shop, showroom or hotel sales job. They match "Sales Executive" but aren't the B2B roles people come here for. */
export function shopFloor(title: string, location = "") {
  return SHOP_TITLE.test(title.replace(/_/g, " ")) || /\bmall\b/i.test(location);
}

/** A finance or back-office job whose title only looks like sales: "Executive - Accounts Payable". */
export function backOffice(title: string) {
  const t = title.replace(/_/g, " ");
  // 29 Nov look-back: "Accounts Executive - Enterprise" (Keka) and "Global Accounts Executive" (Danaher) are sales jobs
  // that were being dropped. A plain "Accounts Executive" next to a sales word sells; accounting words still win.
  if (SELLS.test(t) && !BOOKS.test(t)) return false;
  return BACK_OFFICE.test(t);
}
const SELLS = /\b(sales|enterprise|b2b|staffing|global accounts|mid-?market|smb)\b/i;
// 30 Nov: "Head -Accounts and Finance" (Sperton) reached 43 members through the leaders-only search.
const BOOKS = /\b(accounts? (payable|receivables?)|accountant|accounting|bookkeep\w*|f&a|fp&a|taxation|payroll|audit(or)?|accounts? (and|&) finance|finance (and|&) accounts?|tally(?! solutions))\b/i;

/**
 * Titles outside B2B sales that a role's words still catch: assistants, and shop-floor, hotel and food sales
 * ("Executive Assistant – Sales", "Catering Sales Executive", "Jewellery Sales Executive"). They move to
 * "looser matches" on Jobs and stay off Today; nothing is deleted (27 Nov review).
 * 29 Nov: gyms, fitness clubs, salons and spas too ("Business Development Manager" at Kris Gethin Gyms read as B2B sales).
 * 29 Nov daily review: shop distributor sales ("Business Development Executive - GT" at Beiersdorf/NIVEA), recruiters
 * ("Senior Manager, Sales Recruiting"), walk-in hiring drives and personal-insurance sales.
 * 30 Nov: pay-team jobs ("UiPath Sales Compensation Manager") were guessed as likely sales matches.
 */
export const offTarget = (title: string, company = "") =>
  // 1 Dec review: "Sales Manager (Delhi)" at AccorHotel went to 15 people; no leading \b so "AccorHotel" matches.
  /(hotels?|resorts?)\b/i.test(company) ||
  // 7 Dec review: hotel chains whose name doesn't say "hotel" (IHG, Marriott, AccorCorpo "Director of Sales").
  /^(marriott|ihg|accor\w*|hyatt|hilton|radisson)\b/i.test(company) ||
  // 2 Dec review: design studios, home-maker job groups, PR agencies, export houses and marketplace sellers posting
  // "BDE" roles that aren't B2B software or services sales.
  /^(mellow designs|overqualified housewives|pepper communications|vrinda international|ergode)\b/i.test(company) ||
  // 3 Dec review: a diagnostic lab's field BDM roles (38 people) and a home-sale BDE ("... (Real Estate)", 65 people).
  /^(dr\.? b\.? lal)/i.test(company) ||
  /\(real estate\)/i.test(title) ||
  // 4 Dec review: a daycare's and a decor firm's BDM roles, and cancer-care patient sales ("BDM : Everhope Oncology").
  /\b(daycare|pre-?school|decor)\b/i.test(company) ||
  /\boncology\b/i.test(title) ||
  // 3 Dec review: PR-agency account executives, community managers and business analysts aren't sales jobs.
  // 7 Dec: product analysts too ("LEAD PRODUCT ANALYST - Business Development", Happiest Minds).
  /\b(pr account executive|community manager|business analyst|product analyst)\b/i.test(title) ||
  // 8 Dec review: drug makers' BD roles (Euploid Pharmaceuticals), ostomy-care field sales (Coloplast), and a bank's
  // consumer-loan "Acquisition Manager" posts (Kotak, ~30 a day, each one sent to the AI check before it said no).
  /\bpharmaceuticals?\b/i.test(company) ||
  /\bostomy\b/i.test(title) ||
  // 9 Dec walk: building-material sales ("Sr. Executive - Business Development – Tile Adhesive", Magicrete).
  /\b(tiles?|tile adhesives?|building materials?)\b/i.test(title) ||
  // 9 Dec review: food-ingredient export sales ("BD Export Sales Manager (Fruit pulp, Puree, Flavor, Fragrance ...)").
  /\b(fruit pulp|puree|flavou?rs?|fragrances?)\b/i.test(title) ||
  // 14 Dec review: an implementation engineer ("Solutions Integration Engineer II", Samsara, 6 people), a placeholder
  // posting ("Regional Sales Enablement Manager (Demo Job)"), home-sale BDMs ("Realestate BDM", Truevisory Realty) and
  // consumer-only roles ("Inside Sales Training Manager - B2C").
  /\b(integration engineer|demo job|real ?estate bdm)\b/i.test(title) ||
  /\brealty\b/i.test(company) ||
  (/\bb2c\b/i.test(title) && !/\bb2b\b/i.test(title)) ||
  (/^kotak\b/i.test(company) && /\b(acquisition manager|trade relationship manager|loan against)\b/i.test(title.replace(/_/g, " "))) ||
  /\b(hospitals?|clinics?|healthcare services|educational|education consultants|school|jewel+e?rs?|apparel|fashion|boutique|gyms?|fitness|wellness|salons?|spas?|yoga|beauty)\b/i.test(company) ||
  /\b(assistant(?!\s+(?:vice president|(?:general )?manager))|food\s*(?:&|and)\s*beverage|f\s*&\s*b|catering|banquet|jewel+e?ry|jewellery|showroom|retail store|store sales|counter sales|decor|furniture|hotel|restaurant|real estate site|telecaller|tele-?calling|retail sales|retail|marketing executive|research executive|intelligence & research|hospital|pharma(?:ceutical)? sales|medical representative|admissions?|counsellor|counselor|metals?|steel|cement|chemicals|gym|fitness|membership (sales|advisor|consultant)|personal trainer|salon|spa|gt|general trade|modern trade|recruit(?:ing|er)|walk-?in|walking drive|personal insurance|hr business partner|human resources|order to cash|finance technology|demand planner|s&op|accounts,? administration|sales compensation|only female|female candidates?|freelanc\w*|(?:compensation|payroll) (?:manager|analyst|specialist|lead|partner|executive))\b/i.test(title);

/**
 * Whether a job someone held (or typed as wanted) is a sales or GTM job, for letting people in at sign-up (1 Dec).
 * Kinder than the job-list filters: a retail or insurance seller moving to SaaS sales counts, since that is who
 * programs like SaasPire send. Books, recruiting and pay-team jobs that borrow sales words don't count, and nor
 * does a tech job unless it is a selling one ("Sales Engineer", "Solutions Consultant").
 */
export function salesTitle(title: string) {
  const t = fullTitle(title);
  if (!t) return false;
  if (backOffice(title)) return false;
  if (/\b(recruit\w*|talent acquisition|hr business partner|human resources|sales compensation|compensation|payroll)\b/.test(t)) return false;
  if (OTHER_FUNCTION.test(t) && !/\b(sales|selling|go to market|presales|pre sales|solutions (engineer|engineering|consultant|consulting)|customer success|account|accounts|partner|partnerships?)\b/.test(t)) return false;
  return SALES_SIDE.test(t) || ALWAYS_KEEP_SALES.test(title);
}

/** Same as alwaysKeep in titleCheck.ts (kept here so the two files don't import each other). */
const ALWAYS_KEEP_SALES =
  /\b(business|biz)\s*(&|and)?\s*op(eration)?s\b|\bstrategy\s*(&|and|\/)?\s*(business\s+)?op(eration)?s\b|\bchief of staff\b|\bfounder'?\s*s?\s*office\b|\brev(enue)?\s*ops?\b|\brevenue\s+operations?\b|\bcorporate\s+sales\b|\bpartnerships\b|\b(product|growth|demand|field|partner|lifecycle|b2b|account[\s-]*based)\s+marketing\b|\bdemand\s+gen(eration)?\b|\bmarketing\s+op(eration)?s\b|\bhead\s+of\s+marketing\b/i;
