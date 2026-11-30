import { describe, expect, it } from "vitest";
import { hiringPoster, inAppOnly, isHiringPost } from "./company";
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

describe("hiring posts", () => {
  const desc = "Shared in a LinkedIn post by Priya Jha (Talent Partner at Acme).\nTheir profile: https://www.linkedin.com/in/priyajha\n\nWe're hiring SDRs!";
  it("knows a post role by its id", () => {
    expect(isHiringPost("careers:lipost:123")).toBe(true);
    expect(isHiringPost("careers:linkedin:123")).toBe(false);
    expect(isHiringPost(undefined)).toBe(false);
  });
  it("reads the poster's name and profile", () => {
    expect(hiringPoster(desc)).toEqual({ name: "Priya Jha", profile: "https://www.linkedin.com/in/priyajha" });
  });
  it("copes with no headline, no profile, or an unnamed poster", () => {
    expect(hiringPoster("Shared in a LinkedIn post by Priya Jha.\n\nHiring")).toEqual({ name: "Priya Jha", profile: undefined });
    expect(hiringPoster("Shared in a LinkedIn post by someone at the company.")).toEqual({ name: undefined, profile: undefined });
    expect(hiringPoster(undefined)).toEqual({ name: undefined, profile: undefined });
  });
});
