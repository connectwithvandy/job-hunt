import { expect, test } from "vitest";
import { referralDraft } from "./lib/referralDraft";

const job = { title: "Account Executive", employer: "Salt", url: "https://example.com/job", headline: "Enterprise AE | SaaS | 6 years", name: "Priya Sharma" };

test("1st-connection draft asks for a referral, names the job and links it", () => {
  const t = referralDraft({ kind: "direct", ...job });
  expect(t).toMatch(/^Hi \[name\],/);
  expect(t).toContain("I saw the Account Executive role at Salt");
  expect(t).toContain("Would you be open to referring me?");
  expect(t).toContain("A bit about me: Enterprise AE, SaaS, 6 years.");
  expect(t).toContain("https://example.com/job");
  expect(t.trim().endsWith("Priya")).toBe(true);
});

test("2nd-connection draft asks the shared contact for an introduction", () => {
  const t = referralDraft({ kind: "intro", ...job });
  expect(t).toContain("short introduction");
  expect(t).not.toContain("referring me");
});

test("missing headline, link and name leave no empty lines", () => {
  const t = referralDraft({ kind: "direct", title: "SDR", employer: "Acme" });
  expect(t).not.toContain("A bit about me");
  expect(t).not.toMatch(/\n{3,}/);
});
