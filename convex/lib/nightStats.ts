// The numbers block of the owner's night email (owner, 1 Dec 2026): who joined, who used it, what they did, who paid.

export type Totals = { jobs: number; scored: number; tailored: number; applied: number };

export type NightFacts = {
  signedUp: number;
  letInToday: number;
  letIn: number;
  setUp: number;
  activeToday: number;
  activeWeek: number;
  totals: Totals;
  /** Last night's totals, so the email can show what changed today. Missing on the first night. */
  before: Totals | null;
  practice: number;
  paidToday: { count: number; paise: number };
  paidAll: { count: number; paise: number };
  payingNow: number;
  partnerNow: number;
};

const rupees = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;

export function nightLines(f: NightFacts): string {
  const d = (k: keyof Totals) => (f.before ? Math.max(0, f.totals[k] - f.before[k]) : null);
  const done = f.before
    ? `- Done today: ${d("scored")} jobs scored, ${d("tailored")} CVs tailored, ${d("applied")} applied, ${d("jobs")} jobs added`
    : "- Done today: first night, so no change to show yet (from tomorrow)";
  return [
    "TODAY IN NUMBERS (last 24 hours, your accounts left out)",
    `- New: ${f.signedUp} signed up, ${f.letInToday} let in`,
    `- Members: ${f.letIn} let in, ${f.setUp} set up`,
    `- Active: ${f.activeToday} opened JobPipe today, ${f.activeWeek} this week`,
    done,
    `- All time: ${f.totals.scored} scored, ${f.totals.tailored} tailored, ${f.totals.applied} applied`,
    `- Interview practice: ${f.practice} sessions`,
    `- Payments today: ${f.paidToday.count}${f.paidToday.count ? ` (${rupees(f.paidToday.paise)})` : ""}`,
    `- Paying now: ${f.payingNow} (plus ${f.partnerNow} on partner deals). All time: ${f.paidAll.count} payments, ${rupees(f.paidAll.paise)}`,
  ].join("\n");
}
