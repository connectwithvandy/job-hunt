import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, env, internalAction, internalQuery, type QueryCtx } from "./_generated/server";
import { isInternalAccount } from "./lib/internalAccounts";
import { isOwnerEmail } from "./lib/auth";
import type { HealthFacts } from "./lib/health";
import type { NightFacts } from "./lib/nightStats";
import { lockAt, trialOver } from "./lib/trial";
import { aiLimit, FRESH_ALERTS_A_DAY, rateLimiter } from "./limits";
import { internalMutation, jobCounts } from "./lib/functions";

/** What one person let in has done, for the owner's admin page. */
type Usage = { accessId: Id<"access">; lastSeenAt?: number; setUp: boolean; jobs: number; scored: number; tailored: number; applied: number };

/**
 * Paying now from a real payment in the app. Free days (a LinkedIn post, a manual grant) also set paidUntil, so on
 * 7 Dec the owner's test account, 5 days for a post, read as a 4th paying member. Partner people aren't counted either.
 */
async function paidInApp(ctx: QueryCtx, row: Doc<"access">, now: number) {
  if ((row.paidUntil ?? 0) <= now || row.partner) return false;
  const payments = await ctx.db.query("payments").withIndex("by_userId", (q) => q.eq("userId", row.userId)).take(50);
  return payments.some((p) => p.status === "paid");
}

const STEPS = ["Let in", "Set up", "Searched", "Scored a job", "Tailored a CV", "Applied", "Paid"] as const;

/** The numbers for the health block in the owner's morning email. */
export const healthFacts = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, { now }): Promise<HealthFacts> => {
    // The people this morning's search started with (saved by agent.dailyRun), not a fresh count: people who join or
    // come back during the day weren't in it, and counting them made it look like the run missed them (1 Dec: "28 of 142").
    const last = await ctx.db.query("morningRuns").order("desc").first();
    const ids = last && now - last.at < 20 * 3_600_000 ? last.userIds : [];
    const runs = [];
    for (const id of ids) {
      const run = (await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", id)).unique())?.lastAutopilot;
      if (run && last && run.at >= last.at) runs.push(run);
    }
    const rows = (await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000)).filter((r) => !isOwnerEmail(r.email));
    const config = aiLimit();
    const { value } = await rateLimiter.getValue(ctx, "appAi", { config });
    const fresh = await rateLimiter.getValue(ctx, "freshAlert");
    // Partner-deal people have paid time but didn't pay in the app, so they don't count as paying.
    const unpaid = rows.filter((r) => (r.paidUntil ?? 0) <= now || r.partner);
    let paying = 0;
    for (const r of rows) if (await paidInApp(ctx, r, now)) paying++;
    // Only people meant to get it every day: paying, partner, or on JobPipe in the last 3 days. Quieter members get it
    // twice a week or weekly (alerts.candidates), so counting them made a working email look broken (30 Nov: "31 of 163").
    let dailyOf = 0;
    let dailySent = 0;
    for (const r of rows) {
      if (r.alertsOff) continue;
      const track = await ctx.db.query("tracks").withIndex("by_userId_and_key", (q) => q.eq("userId", r.userId)).first();
      if (!track) continue;
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", r.userId)).unique();
      // No search yet (joined after this morning's run) means no jobs to email: tomorrow's run picks them up (1 Dec: 26 people).
      if (!profile?.lastAutopilot) continue;
      const covered = (r.paidUntil ?? 0) > now || (r.partner?.until ?? 0) > now;
      if (!covered) {
        const seen = profile.lastSeenAt;
        if (!seen || now - seen > 3 * 86_400_000) continue;
      }
      dailyOf++;
      if (r.alertsAt && now - r.alertsAt < 26 * 3_600_000) dailySent++;
    }
    return {
      people: ids.length,
      runs,
      letIn: rows.length,
      paying,
      trialOver: rows.filter((r) => trialOver(r, now)).length,
      lockingSoon: unpaid.filter((r) => {
        const at = lockAt(r);
        return !!at && at > now && at <= now + 3 * 86_400_000;
      }).length,
      aiUsed: Math.max(0, Math.round(config.rate - value)),
      aiLimit: config.rate,
      freshSent: Math.max(0, Math.round(FRESH_ALERTS_A_DAY - fresh.value)),
      dailySent,
      dailyOf,
    };
  },
});

