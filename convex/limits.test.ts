/// <reference types="vite/client" />
// Google Jobs' free monthly searches are shared fairly: each tester gets an even share,
// the owner can use what's left, and the whole app never goes over the monthly budget.
import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const OWNER = "owner@example.com";

beforeEach(() => {
  process.env.OWNER_EMAILS = OWNER;
  process.env.JSEARCH_MONTHLY = "10";
});
afterEach(() => {
  delete process.env.JSEARCH_MONTHLY;
});

async function setup() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  const { owner, tester } = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { email: OWNER });
    const tester = await ctx.db.insert("users", { email: "tester@example.com" });
    await ctx.db.insert("access", { userId: tester, email: "tester@example.com", approved: true });
    return { owner, tester };
  });
  const reserve = (userId: typeof owner, want: number) => t.mutation(internal.limits.reserveGoogle, { userId, want });
  const totalUsed = () => t.run(async (ctx) => (await ctx.db.query("googleUsage").collect()).reduce((n, r) => n + r.count, 0));
  return { t, owner, tester, reserve, totalUsed };
}

describe("C. Google Jobs monthly share (budget 10, owner + 1 tester)", () => {
  test("tester gets at most 5 in total, however they ask", async () => {
    const { tester, reserve, totalUsed } = await setup();
    expect(await reserve(tester, 3)).toBe(3);
    expect(await reserve(tester, 5)).toBe(2);
    expect(await reserve(tester, 1)).toBe(0);
    expect(await totalUsed()).toBe(5);
  });

  test("tester asking for more than the share in one go gets the share", async () => {
    const { tester, reserve } = await setup();
    expect(await reserve(tester, 50)).toBe(5);
    expect(await reserve(tester, 50)).toBe(0);
  });

  test("owner and tester each get their share, never more", async () => {
    const { owner, tester, reserve, totalUsed } = await setup();
    expect(await reserve(tester, 5)).toBe(5);
    expect(await reserve(owner, 10)).toBe(5);
    expect(await reserve(owner, 1)).toBe(0);
    expect(await reserve(tester, 1)).toBe(0);
    expect(await totalUsed()).toBe(10);
  });

  test("the owner can't use up everyone else's share", async () => {
    const { owner, tester, reserve, totalUsed } = await setup();
    expect(await reserve(owner, 10)).toBe(5);
    expect(await reserve(tester, 5)).toBe(5);
    expect(await totalUsed()).toBe(10);
  });

  test("a waiting (unapproved) person doesn't shrink the tester's share", async () => {
    const { t, tester, reserve } = await setup();
    await t.run(async (ctx) => {
      const w = await ctx.db.insert("users", { email: "wait@example.com" });
      await ctx.db.insert("access", { userId: w, email: "wait@example.com", approved: false });
    });
    expect(await reserve(tester, 10)).toBe(5);
  });

  test("a second approved tester splits it three ways (3 each)", async () => {
    const { t, tester, owner, reserve, totalUsed } = await setup();
    const second = await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", { email: "two@example.com" });
      await ctx.db.insert("access", { userId: id, email: "two@example.com", approved: true });
      return id;
    });
    expect(await reserve(tester, 10)).toBe(3);
    expect(await reserve(second, 10)).toBe(3);
    expect(await reserve(owner, 10)).toBe(3);
    expect(await totalUsed()).toBe(9);
  });
});

