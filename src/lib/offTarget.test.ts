import { expect, it } from "vitest";
import { offTarget } from "./jobFilters";

it("29 Nov: gym and salon sales fold into looser matches", () => {
  expect(offTarget("Business Development Manager", "Kris Gethin Gyms")).toBe(true);
  expect(offTarget("Sales Manager", "Cult Fitness")).toBe(true);
  expect(offTarget("Membership Sales Advisor", "Acme")).toBe(true);
});

it("keeps real B2B sales jobs", () => {
  expect(offTarget("Enterprise Account Executive", "Zscaler")).toBe(false);
  expect(offTarget("Business Development Manager", "Dentsu")).toBe(false);
  expect(offTarget("Sales Development Representative", "Spark Labs")).toBe(false);
});