/** How far each person let in has got, step by step, and what each one has done. Reads one small totals row per person. */
export const funnelData = internalQuery({
  args: { userId: v.id("users"), now: v.number() },
  handler: async (ctx, { userId, now }) => {
    const me = await ctx.db.get("users", userId);
    if (!isOwnerEmail(me?.email)) throw new ConvexError("Only the owner can see this.");
    const people = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(2000);
    const counts = Object.fromEntries(STEPS.map((s) => [s, 0])) as Record<(typeof STEPS)[number], number>;
    const usage: Usage[] = [];
    const owners = (env.OWNER_EMAILS ?? "").split(",").map((x) => x.trim());
    for (const p of people) {
      // The owner and her test accounts aren't members: leave them out of every number.
      if (p.internal || isInternalAccount(p.email, owners)) continue;
      counts["Let in"]++;
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", p.userId)).unique();
      if (profile?.onboarded) counts["Set up"]++;
      const t = await ctx.db.query("usageTotals").withIndex("by_userId", (q) => q.eq("userId", p.userId)).unique();
      const jobs = t?.jobs ?? 0;
      const scored = t?.scored ?? 0;
      const tailored = t?.tailored ?? 0;
      const applied = t?.applied ?? 0;
      if (jobs) counts["Searched"]++;
      if (scored) counts["Scored a job"]++;
      if (tailored) counts["Tailored a CV"]++;
      if (applied) counts["Applied"]++;
      // Partner-deal people and free days don't count: only a real payment.
      if (await paidInApp(ctx, p, now)) counts["Paid"]++;
      usage.push({ accessId: p._id, lastSeenAt: profile?.lastSeenAt, setUp: !!profile?.onboarded, jobs, scored, tailored, applied });
    }
    return { steps: STEPS.map((step) => ({ step, people: counts[step] })), usage, now };
  },
});

export const funnel = action({
  args: {},
  handler: async (ctx): Promise<{ steps: { step: string; people: number }[]; usage: Usage[]; now: number }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    return await ctx.runQuery(internal.stats.funnelData, { userId, now: Date.now() });
  },
});

// ---------- Nightly recount ----------
// The totals are kept up to date as jobs change; this recounts from scratch each night so any slip is gone by morning.

const PAGE = 200;

/** Counts one page of a person's jobs and carries the running sum on; the last page saves the totals. */
export const recountPerson = internalMutation({
  args: {
    userId: v.id("users"),
    cursor: v.union(v.string(), v.null()),
    sum: v.object({ jobs: v.number(), scored: v.number(), tailored: v.number(), applied: v.number() }),
  },
  returns: v.null(),
  handler: async (ctx, { userId, cursor, sum }) => {
    const page = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).paginate({ cursor, numItems: PAGE });
    const next = { ...sum };
    for (const j of page.page) {
      const c = jobCounts(j);
      next.jobs += c.jobs;
      next.scored += c.scored;
      next.tailored += c.tailored;
      next.applied += c.applied;
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.stats.recountPerson, { userId, cursor: page.continueCursor, sum: next });
      return null;
    }
    const row = await ctx.db.query("usageTotals").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (row) await ctx.db.patch("usageTotals", row._id, { ...next, countedAt: Date.now() });
    else await ctx.db.insert("usageTotals", { userId, ...next, countedAt: Date.now() });
    return null;
  },
});

/** Everyone let in, or with seenSince only those who opened the app since then. */
export const peopleToCount = internalQuery({
  args: { seenSince: v.optional(v.number()) },
  returns: v.array(v.id("users")),
  handler: async (ctx, { seenSince }) => {
    const all = (await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(2000)).map((a) => a.userId);
    if (seenSince === undefined) return all;
    const out: Id<"users">[] = [];
    for (const userId of all) {
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
      if ((profile?.lastSeenAt ?? 0) >= seenSince) out.push(userId);
    }
    return out;
  },
});

/**
 * Starts a recount. Each person's count runs on its own, so no single step reads too much. Nightly it recounts only
 * people seen in the last 2 days, and everyone once a week (Sunday 3:00 IST): recounting every job of every member
 * each night was 1.7 GB of reads in 8 days (7 Dec), and the totals are kept up to date as jobs change anyway.
 */
