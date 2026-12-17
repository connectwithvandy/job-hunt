import { describe, expect, it } from "vitest";
import { alwaysKeep, chunks, keepSales, titleKey, unseenTitles } from "./lib/titleCheck";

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

describe("alwaysKeep", () => {
  const kept = [
    "Business Operations Analyst",
    "Sr Manager Strategy & Business Operations",
    "Strategy and Operations Lead",
    "Chief of Staff",
    "Founder's Office Associate",
    "Founders Office - Growth",
    "Assistant Manager Billing & Revenue Ops",
    "RevOps Manager",
    "Lead Sales Commission",
    "BizOps Associate",
    "Corporate Sales Manager",
    "Senior Data Partnerships Manager I",
  ];
  it("keeps the business-ops group, raw or cleaned up", () => {
    for (const t of kept) {
      expect(alwaysKeep(t), t).toBe(true);
      expect(alwaysKeep(titleKey(t)), titleKey(t)).toBe(true);
    }
  });
  it("does not keep plain non-sales titles", () => {
    for (const t of ["Software Engineer", "Cafe Manager", "Telecaller", "Manager - Finance & Accounts", "Partner Marketing Manager", "Operations Executive", "Senior Manager - HR Business Partner"]) {
      expect(alwaysKeep(t), t).toBe(false);
    }
  });
  it("keepSales keeps them even with a not-sales verdict", () => {
    const jobs = [{ title: "Chief of Staff" }, { title: "Telecaller" }];
    expect(keepSales(jobs, new Set(["chief of staff", "telecaller"])).map((j) => j.title)).toEqual(["Chief of Staff"]);
  });
});
