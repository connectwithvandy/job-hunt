import { describe, expect, it } from "vitest";
import { cleanCompany, junkCompany } from "./company";
import { showCompany } from "../../src/lib/tidy";

describe("cleanCompany", () => {
  it("unglues a careers-site id with the legal suffix", () => {
    expect(cleanCompany("Razorpaysoftwareprivatelimited")).toBe("Razorpay");
    expect(cleanCompany("Acmepvtltd")).toBe("Acme");
  });
  it("blanks a country code or a tagline", () => {
    expect(cleanCompany("US")).toBe("");
    // 5 Dec review: an office or a placeholder in the company slot.
    expect(cleanCompany("Hyderabad Office")).toBe("");
    expect(cleanCompany("Company not named")).toBe("");
    expect(cleanCompany("Office Depot")).toBe("Office Depot");
    expect(cleanCompany("Rewardsentives, Payouts, Perks, Loyalty & Engagement")).toBe("");
  });
  it("keeps real names", () => {
    for (const n of ["Databricks", "PHONEPE LIMITED", "Weekday (YC W21)", "Edumilestones.com", "Unlimited", "Salesforce, Inc."]) expect(cleanCompany(n)).toBe(n);
    expect(cleanCompany("GoKwik GoKwik")).toBe("GoKwik");
  });
});

describe("company names on public pages", () => {
  it("drops a page heading posing as a company", () => {
    expect(junkCompany("Best Omnichannel and Multichannel Retail Software Solutions")).toBe(true);
    expect(junkCompany("Top Rated Sales Software")).toBe(true);
    expect(junkCompany("US")).toBe(true);
    expect(junkCompany("Role")).toBe(true);
    for (const n of ["Best Buy", "Topmate", "BestDoc Health", "Databricks"]) expect(junkCompany(n)).toBe(false);
  });
  it("shows the name without a board's tagline", () => {
    expect(showCompany("Rewardsentives, Payouts, Perks, Loyalty & Engagement")).toBe("Rewardsentives");
    expect(showCompany("Salesforce, Inc.")).toBe("Salesforce, Inc.");
  });
});

import { junkCompany as junk30 } from "./company";
it("30 Nov review: button text in the company slot is junk", () => {
  expect(junk30("Apply for the Customer Success Manager job")).toBe(true);
  expect(junk30("Applied Materials")).toBe(false);
});

it("4 Dec review: a web-escaped company name reads normally", () => {
  expect(cleanCompany("Espire%20Education%20Pvt.%20Ltd")).toBe("Espire Education Pvt. Ltd");
});
