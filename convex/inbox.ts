import { meetingEnd } from "./lib/meeting";
import { ConvexError, v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { env, internalQuery, query } from "./_generated/server";
import { internalMutation, mutation } from "./lib/functions";
import { requireUserId } from "./lib/auth";
import { buildDigest, digestDue } from "./lib/digest";
import { internal } from "./_generated/api";
import { companyKey, roleKey } from "./lib/company";
import { dropCss, inboxMessageV, isLinkedInMessage, jobFor, jobForEvent, needsNoAnswer, nextStatus, stageOf, stageV, type InboxMessage } from "./lib/inbox";
import { freezeSent } from "./jobs";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

/** Your private code for the Gmail script, made the first time you ask. */
export const token = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!profile) return null;
    if (profile.inboxToken) return profile.inboxToken;
    const token = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await ctx.db.patch("profiles", profile._id, { inboxToken: token });
    return token;
  },
});


/** Emails from the Gmail script: each one about a job in motion moves that job along. Others are dropped. */
export const ingest = internalMutation({
  args: { token: v.string(), messages: v.array(inboxMessageV) },
  handler: async (ctx, { token, messages }) => {
    const profile = await ctx.db.query("profiles").withIndex("by_inboxToken", (q) => q.eq("inboxToken", token)).unique();
    if (!profile) return { ok: false, moved: 0 };
    const userId = profile.userId;
    await ctx.db.patch("profiles", profile._id, { inboxAt: Date.now() });
    const jobs = (await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(500)).filter((j) =>
      ["applying", "applied", "screening", "interview", "offer"].includes(j.status),
    );
    let moved = 0;
    // Recruiting emails about a job you don't have yet, and LinkedIn messages, go to the AI to read.
    const unread: InboxMessage[] = [];
    for (const m of messages.slice(0, 100)) {
      const seen = await ctx.db.query("inboxSeen").withIndex("by_userId_and_messageId", (q) => q.eq("userId", userId).eq("messageId", m.id)).first();
      if (seen) continue;
      await ctx.db.insert("inboxSeen", { userId, messageId: m.id });
      const stage = stageOf(m);
      const linkedIn = isLinkedInMessage(m);
      const job = stage && !linkedIn ? jobFor(m, jobs) : null;
      if (!stage || !job) {
        if (stage || linkedIn) unread.push(m);
        continue;
      }
      const status = nextStatus(job.status, stage);
      const at = Date.parse(m.date) || Date.now();
      // An automatic confirmation counts as answered, so it never sits on Today waiting for a reply.
      const answered = needsNoAnswer(m) ? at : undefined;
      const meetingEndAt = meetingEnd(m.subject) ?? undefined;
      const patch = { lastEmail: { subject: m.subject.slice(0, 200), from: m.from.slice(0, 200), at, stage, repliedAt: answered }, updatedAt: Date.now(), ...(meetingEndAt ? { meetingEndAt } : {}) };
      await ctx.db.insert("jobEmails", { userId, jobId: job._id, from: m.from.slice(0, 200), subject: m.subject.slice(0, 200), snippet: m.snippet.slice(0, 1500), at, stage, messageId: m.id, repliedAt: answered });
      await ctx.db.patch("jobs", job._id, status ? { ...patch, status, appliedAt: status === "applied" && !job.appliedAt ? at : job.appliedAt } : patch);
      if (answered) await answerEarlier(ctx, job._id, at);
      if (status) {
        await freezeSent(ctx, job, status);
        job.status = status;
        moved++;
      }
    }
    if (unread.length) await ctx.scheduler.runAfter(0, internal.inboxReader.read, { userId, messages: unread.slice(0, 20) });
    return { ok: true, moved };
  },
});

/**
 * What the AI found in emails that matched no job: each is about a real role at a named company.
 * Joins the company's job when there is one (the same role, when it's named), otherwise adds the job.
 */
