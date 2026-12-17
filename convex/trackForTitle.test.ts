import { expect, test } from "vitest";
import { SALES_ROLES, trackForTitle } from "./lib/salesRoles";

const tracks = SALES_ROLES;

test("each job lands in the group its title fits best", () => {
  expect(trackForTitle(tracks, "Sales Development Manager")).toBe("sdr-leadership");
  expect(trackForTitle(tracks, "Inside Sales Manager")).toBe("sdr-leadership");
  expect(trackForTitle(tracks, "SDR")).toBe("sdr");
  expect(trackForTitle(tracks, "Head of Sales")).toBe("sales-leadership");
  expect(trackForTitle(tracks, "Regional Sales Manager")).toBe("sales-leadership");
  expect(trackForTitle(tracks, "Key Account Manager")).toBe("account-management");
  expect(trackForTitle(tracks, "Senior Account Manager")).toBe("account-management");
  expect(trackForTitle(tracks, "Enterprise Account Executive")).toBe("account-executive");
});

test("AE team leads fit Sales Leadership, even for someone who only searches leadership roles", () => {
  const lead = tracks.filter((t) => ["sdr-leadership", "sales-leadership"].includes(t.key));
  expect(trackForTitle(lead, "Account Executive Team Lead")).toBe("sales-leadership");
  expect(trackForTitle(lead, "AE Manager")).toBe("sales-leadership");
});

test("Salesforce engineers aren't sales jobs", () => {
  expect(trackForTitle(tracks, "Sr Engineer Salesforce")).toBeUndefined();
  expect(trackForTitle(tracks, "Salesforce Administrator Manager")).toBeUndefined();
  expect(trackForTitle(tracks, "Sales Managers - North")).toBe("sales-leadership");
});

test("delivery roles that mention post-sales aren't sales jobs", () => {
  expect(trackForTitle(tracks, "Delivery Manager - Controls Post-sales - Hardware Design")).toBeUndefined();
});

test("any Account Executive search finds every title holding account executive", async () => {
  const { titleMatches } = await import("./lib/salesRoles");
  const stripe = "Account Executive, Commercial & SMB (India)";
  for (const s of ["Account Executive", "Enterprise Account Executive", "Senior AE", "Mid-Market Account Executive"]) expect(titleMatches(s, stripe)).toBe(true);
  expect(titleMatches("Enterprise Account Executive", "Technical Account Executive")).toBe(true);
  expect(titleMatches("Enterprise Account Executive", "Account Executive Team Lead")).toBe(true);
  // "AE" in a title counts as account executive.
  expect(titleMatches("Enterprise Account Executive", "AE, Commercial (India)")).toBe(true);
  expect(titleMatches("Senior AE", "Founding AE")).toBe(true);
  expect(titleMatches("Account Executive", "Sr. AE")).toBe(true);
  // Bookkeeping jobs still stay out.
  expect(titleMatches("Account Executive", "Accounts Executive")).toBe(false);
  expect(titleMatches("Account Executive", "Accounting Executive")).toBe(false);
  // Other searches unchanged.
  expect(titleMatches("Account Manager", stripe)).toBe(false);
});

test("pre-sales searches leave out factory, chip-plant and in-house IT engineers", async () => {
  const { titleMatches } = await import("./lib/salesRoles");
  expect(titleMatches("Solutions Engineer", "Engineer - Manufacturing Solutions")).toBe(false);
  expect(titleMatches("Solutions Engineer", "Senior Systems and Solutions Engineer")).toBe(false);
  expect(titleMatches("Solutions Engineer", "AI Productivity Solutions Engineer")).toBe(false);
  expect(titleMatches("Solutions Engineer", "Solutions Engineer - Clinical Systems")).toBe(false);
  expect(titleMatches("Solutions Engineer", "Senior Salesforce Solutions Engineer (Contract)")).toBe(false);
  // Real pre-sales roles stay.
  expect(titleMatches("Solutions Engineer", "Senior Solutions Engineer, South India")).toBe(true);
  expect(titleMatches("Solutions Engineer", "Partner Solutions Engineer")).toBe(true);
  expect(titleMatches("Solutions Consultant", "Solutions Consultant")).toBe(true);
  expect(titleMatches("Sales Engineer", "Sales Engineer - Industrial Systems")).toBe(true);
  // RevOps titles that name systems are untouched: no engineer or consultant in them.
  expect(titleMatches("Revenue Operations", "Founder's Office - Revenue Operations Systems")).toBe(true);
});

