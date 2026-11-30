// Removes saved jobs whose title the AI judged "not sales" (titleVerdicts), one time, on the owner's yes (30 Nov 2026).
// Kept: titles on the keep-list (lib/titleCheck.ts alwaysKeep) and any job the member touched (scored, starred,
// tailored, applied, emailed, interview, chat...). Uses saved verdicts only: no AI calls.
// Count first, nothing deleted:  npx convex run --prod titleCleanup:run '{"dryRun":true}'
// Delete:                        npx convex run --prod titleCleanup:run '{"dryRun":false}'
// Each run stops after ~8 minutes and says where it got to; run again with that cursor to carry on.

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { untouched } from "./lib/staleJobs";
import { alwaysKeep, titleKey } from "./lib/titleCheck";

const PAGE = 200;

/** Every title key the AI judged not sales. */
export const notSalesKeys = internalQuery({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const keys: string[] = [];
    for await (const row of ctx.db.query("titleVerdicts")) if (!row.sales) keys.push(row.key);
    return keys;
  },
});

export const page = internalMutation({
  args: { cursor: v.union(v.string(), v.null()), dryRun: v.boolean(), notSales: v.array(v.string()) },
  returns: v.object({ checked: v.number(), gone: v.number(), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, { cursor, dryRun, notSales }) => {
    const notSalesSet = new Set(notSales);
    const res = await ctx.db.query("jobs").paginate({ numItems: PAGE, cursor });
    // Jobs a chat was about, per person: chats have no job index, and each person has only a few.
    const chatJobs = new Map<Id<"users">, Set<string>>();
    let gone = 0;
    for (const j of res.page) {
      if (!notSalesSet.has(titleKey(j.title)) || alwaysKeep(j.title)) continue;
      if (!untouched(j) || j.scores?.length) continue;
      if (await ctx.db.query("jobEmails").withIndex("by_jobId_and_at", (q) => q.eq("jobId", j._id)).first()) continue;
      if (await ctx.db.query("interviews").withIndex("by_jobId_and_start", (q) => q.eq("jobId", j._id)).first()) continue;
      if (!chatJobs.has(j.userId)) {
        const chats = await ctx.db.query("chats").withIndex("by_userId_and_updatedAt", (q) => q.eq("userId", j.userId)).take(200);
        chatJobs.set(j.userId, new Set(chats.flatMap((c) => (c.jobId ? [c.jobId] : []))));
      }
      if (chatJobs.get(j.userId)!.has(j._id)) continue;
      gone++;
      if (dryRun) continue;
      const details = await ctx.db.query("jobDetails").withIndex("by_jobId", (q) => q.eq("jobId", j._id)).unique();
      if (details) await ctx.db.delete("jobDetails", details._id);
      await ctx.db.delete("jobs", j._id);
    }
    return { checked: res.page.length, gone, cursor: res.continueCursor, done: res.isDone };
  },
});

export const run = internalAction({
  args: { dryRun: v.boolean(), cursor: v.optional(v.string()) },
  returns: v.string(),
  handler: async (ctx, { dryRun, cursor }): Promise<string> => {
    const started = Date.now();
    const notSales: string[] = await ctx.runQuery(internal.titleCleanup.notSalesKeys, {});
    let at: string | null = cursor ?? null;
    let checked = 0;
    let gone = 0;
    const verb = dryRun ? "Would remove" : "Removed";
    for (;;) {
      const r: { checked: number; gone: number; cursor: string; done: boolean } = await ctx.runMutation(internal.titleCleanup.page, { cursor: at, dryRun, notSales });
      checked += r.checked;
      gone += r.gone;
      at = r.cursor;
      if (r.done) return `${verb} ${gone} of ${checked} jobs checked (${notSales.length} not-sales titles). Finished.`;
      if (Date.now() - started > 8 * 60_000) return `${verb} ${gone} of ${checked} jobs checked so far. Carry on with: {"dryRun":${dryRun},"cursor":${JSON.stringify(at)}}`;
    }
  },
});
