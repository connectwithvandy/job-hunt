// The AI call log: one row per call (written by lib/ai.ts), read for the AI cost lines in the owner's emails.
import { v } from "convex/values";
import { internal } from "./_generated/api";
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
