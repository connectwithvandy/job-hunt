import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { untouched } from "./lib/staleJobs";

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

/**
 * One page of everyone's saved jobs, cut down to what the title backfill (titleBackfill.ts) needs: who, which title,
 * and whether the member did anything with it (scored, starred, tailored, applied...). Nothing is changed.
 */
export const scanPage = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  returns: v.object({
    rows: v.array(v.object({ userId: v.id("users"), title: v.string(), company: v.string(), touched: v.boolean() })),
    cursor: v.string(),
    done: v.boolean(),
  }),
  handler: async (ctx, { cursor }) => {
    const res = await ctx.db.query("jobs").paginate({ numItems: 300, cursor });
    const rows = res.page.map((j) => ({ userId: j.userId, title: j.title, company: j.company, touched: !untouched(j) || !!j.scores?.length }));
    return { rows, cursor: res.continueCursor, done: res.isDone };
  },
});

/** Member emails for the backfill report, so the owner can tell who is who. */
export const emailsFor = internalQuery({
  args: { userIds: v.array(v.id("users")) },
  returns: v.array(v.object({ userId: v.id("users"), email: v.string() })),
  handler: async (ctx, { userIds }) => {
    const out: { userId: typeof userIds[number]; email: string }[] = [];
    for (const userId of userIds.slice(0, 1000)) {
      const u = await ctx.db.get("users", userId);
      out.push({ userId, email: u?.email ?? "?" });
    }
    return out;
  },
});
