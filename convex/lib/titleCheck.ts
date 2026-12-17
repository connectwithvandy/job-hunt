// The AI title check (29 Nov): the word rules in salesRoles.ts miss junk like "Mortgage Loan Officer" or
// "Store Sales Associate". A title never seen before goes to the cheapest AI model once, in batches; its
// verdict is saved forever, so each title costs about $0.00002 and never twice. Pure helpers here; the AI
// call is checkTitles in brain.ts and the saving is in titleVerdicts.ts.

/** Titles sent to the AI in one go. */
export const TITLE_BATCH = 100;

/** How a title is looked up: lower case, spacing and punctuation evened out, so "Sr. AE " and "sr ae" share a verdict. */
export function titleKey(title: string) {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}&+/]+/gu, " ")
    .trim()
    .slice(0, 200);
}

/** The distinct titles in these jobs that have no verdict yet, with one company each to give the AI context. */
export function unseenTitles(jobs: { title: string; company: string }[], known: Set<string>) {
  const out = new Map<string, { key: string; title: string; company: string }>();
  for (const j of jobs) {
    const key = titleKey(j.title);
    if (!key || known.has(key) || out.has(key)) continue;
    out.set(key, { key, title: j.title, company: j.company });
  }
  return [...out.values()];
}

/** Splits a list into groups of `size`. */
export function chunks<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Jobs sales people often move into, kept whatever the AI says (owner, 30 Nov 2026): business operations,
 * strategy and operations, chief of staff, founder's office, revenue / billing / sales ops, sales commission,
 * corporate sales and partnerships (added after the second look the same day). 17 Dec: B2B marketing (product, growth,
 * demand, field, partner, lifecycle, ABM, marketing ops, head of marketing), which older AI verdicts marked "not sales".
 * The 30 Nov look back flagged these as "not sales" and they were near the top of most members' lists.
 */
const ALWAYS_KEEP =
  /\b(business|biz)\s*(&|and)?\s*op(eration)?s\b|\bstrategy\s*(&|and|\/)?\s*(business\s+)?op(eration)?s\b|\bchief of staff\b|\bfounder'?\s*s?\s*office\b|\brev(enue)?\s*ops?\b|\brevenue\s+operations?\b|\bbilling\s*(&|and)?\s*revenue\b|\bsales\s+(commission|compensation|comp|ops|operations)\b|\bcorporate\s+sales\b|\bpartnerships\b|\b(product|growth|demand|field|partner|lifecycle|b2b|account[\s-]*based)\s+marketing\b|\bdemand\s+gen(eration)?\b|\bmarketing\s+op(eration)?s\b|\bhead\s+of\s+marketing\b/i;

export function alwaysKeep(title: string) {
  return ALWAYS_KEEP.test(title);
}

/** Drops jobs whose title the AI said is not a sales job. A title with no verdict (not checked, or the AI failed) stays. */
export function keepSales<J extends { title: string }>(jobs: J[], notSales: Set<string>) {
  return jobs.filter((j) => alwaysKeep(j.title) || !notSales.has(titleKey(j.title)));
}
