// A personal check-in from the founder two days before someone's free week ends: what JobPipe did for them, and how to keep going.
// On day 7, anyone set up who hasn't paid gets 3 extra days and a note saying so. On day 10 the AI tools stop, and they hear why.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { emailOn, sendEmail, trialEmail, trialEndedEmail, trialExtendedEmail } from "./lib/email";
import { isOwnerEmail } from "./lib/auth";
import { bestOf } from "./lib/bestJob";
import { priceOf } from "./lib/plans";
import { checkInDue, EXTRA_DAYS, extensionDue, lockAt, trialEnd, trialOver } from "./lib/trial";
import { foundingFor } from "./payments";

const statsV = v.object({ found: v.number(), strong: v.number(), cvs: v.number(), applied: v.number(), interviews: v.number() });

/** The one job the email puts in front of them: their best open, untailored, really scored job. */
const bestV = v.optional(v.object({ id: v.string(), title: v.string(), company: v.string(), score: v.number(), reason: v.string() }));



/**
 * 29 Nov: trial emails gave totals ("1,055 jobs found, 2 strong") but never a job to act on, and 2 of 19 active trial
 * members had tailored a CV. Paying members, who mostly have, tailor from a named best match.
 */

/** Everyone due a check-in today. Only the access rows: their jobs are read one person at a time in `details`. */
export const due = internalQuery({
  args: { now: v.number() },
  returns: v.array(v.object({ accessId: v.id("access"), userId: v.id("users"), email: v.string(), name: v.optional(v.string()), endsAt: v.number() })),
  handler: async (ctx, { now }) => {
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out = [];
    for (const row of rows) {
      const end = trialEnd(row);
      if (!end || row.trialNoteAt || !row.email || isOwnerEmail(row.email)) continue;
      if ((row.paidUntil ?? 0) > now || !checkInDue(end, now)) continue;
      out.push({ accessId: row._id, userId: row.userId, email: row.email, name: row.name, endsAt: end });
    }
    return out;
  },
});

/**
 * One person's week for the trial emails: what JobPipe did, their best job, and their prices.
 * 4 Dec: reading every due person's jobs in one query went over Convex's 16 MB read limit, so no trial email went out on 3 or 4 Dec.
 */
export const details = internalQuery({
  args: { userId: v.id("users") },
  returns: v.object({ month: v.number(), pass: v.number(), stats: statsV, best: bestV, tailored: v.boolean() }),
  handler: async (ctx, { userId }) => {
    const jobs = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).take(3000);
    const best = (j: (typeof jobs)[number]) => Math.max(0, ...(j.scores ?? []).map((s) => s.score));
    const cvs = jobs.filter((j) => j.hasPack || j.pack).length;
    const stats = {
      found: jobs.length,
      strong: jobs.filter((j) => best(j) >= 75).length,
      cvs,
      applied: jobs.filter((j) => ["applied", "screening", "interview", "offer", "rejected"].includes(j.status)).length,
      interviews: jobs.filter((j) => j.status === "interview" || j.status === "offer").length,
    };
    const founding = await foundingFor(ctx, userId);
    // The free plan keeps one tailored CV; someone who never used it is told which job to spend it on.
    return { month: priceOf("month", founding).rupees, pass: priceOf("pass", founding).rupees, stats, best: bestOf(jobs), tailored: cvs > 0 };
  },
});

export const markSent = internalMutation({
  args: { accessId: v.id("access") },
  returns: v.null(),
  handler: async (ctx, { accessId }) => {
    await ctx.db.patch("access", accessId, { trialNoteAt: Date.now() });
    return null;
  },
});

/** People set up whose first week just ended, who haven't paid and haven't had the extra days. */
export const extensionsDue = internalQuery({
  args: { now: v.number() },
  returns: v.array(v.object({ accessId: v.id("access"), userId: v.id("users"), email: v.string(), name: v.optional(v.string()) })),
  handler: async (ctx, { now }) => {
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out = [];
    for (const row of rows) {
      const end = trialEnd(row);
      if (!end || row.trialExtendedAt || !row.email || isOwnerEmail(row.email)) continue;
      if ((row.paidUntil ?? 0) > now || !extensionDue(end, now)) continue;
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      if (!profile?.onboarded) continue;
      out.push({ accessId: row._id, userId: row.userId, email: row.email, name: row.name });
    }
    return out;
  },
});

/** People set up whose trial just ran out, who haven't paid and haven't been told. */
export const endedDue = internalQuery({
  args: { now: v.number() },
  returns: v.array(v.object({ accessId: v.id("access"), userId: v.id("users"), email: v.string(), name: v.optional(v.string()) })),
  handler: async (ctx, { now }) => {
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out = [];
    for (const row of rows) {
      if (row.trialEndedNoteAt || !row.email || isOwnerEmail(row.email) || !trialOver(row, now)) continue;
      if (now > lockAt(row)! + EXTRA_DAYS * 86_400_000) continue;
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      if (!profile?.onboarded) continue;
      out.push({ accessId: row._id, userId: row.userId, email: row.email, name: row.name });
    }
    return out;
  },
});

export const markEnded = internalMutation({
  args: { accessId: v.id("access") },
  returns: v.null(),
  handler: async (ctx, { accessId }) => {
    await ctx.db.patch("access", accessId, { trialEndedNoteAt: Date.now() });
    return null;
  },
});

export const markExtended = internalMutation({
  args: { accessId: v.id("access") },
  returns: v.null(),
  handler: async (ctx, { accessId }) => {
    await ctx.db.patch("access", accessId, { trialExtendedAt: Date.now() });
    return null;
  },
});

export const sendCheckIns = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!emailOn()) return null;
    const people = await ctx.runQuery(internal.trial.due, { now: Date.now() });
    for (const p of people) {
      try {
        const d = await ctx.runQuery(internal.trial.details, { userId: p.userId });
        await sendEmail({ to: p.email, ...trialEmail({ ...p, ...d }) });
        await ctx.runMutation(internal.trial.markSent, { accessId: p.accessId });
      } catch (err) {
        // One bad address doesn't stop the rest; it is tried again tomorrow.
        console.warn("Trial check-in failed for", p.email, String(err));
      }
    }
    const extended = await ctx.runQuery(internal.trial.extensionsDue, { now: Date.now() });
    for (const p of extended) {
      try {
        const d = await ctx.runQuery(internal.trial.details, { userId: p.userId });
        await sendEmail({ to: p.email, ...trialExtendedEmail({ ...p, ...d }) });
        await ctx.runMutation(internal.trial.markExtended, { accessId: p.accessId });
      } catch (err) {
        console.warn("Extra days email failed for", p.email, String(err));
      }
    }
    const ended = await ctx.runQuery(internal.trial.endedDue, { now: Date.now() });
    for (const p of ended) {
      try {
        const d = await ctx.runQuery(internal.trial.details, { userId: p.userId });
        await sendEmail({ to: p.email, ...trialEndedEmail({ ...p, ...d }) });
        await ctx.runMutation(internal.trial.markEnded, { accessId: p.accessId });
      } catch (err) {
        console.warn("Trial ended email failed for", p.email, String(err));
      }
    }
    return null;
  },
});
