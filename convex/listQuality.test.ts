import { expect, test } from "vitest";
import { regionsOf } from "../src/lib/regions";
import { payText } from "../src/lib/money";
import { cleanCompany, mergeRepeats, sameRoleKey } from "./lib/company";
import { openDoors } from "./lib/posting";
import { quickFit } from "./lib/quickFit";
import { backOffice, offTarget, shopFloor } from "./lib/salesRoles";

const nearBlr = (location: string, title = "Account Executive", workSetting?: string) => regionsOf({ location, title, workSetting }).includes("blr");

test("Bengaluru or remote leaves out field jobs in other Indian cities and remote jobs in one other country", () => {
  expect(nearBlr("INDIA > WEST BENGAL > KOLKATA : Remote")).toBe(false);
  expect(nearBlr("Remote - Tamil Nadu, India")).toBe(false);
  expect(nearBlr("Hyderabad, TS, India", "Account Executive", "remote")).toBe(false);
  expect(nearBlr("Remote", "Strategic Account Executive, France")).toBe(false);
  expect(nearBlr("Remote", "Territory Account Executive, Saskatchewan / Manitoba")).toBe(false);
  expect(nearBlr("Remote", "Account Executive, Federal")).toBe(false);
  expect(nearBlr("Remote", "Enterprise Account Executive - SLED")).toBe(false);
});

test("Bengaluru or remote keeps Bengaluru, India-wide remote, and remote teams selling into other markets", () => {
  expect(nearBlr("Bengaluru, Karnataka")).toBe(true);
  expect(nearBlr("Remote (India)")).toBe(true);
  expect(nearBlr("Remote (Worldwide)")).toBe(true);
  expect(nearBlr("Remote", "Account Executive, SMB - EMEA/AMER")).toBe(true);
  expect(nearBlr("India - Remote", "Sales Development Manager - US")).toBe(true);
});

test("accounts and finance jobs are not sales jobs; key account jobs are", () => {
  for (const t of ["Executive-Accounts", "Accounts Executive", "Executive - Accounts Receivables", "Finance Executive – Accounts Payable & Taxation", "Lead - Revenue Accounting", "FP&A Manager – Revenue Operations", "Ecommerce Finance Account Executive (GST)"])
    expect(backOffice(t), t).toBe(true);
  for (const t of ["Account Executive", "Key Account Manager", "Key Accounts Manager- System Integrator", "Strategic Accounts Manager", "Lead - Sales Commission"]) expect(backOffice(t), t).toBe(false);
  expect(quickFit({ title: "Executive - Accounts", location: "Bengaluru" }, new Set(), ["Account Executive"], "Bengaluru, India")).toBeLessThan(10);
});

test("company names: escaped symbols fixed, hidden employers blank", () => {
  expect(cleanCompany("Eastman Auto u0026 Power")).toBe("Eastman Auto & Power");
  expect(cleanCompany("AT&amp;T")).toBe("AT&T");
  for (const n of ["Important Company of the Sector", "Leading", "Nameless", "Talent Acquisition Team", "Confidential", "T028"]) expect(cleanCompany(n), n).toBe("");
  expect(cleanCompany("Rippling")).toBe("Rippling");
});

test("the same role on two boards gets one key", () => {
  expect(sameRoleKey("HPE", "CloudOps Account Executive")).toBe(sameRoleKey("Hewlett Packard Enterprise", "CloudOps Account Executive"));
  expect(sameRoleKey("Lyric (lyric.tech)", "Applied AI / GTM Engineer")).toBe(sameRoleKey("Lyric", "Applied AI / GTM Engineer"));
  expect(sameRoleKey("Procucev Enterprise Solutions Pvt. Ltd.", "Senior Inside Sales Manager")).toBe(sameRoleKey("Procucev Enterprise Solutions", "Senior Inside Sales Manager (Bengaluru)"));
  expect(sameRoleKey("Smartsheet", "Manager, Revenue Operations Analytics / Revops (Hybrid- Bangalore) (Bangalore East)")).toBe(
    sameRoleKey("Smartsheet", "Manager, Revenue Operations Analytics / Revops (Hybrid- Bangalore)"),
  );
  expect(sameRoleKey("Jamf", "Enterprise Account Executive | New Logo | Mumbai")).toBe(sameRoleKey("Jamf", "Enterprise Account Executive | New Logo | Chennai/Hyderabad"));
  expect(sameRoleKey("Jamf", "Enterprise Account Executive | New Logo | Bangalore")).not.toBe(sameRoleKey("Jamf", "Enterprise Account Executive | Existing Logo | Bangalore"));
  expect(sameRoleKey("Rippling", "Sales Manager, Sales Development (UK)")).not.toBe(sameRoleKey("Rippling", "Sales Manager, Sales Development (AUS)"));
});

test("pay that can't be a year's pay is hidden", () => {
  expect(payText("USD 45 – 90/year", {})).toBeNull();
  expect(payText("45000-55000 per year", {})).toBeNull();
  expect(payText("₹60K/mo", {})).toBe("₹7.2 L/yr");
  expect(payText("900000 per year", {})).toBe("₹9 L/yr");
  expect(payText("116,000 – 145,000/year", {})).toBe("116,000 – 145,000/year");
});

test("long rupee pay reads in lakhs", () => {
  expect(payText("400000 per month", {})).toBeNull();
  // A board's own guess is not listed pay: we show nothing (owner, 19 Nov).
  expect(payText("₹1,400,000 – ₹2,400,000/year (est.)", {})).toBeNull();
  expect(payText("₹1,400,000 – ₹2,400,000/year", {})).toBe("₹14–24 L/yr");
  expect(payText("INR 650000 per year", {})).toBe("₹6.5 L/yr");
  expect(payText("₹25 LPA", {})).toBe("₹25 L/yr");
});

