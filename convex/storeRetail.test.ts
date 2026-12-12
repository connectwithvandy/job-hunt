import { expect, test } from "vitest";
import { mergeRepeats, sameRoleKey, storeRetailJob } from "./lib/company";

test("shop-floor retail jobs are out; B2B sales jobs stay (owner, 27 Nov: no BIBA)", () => {
  expect(storeRetailJob({ company: "BIBA", title: "Sales Executive 1344", location: "VEGA CITY MALL-LS-BLR, Bangalore" })).toBe(true);
  expect(storeRetailJob({ company: "Some Brand", title: "Sales Executive", location: "Forum Mall, Bengaluru" })).toBe(true);
  expect(storeRetailJob({ company: "Acme", title: "Retail Sales Associate", location: "Bengaluru" })).toBe(true);
  expect(storeRetailJob({ company: "Coderabbit", title: "Account Executive - Enterprise - India (Bengaluru)", location: "Bengaluru" })).toBe(false);
  expect(storeRetailJob({ company: "Salesforce", title: "Business Development Representative", location: "Bengaluru, India" })).toBe(false);
  expect(storeRetailJob({ company: "Shopify", title: "Account Executive, Retail", location: "Remote" })).toBe(false);
});

test("a store code at the end of a title is one role", () => {
  expect(sameRoleKey("BIBA", "Sales Executive Fmb 02")).toBe(sameRoleKey("BIBA", "Sales Executive 1344"));
});

test("a copy number glued to the last word is one role (PhonePe, 12 Dec)", () => {
  const t = "Area Sales Manager, Offline sales and account management Bangalore";
  expect(sameRoleKey("PHONEPE LIMITED", `${t}2`)).toBe(sameRoleKey("PHONEPE LIMITED", t));
  expect(sameRoleKey("PHONEPE LIMITED", `${t}3`)).toBe(sameRoleKey("PHONEPE LIMITED", t));
  expect(sameRoleKey("Acme", "Account Executive")).not.toBe(sameRoleKey("Acme", "Account Manager"));
});

test("search keeps one of three numbered copies (PhonePe Bangalore, Bangalore2, Bangalore3)", () => {
  const t = "Area Sales Manager, Offline sales and account management Bangalore";
  const rows = ["", "2", "3"].map((n, i) => ({ company: "PHONEPE LIMITED", title: t + n, time: i }));
  expect(mergeRepeats(rows, (r) => r)).toHaveLength(1);
});
