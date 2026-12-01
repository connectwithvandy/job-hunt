import { describe, expect, it } from "vitest";
import { reflow, tidyTitle, workMode } from "./tidy";

describe("workMode", () => {
  it("shows a real work setting in one spelling", () => {
    expect(workMode("REMOTE")).toBe("Remote");
    expect(workMode("on site")).toBe("On-site");
    expect(workMode(" hybrid ")).toBe("Hybrid");
  });
  it("hides a setting the board didn't know", () => {
    for (const w of [undefined, "", " ", "Unknown", "N/A", "na", "Not specified", "not listed", "-"]) expect(workMode(w)).toBeNull();
  });
});

it("30 Nov review: drops a board's ID in front and writes BDM/BDE in capitals", () => {
  expect(tidyTitle("19784-Senior Manager - Sales & Marketing")).toBe("Senior Manager - Sales & Marketing");
  expect(tidyTitle("Bdm - US")).toBe("BDM - US");
  expect(tidyTitle("Bde Inside Sales")).toBe("BDE Inside Sales");
  expect(tidyTitle("BDM - ENTERPRISE SALES")).toBe("BDM - Enterprise Sales");
  expect(tidyTitle("SDR 2")).toBe("SDR 2");
});

describe("reflow", () => {
  it("turns number codes back into characters (1 Dec: LinkedIn SDR description showed &#xa0;)", () => {
    const t = reflow("Location: Bangalore&#xa0;\nThe role is hybrid,&#xa0;meaning\nWe&#8217;re hiring\nTrust &#x26; care");
    expect(t).not.toContain("&#");
    expect(t).toContain("hybrid, meaning");
    expect(t).toContain("We’re hiring");
    expect(t).toContain("Trust & care");
  });
});
