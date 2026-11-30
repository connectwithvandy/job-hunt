import { describe, expect, it } from "vitest";
import { workMode } from "./tidy";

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
