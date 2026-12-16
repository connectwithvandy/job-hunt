// What JobPipe costs. The pricing page, the terms and the checkout all read these, so a change here changes all of them.

export const PLANS = {
  trialDays: 7,
  /** 1 month: one payment, no auto-renewal. Back on sale 19 Nov 2026 for people who want a short try first. 16 Dec 2026: ₹699 to ₹599 (owner: 699 looked high; the pass still saves ₹298). */
  full: 599,
  founding: 499,
  /** Founding price for the next 50 payers (17 Nov 2026: 0 had paid). 16 Dec 2026: closed to new payers (0 seats);
   *  people who already paid a founding price keep it, as promised. */
  foundingSeats: 0,
  /** The Job Hunt Pass: one payment for 3 months, no auto-renewal. */
  passMonths: 3,
  pass: 1499,
  foundingPass: 999,
  /** The Week Pass: 7 days of every AI tool, one payment, no auto-renewal. No founding price: it's already small. */
  week: 349,
  weekDays: 7,
  /** Group seats for sales communities, bootcamps and outplacement, per seat per month. */
  seat: 599,
  minSeats: 10,
  /** "Invite a friend": the friend gets this much off their first purchase; the inviter gets it off one purchase per friend who pays. */
  invitePercentOff: 20,
};

export type PlanKey = "week" | "month" | "pass";

/**
 * What can be bought: 1 month (back 19 Nov 2026, members asked for it) and the 3-month Job Hunt Pass.
 * "week" stays as a type so older payment rows still read.
 */
export const OFFERED: PlanKey[] = ["month", "pass"];

/** Rupees and days for one purchase. Founding prices for the first few paying people (PLANS.foundingSeats), kept as long as they stay. */
export function priceOf(plan: PlanKey, founding: boolean) {
  if (plan === "week") return { rupees: PLANS.week, days: PLANS.weekDays, label: "Week Pass" };
  if (plan === "pass") return { rupees: founding ? PLANS.foundingPass : PLANS.pass, days: PLANS.passMonths * 30, label: `${PLANS.passMonths}-month Job Hunt Pass` };
  return { rupees: founding ? PLANS.founding : PLANS.full, days: 30, label: "1 month" };
}

/**
 * The price to show struck through next to `priceOf`, so a lower price reads as a discount off the one real price:
 * founding prices against the full price. Null when there's no saving.
 */
export function wasOf(plan: PlanKey, founding: boolean) {
  if (plan === "week") return null;
  const now = priceOf(plan, founding).rupees;
  const was = founding ? priceOf(plan, false).rupees : null;
  return was && was > now ? { rupees: was, percentOff: Math.round((1 - now / was) * 100) } : null;
}

/**
 * The free plan: what everyone keeps once the trial ends without a payment. Daily jobs, the tracker and the
 * free fit guess cost no AI and stay open; these are the AI allowances on top. Everything else needs a pass.
 */
export const FREE = {
  // 19 Nov: 3 scores a day (5 cost too much) and 1 tailored CV in total, to try it, not 1 a week.
  scoresPerDay: 3,
  tailorsTotal: 1,
  addedJobsPerDay: 2,
};

/** Words in every "this needs a pass" message; the app spots them and shows a "Get the Job Hunt Pass" button. */
export const PAYWALL_MARK = "Job Hunt Pass";