describe("D. The whole app's daily AI safety cap", () => {
  beforeEach(() => {
    process.env.AI_DAILY_UNITS = "20";
    process.env.AI_BACKGROUND_UNITS = "6";
  });
  afterEach(() => {
    delete process.env.AI_DAILY_UNITS;
    delete process.env.AI_BACKGROUND_UNITS;
  });

  test("trial members don't use each other's AI up: only their own limits stop them below the cap (29 Nov)", async () => {
    const { t, tester } = await setup();
    const other = await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", { email: "other@example.com" });
      await ctx.db.insert("access", { userId: id, email: "other@example.com", approved: true });
      return id;
    });
    await t.mutation(internal.limits.consume, { userId: tester, kind: "tailor" });
    await t.mutation(internal.limits.consume, { userId: other, kind: "score", count: 3 });
    // Their own daily limit is what stops them.
    await t.mutation(internal.limits.consume, { userId: other, kind: "readCv", count: 5 });
    await expect(t.mutation(internal.limits.consume, { userId: other, kind: "readCv" })).rejects.toThrow("You've used today's");
  });

  test("the cap stops AI for everyone, paying members too, but search and CV reading stay open", async () => {
    const { t, tester } = await setup();
    const later = Date.now() + 30 * 86_400_000;
    const payer = await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", { email: "payer@example.com" });
      await ctx.db.insert("access", { userId: id, email: "payer@example.com", approved: true, paidUntil: later });
      return id;
    });
    await t.mutation(internal.limits.consume, { userId: tester, kind: "tailor" });
    await t.mutation(internal.limits.consume, { userId: tester, kind: "score", count: 5 });
    await expect(t.mutation(internal.limits.consume, { userId: payer, kind: "score" })).rejects.toThrow("reached today's limit");
    await expect(t.mutation(internal.limits.consume, { userId: payer, kind: "score", checkOnly: true })).rejects.toThrow("reached today's limit");
    await t.mutation(internal.limits.consume, { userId: payer, kind: "search" });
    await t.mutation(internal.limits.consume, { userId: payer, kind: "readCv" });
  });

  test("background work has its own small share; members carry on after it's used (23 Nov)", async () => {
    const { t, tester } = await setup();
    await t.mutation(internal.limits.consume, { userId: tester, kind: "score", count: 5, background: true });
    await expect(t.mutation(internal.limits.consume, { userId: tester, kind: "score", count: 2, background: true })).rejects.toThrow("automatic work");
    await t.mutation(internal.limits.consume, { userId: tester, kind: "score", count: 3 });
  });

  test("a check alone uses nothing, and the owner isn't stopped", async () => {
    const { t, tester, owner } = await setup();
    for (let i = 0; i < 3; i++) await t.mutation(internal.limits.consume, { userId: tester, kind: "tailor", checkOnly: true });
    await t.mutation(internal.limits.consume, { userId: tester, kind: "tailor" });
    await t.mutation(internal.limits.consume, { userId: tester, kind: "score", count: 5 });
    await t.mutation(internal.limits.consume, { userId: owner, kind: "tailor" });
  });

  test("the health numbers show what's been used", async () => {
    const { t, tester } = await setup();
    await t.mutation(internal.limits.consume, { userId: tester, kind: "tailor" });
    const f = await t.query(internal.stats.healthFacts, { now: Date.now() });
    expect(f.aiUsed).toBe(15);
    expect(f.aiLimit).toBe(20);
    expect(f.letIn).toBe(1);
  });
});