test("a search of only leader words keeps sales-side leads, not every lead (29 Nov: \"Team lead\")", async () => {
  const { titleMatches } = await import("./lib/salesRoles");
  for (const j of ["Sales Team Lead", "Inside Sales Team Lead", "SDR Team Lead", "Customer Success Team Lead", "Head of Partnerships", "GTM Lead", "Senior Relationship Manager", "Commercial Director", "Team Lead - Business Development"])
    expect(titleMatches("Team lead", j)).toBe(true);
  for (const j of ["React Team Lead", "UX Lead", "Clinical Trial Manager", "Logistics Manager", "Development Team Lead", "Data Manager - Databricks", "Accounts Payable Team Lead"])
    expect(titleMatches("Team lead", j)).toBe(false);
  // A leader search with a field still works as before.
  expect(titleMatches("SDR Manager", "Head of Sales Development")).toBe(true);
});

test("GTM Engineering finds GTM engineer roles but not other engineers", async () => {
  const { titleMatches } = await import("./lib/salesRoles");
  const searches = ["GTM Engineer", "GTM Engineering", "Revenue Engineer"];
  const finds = (j: string) => searches.some((s) => titleMatches(s, j));
  for (const j of ["GTM Engineer", "Senior GTM Engineer", "Founding GTM Engineer", "Go-To-Market Engineer", "GTM Engineering Lead", "Revenue Engineer"]) expect(finds(j)).toBe(true);
  for (const j of ["Software Engineer", "Backend Engineer", "Data Engineer", "Sales Engineer"]) expect(finds(j)).toBe(false);
});

test("29 Nov: an Operations role needs its two words together, not anywhere in the title", async () => {
  const { titleMatches } = await import("./lib/salesRoles");
  for (const [s, t] of [
    ["Business Operations", "HR Business Partner (m/w/d) Operations"],
    ["Business Operations", "Journeyman Business and Financial Operations Specialist"],
    ["Business Operations", "IT Business Operations Manager 2"],
    ["Business Operations", "Project Manager, Business Process Innovation [Operations / Shipping]"],
    ["Revenue Operations", "Revenue & People Operations Supervisor"],
    ["Sales Operations", "Global Banking & Markets Operations - Credit Sales & Trading"],
    ["Sales Operations", "Sales & Operations Execution Manager"],
  ]) expect(titleMatches(s, t), t).toBe(false);
  for (const [s, t] of [
    ["Business Operations", "Business Operations Lead"],
    ["Business Operations", "Senior Business Operations Analyst"],
    ["Revenue Operations", "Revenue Operations Manager"],
    ["Revenue Operations", "RevOps Specialist"],
    ["Sales Operations", "Sales Operations Analyst"],
    ["Sales Operations", "Sales Ops Manager"],
  ]) expect(titleMatches(s, t), t).toBe(true);
});

test("B2B marketing and more partner titles are covered (17 Dec 2026)", async () => {
  const { alwaysKeep } = await import("./lib/titleCheck");
  const { salesTitle } = await import("./lib/salesRoles");
  expect(trackForTitle(tracks, "Senior Product Marketing Manager")).toBe("marketing");
  expect(trackForTitle(tracks, "Demand Generation Manager")).toBe("marketing");
  expect(trackForTitle(tracks, "Strategic Partnerships Manager")).toBe("partnerships");
  expect(alwaysKeep("Product Marketing Manager - APAC")).toBe(true);
  expect(alwaysKeep("Demand Gen Lead")).toBe(true);
  expect(alwaysKeep("Marketing Executive")).toBe(false);
  expect(salesTitle("Growth Marketing Manager")).toBe(true);
});
