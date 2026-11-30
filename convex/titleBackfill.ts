"use node";

// The one-off look back over jobs already saved (29 Nov 2026): the AI title check (lib/titleCheck.ts) only filters
// new searches, so the junk saved before it (e.g. 1,577 jobs on one member's first search) is still on lists.
// This checks every saved title the AI has not judged yet, saves those verdicts, and reports per member how many
// jobs it would take off. It deletes NOTHING; removing them is a separate step after the owner's yes.
// Jobs a member touched (scored, starred, tailored, applied, emailed about...) are counted apart and always kept.
//   npx convex run --prod titleBackfill:dryRun
// ignoreDailyCap: the owner's one-off run when the day's AI caps are used up (30 Nov: all 175 batches were blocked).
// One full pass is about 175 batches, roughly $0.35; it is not counted against the day's caps.
//   npx convex run --prod titleBackfill:dryRun '{"ignoreDailyCap":true}'

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { checkTitles } from "./lib/brain";
import { settleLimited } from "./lib/pool";
import { TITLE_BATCH, alwaysKeep, chunks, titleKey, unseenTitles } from "./lib/titleCheck";

type Row = { userId: Id<"users">; title: string; company: string; touched: boolean };

export const dryRun = internalAction({
  args: { ignoreDailyCap: v.optional(v.boolean()) },
  returns: v.any(),
  handler: async (ctx, { ignoreDailyCap }) => {
    const started = Date.now();
    const rows: Row[] = [];
    let cursor: string | null = null;
    for (;;) {
      const page: { rows: Row[]; cursor: string; done: boolean } = await ctx.runQuery(internal.titleVerdicts.scanPage, { cursor });
      rows.push(...page.rows);
      cursor = page.cursor;
      if (page.done) break;
      if (Date.now() - started > 4 * 60_000) return { error: `Stopped reading jobs after 4 minutes (${rows.length} read). Too many to do in one run; needs paging.` };
    }

    // Verdicts already saved, then the AI for the rest, same caps and batches as the live check.
    const notSales = new Map<string, string>();
    const known = new Set<string>();
    for (const part of chunks([...new Set(rows.map((r) => titleKey(r.title)))], 1000)) {
      const found: { key: string; sales: boolean }[] = await ctx.runQuery(internal.titleVerdicts.verdictsFor, { keys: part });
      for (const f of found) {
        known.add(f.key);
        if (!f.sales) notSales.set(f.key, "");
      }
    }
    const unseen = unseenTitles(rows, known);
    let capped = 0;
    const settled = await settleLimited(chunks(unseen, TITLE_BATCH), 4, async (batch) => {
      if (!ignoreDailyCap && !(await ctx.runMutation(internal.limits.spendTitleCheck, { checkOnly: true }))) {
        capped++;
        return 0;
      }
      const verdicts = await checkTitles(batch);
      if (!ignoreDailyCap) await ctx.runMutation(internal.limits.spendTitleCheck, {});
      const save = [...verdicts].map(([i, r]) => ({ ...batch[i], ...r }));
      for (const r of save) if (!r.sales) notSales.set(r.key, r.reason);
      if (save.length) await ctx.runMutation(internal.titleVerdicts.saveVerdicts, { verdicts: save });
      return save.length;
    });
    const failed = settled.filter((r) => r.status === "rejected").length;

    // Per member: jobs that would go (untouched, AI said not sales) and ones kept because the member acted on them.
    const per = new Map<Id<"users">, { total: number; wouldGo: number; keptTouched: number; titles: Map<string, number> }>();
    for (const r of rows) {
      const m = per.get(r.userId) ?? { total: 0, wouldGo: 0, keptTouched: 0, titles: new Map() };
      per.set(r.userId, m);
      m.total++;
      if (!notSales.has(titleKey(r.title)) || alwaysKeep(r.title)) continue;
      if (r.touched) m.keptTouched++;
      else {
        m.wouldGo++;
        m.titles.set(r.title, (m.titles.get(r.title) ?? 0) + 1);
      }
    }
    const emails = new Map<string, string>();
    const ids = [...per.keys()];
    for (const part of chunks(ids, 1000)) {
      const found: { userId: Id<"users">; email: string }[] = await ctx.runQuery(internal.titleVerdicts.emailsFor, { userIds: part });
      for (const f of found) emails.set(f.userId, f.email);
    }
    const members = [...per.entries()]
      .filter(([, m]) => m.wouldGo || m.keptTouched)
      .sort((a, b) => b[1].wouldGo - a[1].wouldGo)
      .map(([id, m]) => ({
        member: emails.get(id) ?? id,
        jobs: m.total,
        wouldGo: m.wouldGo,
        keptBecauseTouched: m.keptTouched,
        topTitles: [...m.titles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, n]) => `${t} ×${n}`),
      }));
    const wouldGo = members.reduce((s, m) => s + m.wouldGo, 0);
    return {
      jobsRead: rows.length,
      distinctTitles: known.size + unseen.length,
      newlyChecked: unseen.length,
      notSalesTitles: notSales.size,
      batchesFailed: failed,
      batchesSkippedByDailyCap: capped,
      wouldGo,
      keptBecauseTouched: members.reduce((s, m) => s + m.keptBecauseTouched, 0),
      notSalesSample: [...notSales.entries()].filter(([k]) => !alwaysKeep(k)).slice(0, 60).map(([k, why]) => (why ? `${k} · ${why}` : k)),
      members,
      seconds: Math.round((Date.now() - started) / 1000),
    };
  },
});
