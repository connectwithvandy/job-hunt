import { describe, expect, it } from "vitest";
import { offTarget } from "./jobFilters";
import { backOffice, titleMatches } from "../../convex/lib/salesRoles";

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

it("29 Nov review: shop distributor, recruiting, walk-in and personal-insurance jobs fold too", () => {
  expect(offTarget("Business Development Executive - GT (Bangalore)", "NIVEA India Pvt. Ltd.")).toBe(true);
  expect(offTarget("Senior Manager, Sales Recruiting", "Rippling")).toBe(true);
  expect(offTarget("Business Development Executive - Field sales (Fresher )Walking Drive", "Apna")).toBe(true);
  expect(offTarget("SDR (Sales Development Representative), Personal Insurance (Remote)", "Plum")).toBe(true);
  // Selling staffing to companies is still B2B sales.
  expect(offTarget("Business Development Executive-IT Staffing/Staff Augmentation", "CloudThat")).toBe(false);
  expect(offTarget("Sr Manager, Sales Development", "Rippling")).toBe(false);
});

describe("backOffice keeps sales jobs that say Accounts (29 Nov look-back)", () => {
  it("keeps enterprise and global accounts sales", () => {
    expect(backOffice("Accounts Executive - Enterprise (India Market)")).toBe(false);
    expect(backOffice("LNG & Global Accounts Executive - Diagnostics Solutions")).toBe(false);
    expect(backOffice("Accounts Manager-Sales (B2B) | Mumbai")).toBe(false);
  });
  it("still drops bookkeeping jobs", () => {
    expect(backOffice("Executive - Accounts Receivables")).toBe(true);
    expect(backOffice("Hiring Immediately Accounts Executive (Accounts payable)")).toBe(true);
    expect(backOffice("Sales Accountant")).toBe(true);
    expect(backOffice("Accounts Executive")).toBe(true);
    expect(backOffice("Head -Accounts and Finance")).toBe(true);
    expect(backOffice("Finance & Accounts Manager")).toBe(true);
    expect(backOffice("Account Executive - Tally")).toBe(true);
    expect(backOffice("Sales Manager - Tally Solutions")).toBe(false);
  });
});

it("30 Nov review: HR, finance and planning jobs fold too", () => {
  expect(offTarget("Manager - HR Business Partner", "Flight Centre")).toBe(true);
  expect(offTarget("Senior Manager, Order to Cash & Revenue - Finance Technology", "Okta")).toBe(true);
  expect(offTarget("Demand Planner and S&OP", "Bacardi")).toBe(true);
  expect(offTarget("Trust Manager (Accounts, Administration & Compliance)", "Horizon Tech")).toBe(true);
  // Sales jobs with nearby words still pass.
  expect(offTarget("Key Account Manager", "Freshworks")).toBe(false);
  expect(offTarget("Account Executive, Compliance Software", "Vanta")).toBe(false);
  expect(offTarget("Channel Partner Manager", "Zoho")).toBe(false);
});

it("30 Nov review: sales pay-team jobs fold too", () => {
  expect(offTarget("UiPath Sales Compensation Manager", "UiPath")).toBe(true);
  expect(offTarget("Payroll Specialist", "Acme")).toBe(true);
  expect(offTarget("Enterprise Account Executive", "UiPath")).toBe(false);
  // Selling pay software is still sales.
  expect(offTarget("Account Executive, Compensation Software", "Pave")).toBe(false);
});

it("1 Dec review: hotel sales and 'Manager-Accounts' bookkeeping fold", () => {
  expect(offTarget("Sales Manager (Delhi)", "AccorHotel")).toBe(true);
  expect(offTarget("Sales Manager", "Marriott Hotels")).toBe(true);
  expect(offTarget("Enterprise Account Executive", "Hotelogix")).toBe(false);
  expect(backOffice("Dy Manager-Accounts")).toBe(true);
  expect(backOffice("Assistant Manager - Key Accounts")).toBe(false);
  expect(backOffice("Sales Manager - Accounts")).toBe(false);
});

it("2 Dec review: software engineer jobs on a GTM team don't reach GTM Engineer searches", () => {
  expect(titleMatches("GTM Engineer", "Software Engineer - Fullstack (GTM)")).toBe(false);
  expect(titleMatches("GTM Engineer", "Staff Software Engineer - Fullstack (GTM)")).toBe(false);
  expect(titleMatches("GTM Engineer", "Senior GTM Engineer")).toBe(true);
  expect(titleMatches("GTM Systems Engineer", "GTM Systems Engineer")).toBe(true);
  // Selling software is still sales.
  expect(titleMatches("Sales Manager", "Sales Manager - Software")).toBe(true);
});

