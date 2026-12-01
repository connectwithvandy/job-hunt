import { expect, test } from "vitest";
import { guideSteps, nextGuideStep } from "./lib/guide";

const start = { hasCv: true, roles: 2, contacts: 0, jobs: 40, scored: 0, tailored: 0, applied: 0 };

test("after setup, jobs come first: scoring is the next step", () => {
  expect(nextGuideStep(guideSteps(start))?.key).toBe("score");
});

test("LinkedIn connections are no longer a step", () => {
  expect(guideSteps(start).some((s) => (s.key as string) === "connections")).toBe(false);
});

test("nothing left when everything is done", () => {
  expect(nextGuideStep(guideSteps({ ...start, scored: 5, tailored: 1, applied: 1 }))).toBe(null);
});
