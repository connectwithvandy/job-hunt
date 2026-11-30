// One-off, on the owner's yes (30 Nov 2026): removes the old copies of Sperton's "Head - Accounts and Finance"
// saved on members' lists that nobody touched. Not a sales role; the title checker now filters it at search time.
// Count first, nothing deleted:  npx convex run --prod spertonCleanup:run '{"dryRun":true}'
// Delete:                        npx convex run --prod spertonCleanup:run '{"dryRun":false}'
// Each run stops after ~8 minutes and says where it got to; run again with that cursor to carry on.

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { untouched } from "./lib/staleJobs";

const PAGE = 200;

/** The one listing to remove: Sperton's "Head - Accounts and Finance" (any spacing or dash). */
export function isSpertonFinance(j: Pick<Doc<"jobs">, "company" | "title">) {
  return /sperton/i.test(j.company ?? "") && /accounts\s*(and|&)\s*finance/i.test(j.title ?? "");
}

export const page = internalMutation({
  args: { cursor: v.union(v.string(), v.null()), dryRun: v.boolean() },
  returns: v.object({ checked: v.number(), found: v.number(), removed: v.number(), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, { cursor, dryRun }) => {
    const res = await ctx.db.query("jobs").paginate({ numItems: PAGE, cursor });
    const chatJobs = new Map<Id<"users">, Set<string>>();
    let found = 0;
    let removed = 0;
    for (const j of res.page) {
      if (!isSpertonFinance(j)) continue;
      found++;
      if (!untouched(j) || j.scores?.length) continue;
      if (await ctx.db.query("jobEmails").withIndex("by_jobId_and_at", (q) => q.eq("jobId", j._id)).first()) continue;
      if (await ctx.db.query("interviews").withIndex("by_jobId_and_start", (q) => q.eq("jobId", j._id)).first()) continue;
      if (!chatJobs.has(j.userId)) {
        const chats = await ctx.db.query("chats").withIndex("by_userId_and_updatedAt", (q) => q.eq("userId", j.userId)).take(200);
        chatJobs.set(j.userId, new Set(chats.flatMap((c) => (c.jobId ? [c.jobId] : []))));
      }
      if (chatJobs.get(j.userId)!.has(j._id)) continue;
      removed++;
      if (dryRun) continue;
      const details = await ctx.db.query("jobDetails").withIndex("by_jobId", (q) => q.eq("jobId", j._id)).unique();
      if (details) await ctx.db.delete("jobDetails", details._id);
      await ctx.db.delete("jobs", j._id);
    }
    return { checked: res.page.length, found, removed, cursor: res.continueCursor, done: res.isDone };
  },
});

export const run = internalAction({
  args: { dryRun: v.boolean(), cursor: v.optional(v.string()) },
  returns: v.string(),
  handler: async (ctx, { dryRun, cursor }): Promise<string> => {
    const started = Date.now();
    let at: string | null = cursor ?? null;
    let checked = 0;
    let found = 0;
    let removed = 0;
    for (;;) {
      const r: { checked: number; found: number; removed: number; cursor: string; done: boolean } = await ctx.runMutation(
        internal.spertonCleanup.page,
        { cursor: at, dryRun },
      );
      checked += r.checked;
      found += r.found;
      removed += r.removed;
      at = r.cursor;
      const line = `${dryRun ? "Would remove" : "Removed"} ${removed} of ${found} Sperton copies (${found - removed} kept: someone used them), ${checked} jobs checked.`;
      if (r.done) return `${line} Finished.`;
      if (Date.now() - started > 8 * 60_000) return `${line} Carry on with: {"dryRun":${dryRun},"cursor":${JSON.stringify(at)}}`;
    }
  },
});