it("3 Dec review: lab field sales, home-sale BDE, PR account execs, community managers and analysts fold", () => {
  expect(offTarget("Business Development Manager/Area Business Manager - Kota", "Dr. B. Lal Lab")).toBe(true);
  expect(offTarget("Urgent Hiring – Business Development Executive (Real Estate) at Mazgaon Mumbai", "EducoHire")).toBe(true);
  expect(offTarget("PR Account Executive", "Storytellers 101 Communications")).toBe(true);
  expect(offTarget("Community Manager – Community, Partnerships & Engagement", "Masai")).toBe(true);
  expect(offTarget("LEAD BUSINESS ANALYST - Business Development", "Happiest Minds")).toBe(true);
  // Still kept: selling property listings to agents, and plain account executives.
  expect(offTarget("Business Development Manager - Property", "Bayut")).toBe(false);
  expect(offTarget("Account Executive", "Plus91Bikes")).toBe(false);
});

it("4 Dec review: Amazon 'Software Development Manager' is an engineering job", () => {
  expect(titleMatches("Business Development Manager", "Software Development Manager, Amazon Business - Business Account Management")).toBe(false);
  // Selling software development services is still sales.
  expect(titleMatches("Business Development Manager", "Business Development Manager - Software Development Services")).toBe(true);
});

it("4 Dec review: daycare, decor and cancer-care BD jobs aren't B2B sales", () => {
  expect(offTarget("Business Development Manager", "Feathertouch Daycare")).toBe(true);
  expect(offTarget("Business Development Manager", "Crown Decor")).toBe(true);
  expect(offTarget("Business Development Manager : Everhope Oncology", "2070Health")).toBe(true);
  // Plain BD roles stay.
  expect(offTarget("Business Development Manager", "2070Health")).toBe(false);
  expect(offTarget("Business Development Manager", "Lighthouse")).toBe(false);
});

it("8 Dec review: drug makers' BD, ostomy-care sales and a bank's consumer-loan acquisition posts fold", () => {
  expect(offTarget("Business Development Manager", "Euploid Pharmaceuticals Private Limited")).toBe(true);
  expect(offTarget("Regional Sales Manager Ostomy Care - APTL", "Coloplast")).toBe(true);
  expect(offTarget("Premier Acquisition Manager_Sales-Sales_Bengaluru", "Kotak Additional")).toBe(true);
  expect(offTarget("Trade Relationship Manager_Sales-Retail Sales_Chennai", "Kotak Additional")).toBe(true);
  // Selling software to drug makers, and other Kotak or acquisition roles, stay.
  expect(offTarget("Enterprise Account Executive, Pharma", "Veeva Systems")).toBe(false);
  expect(offTarget("Customer Acquisition Manager", "Razorpay")).toBe(false);
  expect(offTarget("Corporate Sales Manager", "Kotak Mahindra Bank")).toBe(false);
});

it("9 Dec walk: building-material sales folds", () => {
  expect(offTarget("Sr. Executive - Business Development \u2013 Tile Adhesive", "Magicrete Building Solutions")).toBe(true);
  expect(offTarget("Business Development Manager", "Magicrete Building Solutions")).toBe(false);
  expect(offTarget("Account Executive", "Tiledesk")).toBe(false);
});

it("9 Dec review: 'Assistant Manager' sales titles stay; food-ingredient export sales folds", () => {
  expect(offTarget("Assistant Manager Sales", "Experian")).toBe(false);
  expect(offTarget("Assistant Vice President - Enterprise Sales", "Kotak Mahindra Bank")).toBe(false);
  expect(offTarget("Executive Assistant - Sales", "Acme")).toBe(true);
  expect(offTarget("Sales Assistant", "Acme")).toBe(true);
  expect(offTarget("BD Export Sales Manager (Fruit pulp, Puree, Flavor, Fragrance, Natural oil, Colors) Multi Loc", "Us Scimplify")).toBe(true);
});

it("14 Dec review: integration engineers, placeholder posts, realty BDMs and B2C-only roles fold", () => {
  expect(offTarget("Solutions Integration Engineer II", "Samsara")).toBe(true);
  expect(offTarget("Regional Sales Enablement Manager (Demo Job)", "Nemetschek Group")).toBe(true);
  expect(offTarget("Realestate BDM (Experienced)", "Truevisory Realty")).toBe(true);
  expect(offTarget("Business Development Manager", "Truevisory Realty")).toBe(true);
  expect(offTarget("Inside Sales Training Manager - B2C", "Zell Education")).toBe(true);
  // Selling roles and mixed B2B/B2C roles stay.
  expect(offTarget("Sales Engineer", "Samsara")).toBe(false);
  expect(offTarget("Business Development Manager - B2B & B2C", "Acme")).toBe(false);
  expect(offTarget("Account Executive", "Housing Realtech")).toBe(false);
});
