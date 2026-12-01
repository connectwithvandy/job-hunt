import { describe, expect, it } from "vitest";
import { aiCostLines, callCost, costByFeature } from "./lib/aiPrice";

const row = { feature: "scoreJob", model: "claude-sonnet-5-5", input: 1_000_000, cached: 0, stored: 0, output: 0, searches: 0 };

describe("AI cost estimate", () => {
  it("prices tokens per million and searches per call", () => {
    expect(callCost(row)).toBeCloseTo(2);
    expect(callCost({ ...row, input: 0, output: 1_000_000 })).toBeCloseTo(10);
    expect(callCost({ ...row, input: 0, searches: 3 })).toBeCloseTo(0.03);
    expect(callCost({ ...row, model: "claude-haiku-5-5" })).toBeCloseTo(0.1);
  });

  it("prices an unknown model like the dearest one", () => {
    expect(callCost({ ...row, model: "claude-new" })).toBeCloseTo(4);
  });

  it("groups by feature, dearest first", () => {
    const list = costByFeature([row, row, { ...row, feature: "chat", input: 5_000_000 }]);
    expect(list.map((f) => [f.feature, f.calls])).toEqual([["chat", 1], ["scoreJob", 2]]);
  });

  it("writes the email lines", () => {
    expect(aiCostLines([], 88)).toContain("no AI calls");
    const text = aiCostLines([row], 88);
    expect(text).toContain("$2.00 (₹176) for 1 calls");
    expect(text).toContain("- scoreJob: $2.00 (₹176), 1 calls");
  });
});
