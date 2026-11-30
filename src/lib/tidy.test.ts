import { describe, expect, it } from "vitest";
import { tidyTitle, workMode } from "./tidy";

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
