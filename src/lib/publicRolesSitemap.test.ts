import { describe, expect, it } from "vitest";
import { shownPerCompany } from "./publicRoles";

const role = (companySlug: string, company: string, title: string, href: string, location = "Bengaluru") => ({ href, city: "bengaluru", companySlug, company, title, location });

describe("shownPerCompany", () => {
  it("leaves out roles the company page hides, so the sitemap never lists a 404 page", () => {
    const counts = shownPerCompany([
      role("acme-retail", "Acme Fashion", "Store Sales Executive", "/a"),
      role("acme-retail", "Acme Fashion", "Showroom Sales Associate", "/b"),
      role("rippling", "Rippling", "Account Executive", "/c"),
      role("rippling", "Rippling", "Sales Development Representative", "/d"),
    ]);
    expect(counts.get("acme-retail")).toBeUndefined();
    expect(counts.get("rippling")).toBe(2);
  });

  it("counts one role posted twice once", () => {
    const counts = shownPerCompany([role("rippling", "Rippling", "Account Executive", "/c"), role("rippling", "Rippling", "Account Executive", "/e", "Mumbai")]);
    expect(counts.get("rippling")).toBe(1);
  });

  it("counts every row when the title is missing (older backend)", () => {
    expect(shownPerCompany([{ href: "/x", city: "remote", companySlug: "a", company: "A Co" }, { href: "/y", city: "remote", companySlug: "a", company: "A Co" }]).get("a")).toBe(2);
  });
});
