import { describe, expect, it } from "vitest";
import { bulkDeadline } from "./defaults";
import { callCost } from "./aiPrice";

const at = (h: number, m: number) => Date.UTC(2026, 11, 17, h, m);

describe("bulkDeadline", () => {
  it("gives 30 minutes when that ends before 9:15 IST", () => expect(bulkDeadline(at(2, 30))).toBe(at(3, 0)));
  it("stops at 9:15 IST (03:45 UTC)", () => expect(bulkDeadline(at(3, 30))).toBe(at(3, 45)));
  it("gives 30 minutes when sent after 9:15 IST", () => expect(bulkDeadline(at(5, 0))).toBe(at(5, 30)));
});

describe("callCost", () => {
  const row = { model: "claude-sonnet-5-5", input: 1e6, cached: 0, stored: 0, output: 1e6, searches: 0 };
  it("prices bulk at half", () => expect(callCost({ ...row, model: "claude-sonnet-5-5:bulk" })).toBeCloseTo(callCost(row) / 2));
});