export const recountAll = internalAction({
  args: { everyone: v.optional(v.boolean()) },
  returns: v.string(),
  handler: async (ctx, { everyone }): Promise<string> => {
    // The cron runs 21:30 UTC; Saturday UTC is Sunday morning in India.
    const full = everyone ?? new Date().getUTCDay() === 6;
    const people: Id<"users">[] = await ctx.runQuery(internal.stats.peopleToCount, full ? {} : { seenSince: Date.now() - 2 * DAY_MS });
    // Spread out a little so a big night doesn't all land at once.
    for (const [i, userId] of people.entries()) {
      await ctx.scheduler.runAfter(i * 200, internal.stats.recountPerson, { userId, cursor: null, sum: { jobs: 0, scored: 0, tailored: 0, applied: 0 } });
    }
    return `Recounting ${people.length} people.`;
  },
});

// ---------- Night email numbers ----------

const DAY_MS = 86_400_000;

/** The night email's numbers: joins, use, actions, practice, payments. Leaves out the owner and her test accounts. */
export const nightFacts = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, { now }): Promise<NightFacts> => {
    const owners = (env.OWNER_EMAILS ?? "").split(",").map((x) => x.trim());
    const isMember = (p: Doc<"access">) => !p.internal && !isInternalAccount(p.email, owners);
    const approved = (await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(2000)).filter(isMember);
    const waiting = (await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", false)).take(2000)).filter(isMember);
    const internalUsers = new Set<string>();
    for (const p of await ctx.db.query("access").take(4000)) if (!isMember(p)) internalUsers.add(p.userId);
    const totals = { jobs: 0, scored: 0, tailored: 0, applied: 0 };
    let setUp = 0;
    let activeToday = 0;
    let activeWeek = 0;
    for (const p of approved) {
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", p.userId)).unique();
      if (profile?.onboarded) setUp++;
      const seen = profile?.lastSeenAt ?? 0;
      if (now - seen < DAY_MS) activeToday++;
      if (now - seen < 7 * DAY_MS) activeWeek++;
      const t = await ctx.db.query("usageTotals").withIndex("by_userId", (q) => q.eq("userId", p.userId)).unique();
      totals.jobs += t?.jobs ?? 0;
      totals.scored += t?.scored ?? 0;
      totals.tailored += t?.tailored ?? 0;
      totals.applied += t?.applied ?? 0;
    }
    const last = await ctx.db.query("nightTotals").order("desc").first();
    const practice = (await ctx.db.query("chats").withIndex("by_practiceAt", (q) => q.gte("practiceAt", now - DAY_MS)).take(1000)).filter((c) => !internalUsers.has(c.userId)).length;
    const paid = [
      ...(await ctx.db.query("payments").withIndex("by_status_and_founding", (q) => q.eq("status", "paid").eq("founding", true)).take(1000)),
      ...(await ctx.db.query("payments").withIndex("by_status_and_founding", (q) => q.eq("status", "paid").eq("founding", false)).take(1000)),
    ].filter((p) => !internalUsers.has(p.userId));
    const today = paid.filter((p) => now - (p.paidAt ?? 0) < DAY_MS);
    let payingNow = 0;
    for (const p of approved) if (await paidInApp(ctx, p, now)) payingNow++;
    const sum = (list: Doc<"payments">[]) => ({ count: list.length, paise: list.reduce((n, p) => n + p.amount, 0) });
    return {
      signedUp: [...approved, ...waiting].filter((p) => now - p._creationTime < DAY_MS).length,
      letInToday: approved.filter((p) => now - (p.decidedAt ?? 0) < DAY_MS).length,
      letIn: approved.length,
      setUp,
      activeToday,
      activeWeek,
      totals,
      before: last ? { jobs: last.jobs, scored: last.scored, tailored: last.tailored, applied: last.applied } : null,
      practice,
      paidToday: sum(today),
      paidAll: sum(paid),
      payingNow,
      partnerNow: approved.filter((p) => (p.partner?.until ?? 0) > now).length,
    };
  },
});

/** Saves tonight's totals, so tomorrow night's email can show the change. Keeps 60 nights. */
export const saveNightTotals = internalMutation({
  args: { jobs: v.number(), scored: v.number(), tailored: v.number(), applied: v.number() },
  returns: v.null(),
  handler: async (ctx, totals) => {
    await ctx.db.insert("nightTotals", totals);
    for (const old of (await ctx.db.query("nightTotals").order("desc").take(70)).slice(60)) await ctx.db.delete("nightTotals", old._id);
    return null;
  },
});