test("open doors count people only at companies with a role that fits", () => {
  const { open, people } = openDoors([
    { peopleCount: 3, fitting: 2 },
    { peopleCount: 9, fitting: 0 },
    { peopleCount: 1, fitting: 1 },
  ]);
  expect(open.length).toBe(2);
  expect(people).toBe(4);
  expect(openDoors([]).people).toBe(0);
});

test("shop and hotel sales jobs are left out, and B2B roles aren't", () => {
  for (const [t, l] of [["Jewellry Sales Executive", "Bengaluru"], ["Food & Beverage Sales Executive", "Bangalore"], ["Sales Executive Fmb 02", "BIBA FORUM MALL, BANGALORE"], ["Showroom Sales Executive", "Pune"]])
    expect(shopFloor(t, l), t).toBe(true);
  for (const [t, l] of [["Account Executive", "Bengaluru"], ["Inside Sales Executive", "Bangalore"], ["Enterprise Account Executive - Retail", "India"], ["Store Experience Product Manager", "Remote"]])
    expect(shopFloor(t, l), t).toBe(false);
});

test("recruiting agencies and reposting boards are left out; real companies aren't", async () => {
  const { AGGREGATORS } = await import("./lib/company");
  for (const c of ["HuntingCube", "2coms", "Hiring Specialist | BFSI • FinTech • AI • Technology Recruitment", "SKS Enterpprises - Human Resource Planning and Management", "SHRS - SARIKA HR SOLUTIONS", "ABC Staffing", "XYZ Placements", "Jobgether", "Weekday AI"])
    expect(AGGREGATORS.test(c), c).toBe(true);
  for (const c of ["Tata Consultancy Services", "Stripe", "HubSpot", "Freshworks", "Saint Fox Consultancy", "Paytm Payments Services", "Talentica", "Recruit Holdings Co"])
    expect(AGGREGATORS.test(c), c).toBe(false);
});

test("careers-site ids read as company names; one-word real names stay (2 Dec)", () => {
  expect(cleanCompany("CheckPointSoftwareTechnologies2")).toBe("Check Point");
  expect(cleanCompany("HubSpot")).toBe("HubSpot");
  expect(cleanCompany("Freshworks")).toBe("Freshworks");
  expect(cleanCompany("2coms")).toBe("2coms");
  expect(cleanCompany("Salesforce1")).toBe("Salesforce1");
});

test("a role posted many times with new endings keeps one row; two real roles both stay (2 Dec)", () => {
  const row = (title: string, time: number, company = "Frost & Sullivan") => ({ company, title, time });
  const frost = ["Industrial", "Healthcare", "Mobility", "Energy", "ICT", "Chemicals"].map((s, i) => row(`Business Development Executive – ${s}`, i));
  const ae = [row("Account Executive - Enterprise", 1, "Stripe"), row("Account Executive - Mid-Market", 2, "Stripe")];
  const out = mergeRepeats([...frost, ...ae], (r) => r);
  expect(out.filter((r) => r.company === "Frost & Sullivan").map((r) => r.title)).toEqual(["Business Development Executive – Chemicals"]);
  expect(out.filter((r) => r.company === "Stripe")).toHaveLength(2);
});

test("not-B2B-sales rows from the 2 Dec review are off target; real ones aren't", () => {
  for (const [t, c] of [
    ["Business Development Executive", "Mellow Designs"],
    ["Sales Executive", "Overqualified Housewives"],
    ["Business Development Manager", "Pepper Communications Group"],
    ["Business Development Executive", "Vrinda International"],
    ["Key Account Executive - Marketplace", "Ergode"],
    ["Inside Sales Executive - Only Female Candidates Required", "Acme"],
    ["Freelance Business Development Associate", "Acme"],
  ])
    expect(offTarget(t, c), `${t} @ ${c}`).toBe(true);
  for (const [t, c] of [["Business Development Executive", "Frost & Sullivan"], ["Account Executive", "Check Point"], ["SDR", "Pepperstone"]]) expect(offTarget(t, c), `${t} @ ${c}`).toBe(false);
});

test("7 Dec review: hotel chains and product analysts are off target; a numbered heading isn't a company name", async () => {
  const { cleanCompany } = await import("./lib/company");
  for (const [t, c] of [["Director of Sales", "IHG"], ["Director of National Sales – India & South Asia", "AccorCorpo"], ["Multi Property Director of Sales & Marketing", "Marriott"], ["LEAD PRODUCT ANALYST - Business Development", "Happiest Minds"]])
    expect(offTarget(t, c), `${t} @ ${c}`).toBe(true);
  for (const [t, c] of [["Account Executive", "HighRadius"], ["SDR", "Ihgaming Labs"]]) expect(offTarget(t, c), `${t} @ ${c}`).toBe(false);
  expect(cleanCompany("1. About iDream Education")).toBe("iDream Education");
  expect(cleanCompany("About Us Labs")).toBe("About Us Labs");
});

test("automatic scoring skips jobs older than 45 days", async () => {
  const { tooOldToScore } = await import("./jobs");
  const now = Date.parse("2026-12-02T00:00:00Z");
  const day = 86_400_000;
  expect(tooOldToScore({ postedAt: "2026-10-01", _creationTime: now }, now)).toBe(true);
  expect(tooOldToScore({ postedAt: "2026-11-20", _creationTime: now - 60 * day }, now)).toBe(false);
  // No date: counts from when it was saved.
  expect(tooOldToScore({ _creationTime: now - 50 * day }, now)).toBe(true);
  expect(tooOldToScore({ postedAt: "soon", _creationTime: now - 3 * day }, now)).toBe(false);
});
