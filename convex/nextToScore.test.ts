/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

test("job page's 'score these next': the 2 best first guesses not scored yet, never this job, a scored, closed or dismissed one", async () => {
  const t = convexTest(schema, modules);
  const job = (title: string, extra: Record<string, unknown> = {}) => ({
    externalId: title, source: "careers" as const, url: "https://x", title, company: "Acme", location: "Bengaluru", status: "new" as const, outreach: [], updatedAt: 0, ...extra,
  });
  const { userId, here } = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {});
    const here = await ctx.db.insert("jobs", { userId, ...job("Here", { quickFit: 55, scores: [{ trackKey: "sdr", score: 80, reason: "", gaps: [] }] }) });
    await ctx.db.insert("jobs", { userId, ...job("Scored", { quickFit: 54, scores: [{ trackKey: "sdr", score: 60, reason: "", gaps: [] }] }) });
    await ctx.db.insert("jobs", { userId, ...job("Closed", { quickFit: 53, liveCheck: { state: "closed", at: 0, note: "" } }) });
    await ctx.db.insert("jobs", { userId, ...job("Dismissed", { quickFit: 52, status: "dismissed" }) });
    await ctx.db.insert("jobs", { userId, ...job("Best", { quickFit: 50 }) });
    await ctx.db.insert("jobs", { userId, ...job("Second", { quickFit: 40 }) });
    await ctx.db.insert("jobs", { userId, ...job("Third", { quickFit: 30 }) });
    await ctx.db.insert("jobs", { userId, ...job("No guess") });
    return { userId, here };
  });
  const next = await t.withIdentity({ subject: `${userId}|s` }).query(api.jobs.nextToScore, { jobId: here });
  expect(next.map((j) => j.title)).toEqual(["Best", "Second"]);
  expect(await t.query(api.jobs.nextToScore, { jobId: here })).toEqual([]);
});
