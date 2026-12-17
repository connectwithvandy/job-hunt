// The AI call log: one row per call (written by lib/ai.ts), read for the AI cost lines in the owner's emails.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { callCost } from "./lib/aiPrice";
import { internalMutation, internalQuery } from "./_generated/server";

const KEEP = 60 * 86_400_000;

export const log = internalMutation({
  args: {
    feature: v.string(),
    model: v.string(),
    input: v.number(),
    cached: v.number(),
    stored: v.number(),
    output: v.number(),
    searches: v.number(),
    userId: v.optional(v.id("users")),
  },
  returns: v.null(),
  handler: async (ctx, row) => {
    await ctx.db.insert("aiUse", { at: Date.now(), ...row });
    return null;
  },
});

/** Every call since `since`. A busy day is a few thousand small rows. */
export const since = internalQuery({
  args: { since: v.number() },
  handler: async (ctx, { since }) =>
    (await ctx.db.query("aiUse").withIndex("by_at", (q) => q.gte("at", since)).take(8000)).map(({ feature, model, input, cached, stored, output, searches }) => ({ feature, model, input, cached, stored, output, searches })),
});

/** Deletes rows older than 60 days, a batch at a time. Run nightly. */
export const cleanUp = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const old = await ctx.db.query("aiUse").withIndex("by_at", (q) => q.lt("at", Date.now() - KEEP)).take(500);
    for (const r of old) await ctx.db.delete("aiUse", r._id);
    if (old.length === 500) await ctx.scheduler.runAfter(0, internal.aiUse.cleanUp, {});
    return null;
  },
});

/**
 * What each member's AI calls cost since `since` (estimate, list prices), most expensive first, with their email.
 * Only calls from 17 Dec 2026 on carry a member. npx convex run --prod aiUse:perMember '{"since":<ms>}'
 */
export const perMember = internalQuery({
  args: { since: v.number() },
  handler: async (ctx, { since }) => {
    const rows = await ctx.db.query("aiUse").withIndex("by_at", (q) => q.gte("at", since)).take(8000);
    const by = new Map<string, { calls: number; usd: number; features: Record<string, number> }>();
    for (const r of rows) {
      const key = r.userId ?? "no member";
      const m = by.get(key) ?? { calls: 0, usd: 0, features: {} };
      const usd = callCost(r);
      m.calls++;
      m.usd += usd;
      m.features[r.feature] = (m.features[r.feature] ?? 0) + usd;
      by.set(key, m);
    }
    const out = [];
    for (const [key, m] of by) {
      const user = key === "no member" ? null : await ctx.db.get("users", key as Id<"users">);
      out.push({ who: user?.email ?? key, calls: m.calls, usd: Math.round(m.usd * 1000) / 1000, features: Object.fromEntries(Object.entries(m.features).map(([f, u]) => [f, Math.round(u * 1000) / 1000])) });
    }
    return out.sort((a, b) => b.usd - a.usd);
  },
});
