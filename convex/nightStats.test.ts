import { describe, expect, it } from "vitest";
import { type NightFacts, nightLines } from "./lib/nightStats";

const f: NightFacts = {
  signedUp: 3,
  letInToday: 2,
  letIn: 120,
  setUp: 90,
  activeToday: 14,
  activeWeek: 40,
  totals: { jobs: 5000, scored: 900, tailored: 80, applied: 30 },
  before: { jobs: 4900, scored: 880, tailored: 78, applied: 31 },
  practice: 4,
  paidToday: { count: 1, paise: 69_900 },
  paidAll: { count: 9, paise: 700_000 },
  payingNow: 8,
  partnerNow: 5,
};

describe("night numbers", () => {
  it("shows today's change and money in rupees", () => {
    const t = nightLines(f);
    expect(t).toContain("3 signed up, 2 let in");
    expect(t).toContain("20 jobs scored, 2 CVs tailored, 0 applied, 100 jobs added");
    expect(t).toContain("Payments today: 1 (₹699)");
    expect(t).toContain("9 payments, ₹7,000");
  });

  it("says so on the first night", () => {
    expect(nightLines({ ...f, before: null })).toContain("first night");
  });
});
