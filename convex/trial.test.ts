/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { describe, expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { setupReminderEmail, trialEmail, trialEndedEmail, trialExtendedEmail } from "./lib/email";
import { trialEnd, trialOver } from "./lib/trial";

const modules = import.meta.glob("./**/*.ts");
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 10, 5);

function setup() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}

async function member(t: ReturnType<typeof setup>, email: string, extra: { decidedAt?: number; paidUntil?: number; trialNoteAt?: number; approved?: boolean }) {
  await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { email });
    await ctx.db.insert("access", { userId, email, approved: extra.approved ?? true, ...extra });
  });
}

test("check-in goes two days before the free week ends, once, and skips payers and old trials", async () => {
  const t = setup();
  await member(t, "due@example.com", { decidedAt: NOW - 5 * DAY });
  await member(t, "early@example.com", { decidedAt: NOW - 3 * DAY });
  await member(t, "long-gone@example.com", { decidedAt: NOW - 20 * DAY });
  await member(t, "paid@example.com", { decidedAt: NOW - 5 * DAY, paidUntil: NOW + 30 * DAY });
  await member(t, "sent@example.com", { decidedAt: NOW - 5 * DAY, trialNoteAt: NOW - DAY });
  await member(t, "waiting@example.com", { decidedAt: NOW - 5 * DAY, approved: false });
  const due = await t.query(internal.trial.due, { now: NOW });
  expect(due.map((d) => d.email)).toEqual(["due@example.com"]);
  expect(due[0].endsAt).toBe(NOW + 2 * DAY);
  const d = await t.query(internal.trial.details, { userId: due[0].userId });
  expect(d.stats.found).toBe(0);
  expect(d.tailored).toBe(false);
});

const base = { name: "priya sharma", endsAt: NOW + 2 * DAY, month: 499, pass: 999 };