describe("E. The free plan after the trial", () => {
  async function ended(t: Awaited<ReturnType<typeof setup>>["t"], paidUntil?: number) {
    return await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", { email: "free@example.com" });
      await ctx.db.insert("access", { userId: id, email: "free@example.com", approved: true, decidedAt: Date.now() - 11 * 86_400_000, paidUntil });
      return id;
    });
  }

  test("3 scores a day, then a pass message", async () => {
    const { t } = await setup();
    const free = await ended(t);
    await t.mutation(internal.limits.consume, { userId: free, kind: "score", count: 2 });
    await t.mutation(internal.limits.consume, { userId: free, kind: "score", checkOnly: true });
    await t.mutation(internal.limits.consume, { userId: free, kind: "score" });
    await expect(t.mutation(internal.limits.consume, { userId: free, kind: "score" })).rejects.toThrow("Job Hunt Pass");
  });

  test("scores left today is known, so ticking 4 scores 3 instead of none (12 Dec)", async () => {
    const { t, tester } = await setup();
    const free = await ended(t);
    expect(await t.query(internal.limits.freeScoresLeftFor, { userId: free })).toBe(3);
    await t.mutation(internal.limits.consume, { userId: free, kind: "score", count: 2 });
    expect(await t.query(internal.limits.freeScoresLeftFor, { userId: free })).toBe(1);
    // Trial members have no free-plan limit to trim to.
    expect(await t.query(internal.limits.freeScoresLeftFor, { userId: tester })).toBeNull();
  });

  test("1 tailored CV in total and 2 added jobs a day", async () => {
    const { t } = await setup();
    const free = await ended(t);
    await t.mutation(internal.limits.consume, { userId: free, kind: "tailor" });
    await expect(t.mutation(internal.limits.consume, { userId: free, kind: "tailor" })).rejects.toThrow("1 tailored CV to try");
    await t.mutation(internal.limits.consume, { userId: free, kind: "addJob", count: 2 });
    await expect(t.mutation(internal.limits.consume, { userId: free, kind: "addJob" })).rejects.toThrow("Job Hunt Pass");
  });

  test("research, prep, notes, chat and email lookups need a pass; search stays open", async () => {
    const { t } = await setup();
    const free = await ended(t);
    for (const kind of ["research", "prep", "notes", "chat", "findEmail"] as const) {
      await expect(t.mutation(internal.limits.consume, { userId: free, kind })).rejects.toThrow("part of the paid plan");
    }
    await t.mutation(internal.limits.consume, { userId: free, kind: "search" });
    await t.mutation(internal.limits.consume, { userId: free, kind: "readCv" });
    expect(await t.query(internal.limits.onFreePlan, { userId: free })).toBe(true);
  });

  test("paying lifts the free limits", async () => {
    const { t } = await setup();
    const paid = await ended(t, Date.now() + 86_400_000);
    await t.mutation(internal.limits.consume, { userId: paid, kind: "tailor", count: 2 });
    await t.mutation(internal.limits.consume, { userId: paid, kind: "research" });
    expect(await t.query(internal.limits.onFreePlan, { userId: paid })).toBe(false);
  });
});

describe("Practice: mocks and roleplays are paid, a trial gets one (1 Dec 2026)", () => {
  async function chatFor(t: Awaited<ReturnType<typeof setup>>["t"], userId: Awaited<ReturnType<typeof setup>>["owner"]) {
    return t.run((ctx) => ctx.db.insert("chats", { userId, title: "Mock", messages: [], pending: false, updatedAt: 0 }));
  }
  const start = (t: Awaited<ReturnType<typeof setup>>["t"], userId: Awaited<ReturnType<typeof setup>>["owner"], chatId: Awaited<ReturnType<typeof chatFor>>) =>
    t.mutation(internal.limits.startPractice, { userId, chatId });

  test("a trial member gets one practice; the same chat keeps going", async () => {
    const { t, tester } = await setup();
    const first = await chatFor(t, tester);
    expect(await start(t, tester, first)).toBe("ok");
    expect(await start(t, tester, first)).toBe("ok");
    expect(await start(t, tester, await chatFor(t, tester))).toBe("trialUsed");
  });

  test("a paid member gets 3 a day", async () => {
    const { t, tester } = await setup();
    await t.run(async (ctx) => {
      const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", tester)).unique();
      await ctx.db.patch("access", row!._id, { paidUntil: Date.now() + 86_400_000 * 30 });
    });
    for (let i = 0; i < 3; i++) expect(await start(t, tester, await chatFor(t, tester))).toBe("ok");
    expect(await start(t, tester, await chatFor(t, tester))).toBe("today");
  });

  test("after the trial, nothing paid: no practice", async () => {
    const { t, tester } = await setup();
    await t.run(async (ctx) => {
      const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", tester)).unique();
      await ctx.db.patch("access", row!._id, { welcomedAt: Date.now() - 86_400_000 * 60 });
    });
    expect(await start(t, tester, await chatFor(t, tester))).toBe("paid");
  });

  test("the owner is never limited, and nobody can mark someone else's chat", async () => {
    const { t, owner, tester } = await setup();
    for (let i = 0; i < 5; i++) expect(await start(t, owner, await chatFor(t, owner))).toBe("ok");
    expect(await start(t, tester, await chatFor(t, owner))).toBe("paid");
  });
});