export const saveFromEmails = internalMutation({
  args: { userId: v.id("users"), items: v.array(v.object({ company: v.string(), title: v.string(), stage: stageV, message: inboxMessageV })) },
  handler: async (ctx, { userId, items }) => {
    const jobs = (await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(1000)).filter((j) => j.status !== "dismissed");
    let added = 0;
    for (const { company, title, stage, message: m } of items) {
      const key = companyKey(company);
      if (key.length < 2) continue;
      const at = Date.parse(m.date) || Date.now();
      const answered = needsNoAnswer(m) ? at : undefined;
      const lastEmail = { subject: m.subject.slice(0, 200), from: m.from.slice(0, 200), at, stage, repliedAt: answered };
      // "Axis" in an email and "Axis Communications" on the job are the same company.
      const same = jobs.filter((j) => sameCompany(companyKey(j.company), key)).sort((a, b) => b.updatedAt - a.updatedAt);
      const titled = title && same.find((j) => roleKey(j.company, j.title) === roleKey(company, title));
      // The email names the role its own way ("SDR India"): with one application in motion there, it's that one.
      const inMotion = same.filter((j) => ["applying", "applied", "screening", "interview", "offer"].includes(j.status));
      let job = titled || (!title ? same[0] : inMotion.length === 1 ? inMotion[0] : undefined);
      if (job) {
        const status = nextStatus(job.status, stage);
        const meetingEndAt = meetingEnd(m.subject) ?? undefined;
        await ctx.db.patch("jobs", job._id, { lastEmail, updatedAt: Date.now(), ...(meetingEndAt ? { meetingEndAt } : {}), ...(status ? { status, appliedAt: job.appliedAt ?? at } : {}) });
        if (status) await freezeSent(ctx, job, status);
      } else {
        const id = await ctx.db.insert("jobs", {
          userId,
          externalId: `email:${m.id}`,
          roleKey: roleKey(company, title),
          source: "email",
          url: `https://mail.google.com/mail/u/0/#all/${m.id}`,
          title: title || "Role not named yet",
          company: company.slice(0, 120),
          location: "",
          status: stage,
          appliedAt: at,
          lastEmail,
          outreach: [],
          updatedAt: Date.now(),
        });
        job = (await ctx.db.get("jobs", id))!;
        jobs.unshift(job);
        added++;
      }
      await ctx.db.insert("jobEmails", { userId, jobId: job._id, from: m.from.slice(0, 200), subject: m.subject.slice(0, 200), snippet: m.snippet.slice(0, 1500), at, stage, messageId: m.id, repliedAt: answered });
      if (answered) await answerEarlier(ctx, job._id, at);
    }
    return { added };
  },
});

const eventV = v.object({ id: v.string(), title: v.string(), start: v.string(), end: v.string(), description: v.string(), guests: v.array(v.string()), link: v.string() });

/**
 * Your calendar from yesterday to three weeks ahead, from the Gmail script. Meetings about a job you're
 * pursuing are kept and move that job to interview; the rest are dropped. A kept meeting that's gone was cancelled.
 */
export const calendar = internalMutation({
  args: { token: v.string(), events: v.array(eventV) },
  handler: async (ctx, { token, events }) => {
    const profile = await ctx.db.query("profiles").withIndex("by_inboxToken", (q) => q.eq("inboxToken", token)).unique();
    if (!profile) return { matched: 0 };
    const userId = profile.userId;
    const jobs = (await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(500)).filter((j) =>
      ["applying", "applied", "screening", "interview", "offer"].includes(j.status),
    );
    const kept = new Set<string>();
    for (const e of events.slice(0, 200)) {
      const job = jobForEvent(e, jobs);
      const start = Date.parse(e.start);
      if (!job || !start) continue;
      kept.add(e.id);
      const row = { jobId: job._id, title: e.title.slice(0, 200), start, end: Date.parse(e.end) || start + 3_600_000, link: e.link.slice(0, 500) };
      const old = await ctx.db.query("interviews").withIndex("by_userId_and_eventId", (q) => q.eq("userId", userId).eq("eventId", e.id)).unique();
      if (old) await ctx.db.patch("interviews", old._id, row);
      else await ctx.db.insert("interviews", { userId, eventId: e.id, ...row });
      const status = nextStatus(job.status, "interview");
      if (status) {
        await ctx.db.patch("jobs", job._id, { status, updatedAt: Date.now() });
        await freezeSent(ctx, job, status);
        job.status = status;
      }
    }
    // The script sends everything from yesterday on, so a kept meeting from then on that's missing now was cancelled.
    const from = Date.now() - 86_400_000;
    for (const old of await ctx.db.query("interviews").withIndex("by_userId_and_start", (q) => q.eq("userId", userId).gte("start", from)).take(200)) {
      if (!kept.has(old.eventId)) await ctx.db.delete("interviews", old._id);
    }
    return { matched: kept.size };
  },
});

/** Your interviews from today on, soonest first, with the job each one is for. */
export const upcoming = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const from = new Date().setHours(0, 0, 0, 0);
    const rows = await ctx.db.query("interviews").withIndex("by_userId_and_start", (q) => q.eq("userId", userId).gte("start", from)).take(20);
    return await Promise.all(rows.map(async (r) => ({ ...r, job: await ctx.db.get("jobs", r.jobId) })));
  },
});

/** One job's emails, newest first, for the Messages page. Empty when the job isn't yours. */
export const thread = query({
  args: { jobId: v.id("jobs") },
  handler: async (ctx, { jobId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const job = await ctx.db.get("jobs", jobId);
    if (!job || job.userId !== userId) return [];
    const emails = await ctx.db.query("jobEmails").withIndex("by_jobId_and_at", (q) => q.eq("jobId", jobId)).order("desc").take(50);
    return emails.map((e) => ({ ...e, snippet: dropCss(e.snippet) }));
  },
});

/** The morning summary for the Gmail script to email you, once a day from 9:00 in India. Null when not due or nothing to say. */
export const digest = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const profile = await ctx.db.query("profiles").withIndex("by_inboxToken", (q) => q.eq("inboxToken", token)).unique();
    const now = Date.now();
    if (!profile || !digestDue(profile.digestAt, now)) return null;
    const userId = profile.userId;
    const jobs = (await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(500)).filter((j) => j.status !== "dismissed");
    const dreams = await ctx.db.query("prospects").withIndex("by_userId_and_dream", (q) => q.eq("userId", userId).eq("dream", true)).take(80);
    const since = profile.digestAt ?? now - 86_400_000;
    const out = buildDigest({ jobs, dreams, run: profile.lastAutopilot ?? null, since, now, appUrl: (env.APP_URL ?? "https://jobpipe.in").replace(/\/$/, "") });
    // Marked even when there's nothing to say, so a quiet day isn't re-checked every hour.
    await ctx.db.patch("profiles", profile._id, { digestAt: now });
    return out;
  },
});

