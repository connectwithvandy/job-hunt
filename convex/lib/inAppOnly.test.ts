import { describe, expect, it } from "vitest";
import { inAppOnly } from "./company";
import { fromLinkedInPool } from "../growth";

// Roles read from LinkedIn (job listings and hiring posts) stay inside the app: never on public guide pages,
// the hiring index or subscriber emails.
describe("inAppOnly", () => {
  it("keeps LinkedIn listings and hiring posts in the app", () => {
    expect(inAppOnly("linkedin:123")).toBe(true);
    expect(inAppOnly("lipost:urn:li:activity:7")).toBe(true);
  });
  it("lets company-board roles go public", () => {
    expect(inAppOnly("greenhouse:acme:1")).toBe(false);
    expect(inAppOnly("gjobs:abc")).toBe(false);
  });
  it("growth treats hiring posts like LinkedIn roles", () => {
    expect(fromLinkedInPool("lipost:9")).toBe(true);
  });
});
