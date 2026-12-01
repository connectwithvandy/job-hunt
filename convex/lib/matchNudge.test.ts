import { describe, expect, it } from "vitest";
import { MATCH_GAP, matchNudgeDue } from "./matchNudge";

const now = 1_800_000_000_000;
const best = { id: "job1", score: 82 };

describe("matchNudgeDue", () => {
  it("sends the first one for a 70+ match", () => expect(matchNudgeDue({}, best, now)).toBe(true));
  it("skips weak or missing matches", () => {
    expect(matchNudgeDue({}, { id: "j", score: 69 }, now)).toBe(false);
    expect(matchNudgeDue({}, undefined, now)).toBe(false);
  });
  it("waits a week between emails", () => {
    expect(matchNudgeDue({ at: now - MATCH_GAP + 1, job: "old", count: 1 }, best, now)).toBe(false);
    expect(matchNudgeDue({ at: now - MATCH_GAP, job: "old", count: 1 }, best, now)).toBe(true);
  });
  it("never sends the same job twice", () => expect(matchNudgeDue({ at: now - 30 * MATCH_GAP, job: "job1", count: 1 }, best, now)).toBe(false));
  it("stops after 4", () => expect(matchNudgeDue({ at: now - 30 * MATCH_GAP, job: "old", count: 4 }, best, now)).toBe(false));
});