// ---------- Answering a recruiting email ----------

/** One of your emails, with its job and the earlier emails from the same company, checked as yours. */
export const emailForAction = internalQuery({
  args: { userId: v.id("users"), emailId: v.id("jobEmails") },
  handler: async (ctx, { userId, emailId }) => {
    const email = await ctx.db.get("jobEmails", emailId);
    if (!email || email.userId !== userId) return null;
    const job = await ctx.db.get("jobs", email.jobId);
    if (!job) return null;
    const earlier = (await ctx.db.query("jobEmails").withIndex("by_jobId_and_at", (q) => q.eq("jobId", job._id).lt("at", email.at)).order("desc").take(3)).map(
      (e) => ({ from: e.from, subject: e.subject, snippet: dropCss(e.snippet) }),
    );
    return { email: { ...email, snippet: dropCss(email.snippet) }, job, earlier };
  },
});

export const saveReply = internalMutation({
  args: { userId: v.id("users"), emailId: v.id("jobEmails"), reply: v.object({ subject: v.string(), text: v.string(), at: v.number() }) },
  handler: async (ctx, { userId, emailId, reply }) => {
    await mine(ctx, userId, emailId);
    await ctx.db.patch("jobEmails", emailId, { reply });
    return null;
  },
});

/** Keeps your edits to a drafted reply. */
export const editReply = mutation({
  args: { emailId: v.id("jobEmails"), subject: v.string(), text: v.string() },
  handler: async (ctx, { emailId, subject, text }) => {
    const userId = await requireUserId(ctx);
    await mine(ctx, userId, emailId);
    await ctx.db.patch("jobEmails", emailId, { reply: { subject: subject.slice(0, 300), text: text.slice(0, 5000), at: Date.now() } });
    return null;
  },
});

/** You answered it (or it needs no answer): it leaves Today's "people who wrote back". */
export const markReplied = mutation({
  args: { emailId: v.id("jobEmails"), replied: v.boolean() },
  handler: async (ctx, { emailId, replied }) => {
    const userId = await requireUserId(ctx);
    const email = await mine(ctx, userId, emailId);
    const repliedAt = replied ? Date.now() : undefined;
    await ctx.db.patch("jobEmails", emailId, { repliedAt });
    const job = await ctx.db.get("jobs", email.jobId);
    if (job?.lastEmail && job.lastEmail.at === email.at) await ctx.db.patch("jobs", job._id, { lastEmail: { ...job.lastEmail, repliedAt } });
    return null;
  },
});

async function mine(ctx: MutationCtx, userId: Id<"users">, emailId: Id<"jobEmails">) {
  const email = await ctx.db.get("jobEmails", emailId);
  if (!email || email.userId !== userId) throw new ConvexError("That email isn't here any more.");
  return email;
}

/** Two company keys name the same company: equal, or one is the other plus more words ("axis", "axiscommunications"). */
function sameCompany(a: string, b: string) {
  return a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
}

/**
 * A confirmation ("availability received", "interview booked") means you already answered what came before it,
 * often through a link rather than a reply, so earlier emails on that job stop waiting.
 */
async function answerEarlier(ctx: MutationCtx, jobId: Id<"jobs">, at: number) {
  const earlier = await ctx.db.query("jobEmails").withIndex("by_jobId_and_at", (q) => q.eq("jobId", jobId).lt("at", at)).order("desc").take(20);
  for (const e of earlier) if (!e.repliedAt) await ctx.db.patch("jobEmails", e._id, { repliedAt: at });
}

/** Applies the no-answer rule to emails saved before it existed, for everyone, a page at a time. */
export const backfillAnswered = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("jobEmails").paginate({ cursor: cursor ?? null, numItems: 200 });
    for (const e of page.page) {
      if (e.repliedAt || !needsNoAnswer(e)) continue;
      await ctx.db.patch("jobEmails", e._id, { repliedAt: e.at });
      await answerEarlier(ctx, e.jobId, e.at);
      // Today reads the job's latest email: once that one is answered, the job leaves "people who wrote back".
      const job = await ctx.db.get("jobs", e.jobId);
      if (job?.lastEmail && !job.lastEmail.repliedAt && job.lastEmail.at <= e.at) await ctx.db.patch("jobs", job._id, { lastEmail: { ...job.lastEmail, repliedAt: e.at } });
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.inbox.backfillAnswered, { cursor: page.continueCursor });
    return null;
  },
});
