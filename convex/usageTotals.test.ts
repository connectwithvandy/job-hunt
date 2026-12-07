/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const job = (id: string) => ({
  externalId: id,
  source: "pasted" as const,
  url: `https://example.com/${id}`,
  title: "Account Executive",
  company: `Acme ${id}`,
  location: "Bengaluru",
  postedAt: new Date().toISOString(),
  status: "new" as const,
  outreach: [],
  updatedAt: Date.now(),
});

const totals = (t: ReturnType<typeof convexTest>) =>
  t.run(async (ctx) => {
    const r = await ctx.db.query("usageTotals").first();
    return r && { jobs: r.jobs, scored: r.scored, tailored: r.tailored, applied: r.applied };
  });

test("the recount sets a person's totals, and adding jobs keeps them up to date after that", async () => {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  const userId = await t.run(async (ctx) => await ctx.db.insert("users", { email: "p@example.com" }));
  await t.mutation(internal.jobs.insertMany, { userId, jobs: [job("a"), job("b")] });
  // A new member's totals start with their first jobs, before any recount.
  expect(await totals(t)).toEqual({ jobs: 2, scored: 0, tailored: 0, applied: 0 });
  await t.mutation(internal.stats.recountPerson, { userId, cursor: null, sum: { jobs: 0, scored: 0, tailored: 0, applied: 0 } });
  expect(await totals(t)).toEqual({ jobs: 2, scored: 0, tailored: 0, applied: 0 });
  // Changed through a JobPipe mutation: the totals follow without a recount.
  await t.mutation(internal.jobs.insertMany, { userId, jobs: [job("c")] });
  expect(await totals(t)).toEqual({ jobs: 3, scored: 0, tailored: 0, applied: 0 });
});

test("the nightly recount picks only people seen since the given time; without one, everyone let in", async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();
  const { fresh, stale } = await t.run(async (ctx) => {
    const fresh = await ctx.db.insert("users", { email: "fresh@example.com" });
    const stale = await ctx.db.insert("users", { email: "stale@example.com" });
    const none = await ctx.db.insert("users", { email: "none@example.com" });
    for (const [userId, email] of [[fresh, "fresh@example.com"], [stale, "stale@example.com"], [none, "none@example.com"]] as const) {
      await ctx.db.insert("access", { userId, email, approved: true });
    }
    await ctx.db.insert("profiles", { userId: fresh, location: "India", onboarded: true, contactsCount: 0, lastSeenAt: now - 3_600_000 });
    await ctx.db.insert("profiles", { userId: stale, location: "India", onboarded: true, contactsCount: 0, lastSeenAt: now - 5 * 86_400_000 });
    return { fresh, stale };
  });
  expect(await t.query(internal.stats.peopleToCount, { seenSince: now - 2 * 86_400_000 })).toEqual([fresh]);
  expect(await t.query(internal.stats.peopleToCount, {})).toHaveLength(3);
  expect(stale).toBeTruthy();
});
