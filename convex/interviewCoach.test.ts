import { expect, test } from "vitest";
import { COACH_GUIDE, coachGuide, practising } from "./lib/interviewCoach";

test("practice needs a clear ask, not just the word interview (1 Dec 2026)", () => {
  for (const yes of ["Can we do a mock interview?", "let's roleplay a cold call", "practice for my AE round", "interview me for the SDR job", "rapid-fire questions please", "debrief my interview", "run a discovery call with me"])
    expect(practising(yes), yes).toBe(true);
  for (const no of ["what should I wear to the interview", "I have an interview at Razorpay tomorrow", "write a cold email", "best practices for follow up"])
    expect(practising(no), no).toBe(false);
});

test("the guide is cut to the member's roles, words unchanged", () => {
  const sdr = coachGuide(["SDR"]);
  expect(sdr).toContain("## Sales development:");
  expect(sdr).not.toContain("## Revenue operations,");
  expect(sdr).toContain("## Cross-track case guidance");
  expect(sdr).toContain("# Context routing and adaptive assessment");
  expect(sdr).toContain("# Progressive mock calls"); // calls are an SDR's job
  expect(sdr.length).toBeLessThan(COACH_GUIDE.length * 0.8);

  const ops = coachGuide(["Revenue Operations Manager"]);
  expect(ops).toContain("## Revenue operations,");
  expect(ops).not.toContain("# Progressive mock calls"); // no call roleplay unless asked
  expect(coachGuide(["Revenue Operations Manager"], "roleplay a discovery call")).toContain("# Progressive mock calls");

  const none = coachGuide([]);
  expect(none).toContain("## Other sales and commercial roles");
  expect(none).not.toContain("## Sales development:");

  // Every part comes from the guide as written.
  for (const part of sdr.split("\n## ")) expect(COACH_GUIDE).toContain(part.slice(0, 200));
});