test("check-in lists what JobPipe did and gives the price without pressure", () => {
  const m = trialEmail({ ...base, stats: { found: 42, strong: 6, cvs: 3, applied: 2, interviews: 1 } });
  expect(m.subject).toBe("Priya, a quick check-in");
  expect(m.text).toContain("Hi Priya,");
  expect(m.text).toContain("- 42 jobs found, 6 of them a strong fit");
  expect(m.text).toContain("- 3 tailored CVs written");
  expect(m.text).toContain("- 1 job at interview stage");
  expect(m.text).toContain("₹999, one payment");
  expect(m.text).toContain("Nothing renews on its own");
  expect(m.text).not.toMatch(/hurry|last chance|don't miss|act now/i);
});

test("check-in for someone it found nothing for offers help, not a price", () => {
  const m = trialEmail({ ...base, stats: { found: 0, strong: 0, cvs: 0, applied: 0, interviews: 0 } });
  expect(m.text).toContain("hasn't found you any jobs yet");
  expect(m.text).not.toContain("₹");
});

async function setUp(t: ReturnType<typeof setup>, email: string) {
  await t.run(async (ctx) => {
    const row = await ctx.db.query("access").filter((q) => q.eq(q.field("email"), email)).unique();
    await ctx.db.insert("profiles", { userId: row!.userId, onboarded: true, location: "India" } as never);
  });
}

test("day 7: people set up who haven't paid get 3 extra days, once", async () => {
  const t = setup();
  await member(t, "due@example.com", { decidedAt: NOW - 7.2 * DAY });
  await member(t, "early@example.com", { decidedAt: NOW - 6 * DAY });
  await member(t, "paid@example.com", { decidedAt: NOW - 7.2 * DAY, paidUntil: NOW + 30 * DAY });
  await member(t, "not-set-up@example.com", { decidedAt: NOW - 7.2 * DAY });
  await member(t, "long-gone@example.com", { decidedAt: NOW - 12 * DAY });
  for (const e of ["due@example.com", "early@example.com", "paid@example.com", "long-gone@example.com"]) await setUp(t, e);
  const due = await t.query(internal.trial.extensionsDue, { now: NOW });
  expect(due.map((p) => p.email)).toEqual(["due@example.com"]);
  await t.mutation(internal.trial.markExtended, { accessId: due[0].accessId });
  expect(await t.query(internal.trial.extensionsDue, { now: NOW })).toEqual([]);
});

test("the extra days move the end of the trial", () => {
  const row = { approved: true, decidedAt: NOW };
  expect(trialEnd({ ...row, trialExtendedAt: NOW })! - trialEnd(row)!).toBe(3 * DAY);
});

test("second nudge: day 5 to 21, after the first, only if still not set up", async () => {
  const t = setup();
  await member(t, "stuck@example.com", { decidedAt: NOW - 6 * DAY, setupNudgeAt: NOW - 3 * DAY } as never);
  await member(t, "too-soon@example.com", { decidedAt: NOW - 4 * DAY, setupNudgeAt: NOW - 2 * DAY } as never);
  await member(t, "just-nudged@example.com", { decidedAt: NOW - 6 * DAY, setupNudgeAt: NOW - DAY } as never);
  await member(t, "done@example.com", { decidedAt: NOW - 6 * DAY, setupNudgeAt: NOW - 3 * DAY } as never);
  await member(t, "old@example.com", { decidedAt: NOW - 30 * DAY, setupNudgeAt: NOW - 28 * DAY } as never);
  await setUp(t, "done@example.com");
  const due = await t.query(internal.growth.needSecondNudge, { now: NOW });
  expect(due.map((p) => p.email)).toEqual(["stuck@example.com"]);
  await t.mutation(internal.growth.markSecondNudge, { accessId: due[0].accessId });
  expect(await t.query(internal.growth.needSecondNudge, { now: NOW })).toEqual([]);
});

test("the new emails read right", () => {
  expect(setupReminderEmail({ name: "asha rao", email: "a@example.com" }).subject).toBe("Asha, did something get stuck?");
  const extended = trialExtendedEmail({ name: "Asha", month: 499, pass: 999 });
  expect(extended.subject).toBe("Asha, I've added 3 days to your JobPipe");
  expect(extended.text).toContain("₹999 for 3 months");
});

test("the lock comes on day 10, not for payers, and not for anyone with no let-in date", () => {
  expect(trialOver({ approved: true, decidedAt: NOW - 9.9 * DAY }, NOW)).toBe(false);
  expect(trialOver({ approved: true, decidedAt: NOW - 10 * DAY }, NOW)).toBe(true);
  expect(trialOver({ approved: true, decidedAt: NOW - 20 * DAY, paidUntil: NOW + DAY }, NOW)).toBe(false);
  expect(trialOver({ approved: true, decidedAt: NOW - 20 * DAY, paidUntil: NOW - DAY }, NOW)).toBe(true);
  expect(trialOver({ approved: true }, NOW)).toBe(false);
});

test("after the trial, the free plan: search, one CV to try, a few scores; the chat needs a pass", async () => {
  const t = setup();
  const start = Date.now();
  const ids = await t.run(async (ctx) => {
    const add = async (email: string, extra: Record<string, number>) => {
      const userId = await ctx.db.insert("users", { email });
      await ctx.db.insert("access", { userId, email, approved: true, ...extra });
      return userId;
    };
    return { over: await add("over@example.com", { decidedAt: start - 11 * DAY }), paid: await add("paid@example.com", { decidedAt: start - 11 * DAY, paidUntil: start + 30 * DAY }), fresh: await add("fresh@example.com", { decidedAt: start - DAY }) };
  });
  const use = (userId: typeof ids.over, kind: "search" | "readCv" | "tailor" | "score" | "chat") => t.mutation(internal.limits.consume, { userId, kind });
  await expect(use(ids.over, "search")).resolves.toBe(null);
  await expect(use(ids.over, "readCv")).resolves.toBe(null);
  await expect(use(ids.over, "tailor")).resolves.toBe(null);
  await expect(use(ids.over, "tailor")).rejects.toThrow("Job Hunt Pass");
  await expect(use(ids.over, "score")).resolves.toBe(null);
  await expect(use(ids.over, "chat")).rejects.toThrow("part of the paid plan");
  await expect(use(ids.paid, "tailor")).resolves.toBe(null);
  await expect(use(ids.paid, "tailor")).resolves.toBe(null);
  await expect(use(ids.fresh, "tailor")).resolves.toBe(null);
});

test("the trial-ended email goes once, to people set up who haven't paid", async () => {
  const t = setup();
  await member(t, "ended@example.com", { decidedAt: NOW - 10.5 * DAY });
  await member(t, "not-yet@example.com", { decidedAt: NOW - 9 * DAY });
  await member(t, "paid@example.com", { decidedAt: NOW - 10.5 * DAY, paidUntil: NOW + DAY });
  await member(t, "never-set-up@example.com", { decidedAt: NOW - 10.5 * DAY });
  for (const e of ["ended@example.com", "not-yet@example.com", "paid@example.com"]) await setUp(t, e);
  const due = await t.query(internal.trial.endedDue, { now: NOW });
  expect(due.map((p) => p.email)).toEqual(["ended@example.com"]);
  await t.mutation(internal.trial.markEnded, { accessId: due[0].accessId });
  expect(await t.query(internal.trial.endedDue, { now: NOW })).toEqual([]);
  const mail = trialEndedEmail({ name: "Asha", month: 499, pass: 999 });
  expect(mail.subject).toBe("Asha, your JobPipe trial has ended");
  expect(mail.text).toContain("free plan");
  expect(mail.text).toContain("Job Hunt Pass: ₹999 for 3 months");
});

describe("Trial emails name one job to act on (29 Nov)", () => {
  const best = { id: "j1", title: "Account Executive", company: "Acme", score: 82, reason: "Strong SaaS closing record." };
  test("day 5 puts a strong match first, with a link to it", () => {
    const e = trialEmail({ name: "riya", endsAt: Date.now(), month: 499, pass: 999, stats: { found: 10, strong: 1, cvs: 0, applied: 0, interviews: 0 }, best });
    expect(e.text).toContain("/jobs/j1");
    expect(e.text.indexOf("/jobs/j1")).toBeLessThan(e.text.indexOf("Here's what it did"));
  });
  test("day 5 says honestly why the closest job fell short, with no tailor button", () => {
    const e = trialEmail({ name: "riya", endsAt: Date.now(), month: 499, pass: 999, stats: { found: 10, strong: 0, cvs: 0, applied: 0, interviews: 0 }, best: { ...best, score: 55, reason: "Renewals, not new business." } });
    expect(e.text).toContain("Nothing has scored as a strong fit yet");
    expect(e.text).toContain("Renewals, not new business.");
    expect(e.text).not.toContain("/jobs/j1");
  });
  test("day 10 points the unused free CV at the best job, and not when it's used", () => {
    expect(trialEndedEmail({ month: 499, pass: 999, best, tailored: false }).text).toContain("Use my free CV on it");
    expect(trialEndedEmail({ month: 499, pass: 999, best, tailored: true }).text).not.toContain("/jobs/j1");
  });
  test("day 7 shows the card only for a strong match", () => {
    expect(trialExtendedEmail({ month: 499, pass: 999, best }).html).toContain("/jobs/j1");
    expect(trialExtendedEmail({ month: 499, pass: 999, best: { ...best, score: 60 } }).html).not.toContain("/jobs/j1");
  });
});
