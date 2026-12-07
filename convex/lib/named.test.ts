import { expect, test } from "vitest";
import { named } from "./posting";

test("placeholders the AI writes for a missing title or company are not names", () => {
  for (const w of ["", " ", "Not specified", "not mentioned", "Unknown", "N/A", "na", "none", "Unspecified", "-"]) expect(named(w)).toBe(false);
  for (const w of ["Account Executive", "Razorpay", "Not Just Software"]) expect(named(w)).toBe(true);
});
