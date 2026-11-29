import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

/** The saved verdicts for these title keys (see lib/titleCheck.ts). Keys with none are left out. */
export const verdictsFor = internalQuery({
  args: { keys: v.array(v.string()) },
  returns: v.array(v.object({ key: v.string(), sales: v.boolean() })),
  handler: async (ctx, { keys }) => {
    const out: { key: string; sales: boolean }[] = [];
    for (const key of [...new Set(keys)].slice(0, 2000)) {
      const row = await ctx.db.query("titleVerdicts").withIndex("by_key", (q) => q.eq("key", key)).first();
      if (row) out.push({ key, sales: row.sales });
    }
    return out;
  },
});

/** Saves the AI's verdicts. A title that already has one keeps it, so two searches at once don't make copies. */
export const saveVerdicts = internalMutation({
  args: { verdicts: v.array(v.object({ key: v.string(), title: v.string(), company: v.string(), sales: v.boolean(), reason: v.string() })) },
  returns: v.null(),
  handler: async (ctx, { verdicts }) => {
    const at = Date.now();
    for (const r of verdicts.slice(0, 500)) {
      const had = await ctx.db.query("titleVerdicts").withIndex("by_key", (q) => q.eq("key", r.key)).first();
      if (!had) await ctx.db.insert("titleVerdicts", { ...r, reason: r.reason.slice(0, 200), at });
    }
    return null;
  },
});
