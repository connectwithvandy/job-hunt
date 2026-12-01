import { expect, test } from "vitest";
import { linkedInCompanyName, linkedInPeopleSearch } from "./lib/company";

test("company name is cleaned the way LinkedIn profiles write it", () => {
  expect(linkedInCompanyName("Salt in India")).toBe("Salt");
  expect(linkedInCompanyName("Acme India Pvt Ltd")).toBe("Acme");
  expect(linkedInCompanyName("Freshworks")).toBe("Freshworks");
  expect(linkedInCompanyName("Hays (for a client)")).toBe("Hays");
});

test("HR search filters by company and title, not free keywords (1 Dec owner test)", () => {
  const url = new URL(linkedInPeopleSearch("LinkedIn", "Talent Acquisition"));
  expect(url.searchParams.get("keywords")).toBe(null);
  expect(url.searchParams.get("company")).toBe("LinkedIn");
  expect(url.searchParams.get("title")).toBe("Talent Acquisition");
});

test("connection search keeps the 1st / 2nd filter", () => {
  const url = new URL(linkedInPeopleSearch("Salt in India", undefined, "F"));
  expect(url.searchParams.get("company")).toBe("Salt");
  expect(url.searchParams.get("network")).toBe('["F"]');
  expect(url.searchParams.get("title")).toBe(null);
});
