import { expect, test } from "vitest";
import { baseTitle, buildIndex, cleanCompany, indexPost, mergeCompanies } from "./lib/hiringIndex";

const NOW = Date.UTC(2026, 10, 16);
const role = (company: string, title: string, family: string, cities: string[], daysOld: number, salary?: string) => ({
  externalId: `${company}:${title}:${cities.join()}`, company, title, location: cities.join(", "), url: `https://x/${company}`, at: NOW - daysOld * 86_400_000, family, cities, key: `${company}|${title}`, salary,
});

test("counts roles by type and city, companies by different roles, and keeps reposts and pay", () => {
  const roles = [
    role("Acme", "SDR", "SDR / BDR", ["Bengaluru"], 1),
    role("Acme", "SDR", "SDR / BDR", ["Mumbai"], 1),
    role("Acme", "Account Executive", "Account Executive", ["Bengaluru"], 10, "₹20L"),
    role("Beta", "Account Executive", "Account Executive", ["Remote"], 2),
  ];
  const x = buildIndex(roles, new Map([["Acme|Account Executive", 2]]), ["SDR / BDR", "Account Executive", "Sales Leadership"], ["Bengaluru", "Mumbai", "Remote"], NOW);
  expect(x.totals).toEqual({ open: 4, newWeek: 3, companies: 2, withSalary: 1 });
  expect(x.families.map((f) => f.name)).toEqual(["SDR / BDR", "Account Executive"]);
  expect(x.cities.find((c) => c.city === "Bengaluru")).toEqual({ city: "Bengaluru", open: 2, newWeek: 1 });
  // The same SDR role in two cities is one role.
  expect(x.topCompanies[0]).toEqual({ company: "Acme", open: 2 });
  expect(x.bengaluru[0].companies).toEqual([{ company: "Acme", open: 1 }]);
  expect(x.reposted).toEqual([{ company: "Acme", title: "Account Executive", reposts: 2 }]);
  expect(x.salaries[0].salary).toBe("₹20L");
});

test("one role in many cities is one role; company names are cleaned and merged", () => {
  expect(baseTitle("Field Sales Executive - Patna")).toBe(baseTitle("Field Sales Executive (Pune)"));
  expect(baseTitle("Account Executive, Mid-Market")).toBe("account executive");
  expect(cleanCompany("N Human Resources &amp; Management Systems")).toBe("N Human Resources & Management Systems");
  expect(cleanCompany("PHONEPE LIMITED")).toBe("Phonepe");
  expect(cleanCompany("Acme Pvt. Ltd.")).toBe("Acme");
  expect(cleanCompany("Gamlaa Gamlaa")).toBe("Gamlaa");
  const m = mergeCompanies(["Paytm", "Paytm Payments Services", "Meta", "Metabase", "Google"]);
  expect(m("Paytm Payments Services")).toBe("Paytm");
  expect(m("Metabase")).toBe("Metabase");
});

test("two boards of one company merge only when they list the same roles", () => {
  const postings = [
    { company: "Dentsu", title: "Sales Manager", location: "Mumbai" },
    { company: "Dentsuaegis", title: "Sales Manager", location: "Mumbai" },
    { company: "Meta", title: "Account Executive", location: "Gurugram" },
    { company: "Metabase", title: "SDR", location: "Remote" },
  ];
  const m = mergeCompanies(["Dentsu", "Dentsuaegis", "Meta", "Metabase"], postings);
  expect(m("Dentsuaegis")).toBe("Dentsu");
  expect(m("Metabase")).toBe("Metabase");
  expect(cleanCompany("3m")).toBe("3M");
});

test("two names with exactly the same roles are one company, under the longer name", () => {
  const roles = ["AE", "SDR", "Sales Manager"];
  const postings = roles.flatMap((title) => ["JCI", "Johnson Controls"].map((company) => ({ company, title, location: "Pune" })));
  const m = mergeCompanies(["JCI", "Johnson Controls"], postings);
  expect(m("JCI")).toBe("Johnson Controls");
  expect(m("Johnson Controls")).toBe("Johnson Controls");
});

test("the Monday post leads with one fact, uses only the index's numbers, skips non-company names and never names the product", () => {
  const x = {
    totals: { open: 2852, newWeek: 646, companies: 946, withSalary: 51 },
    families: [{ name: "SDR / BDR", open: 442, newWeek: 110 }, { name: "Sales Leadership", open: 767, newWeek: 161 }],
    cities: [{ city: "Mumbai", open: 647, newWeek: 194 }, { city: "Bengaluru", open: 947, newWeek: 275 }],
    topCompanies: [{ company: "Paytm", open: 64 }, { company: "US", open: 17 }, { company: "Swiggy", open: 15 }],
    bengaluru: [{ family: "SDR / BDR", companies: [{ company: "Canonical", open: 3 }] }, { family: "Account Executive", companies: [] }],
    reposted: [], newest: [], salaries: [],
  };
  const post = indexPost(x, "https://jobpipe.in/sales-jobs/india-sales-hiring-index");
  expect(post.startsWith("Only 51 of 2,852 sales jobs in India show the pay.\n\nThat's 1 in 56.")).toBe(true);
  expect(post).toContain("🔹 Bengaluru has the most roles: 947\n🔹 SDR/BDR: 110 new in 7 days\n🔹 SDRs and BDRs wanted in Bengaluru at Canonical");
  expect(post).not.toContain("AEs wanted");
  expect(post).not.toContain("last week");
  expect(post).toContain("Full breakdown by role, city and company: https://jobpipe.in/sales-jobs/india-sales-hiring-index");
  expect(post).not.toMatch(/jobpipe(?!\.in)/i);
  expect(post).not.toContain("\n\n\n");
  // Pay shown often enough: lead with the week's new roles instead.
  expect(indexPost({ ...x, totals: { ...x.totals, withSalary: 500 } }, "L").startsWith("646 new sales jobs went up in India in the last 7 days.")).toBe(true);
});
