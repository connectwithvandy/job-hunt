import { describe, expect, it } from "vitest";
import { chunks, keepSales, titleKey, unseenTitles } from "./lib/titleCheck";

describe("titleKey", () => {
  it("evens out case, spacing and punctuation", () => {
    expect(titleKey("  Sr. Account Executive – APAC ")).toBe("sr account executive apac");
    expect(titleKey("SR ACCOUNT EXECUTIVE, APAC")).toBe("sr account executive apac");
  });
});

describe("unseenTitles", () => {
  it("keeps one of each new title and skips known ones", () => {
    const jobs = [
      { title: "Store Sales Associate", company: "A" },
      { title: "store sales associate", company: "B" },
      { title: "Account Executive", company: "C" },
    ];
    expect(unseenTitles(jobs, new Set(["account executive"]))).toEqual([{ key: "store sales associate", title: "Store Sales Associate", company: "A" }]);
  });
});

describe("chunks", () => {
  it("splits into groups", () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe("keepSales", () => {
  it("drops only titles marked not sales; unchecked ones stay", () => {
    const jobs = [{ title: "Mortgage Loan Officer" }, { title: "SDR" }, { title: "Never Checked" }];
    expect(keepSales(jobs, new Set(["mortgage loan officer"])).map((j) => j.title)).toEqual(["SDR", "Never Checked"]);
  });
});
