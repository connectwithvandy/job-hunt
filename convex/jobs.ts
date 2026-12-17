import { ConvexError, v } from "convex/values";
import { hiddenByPrefs } from "./lib/jobPrefs";
import { internal } from "./_generated/api";
import { internalAction, internalQuery, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { internalMutation, mutation } from "./lib/functions";
import type { Doc, Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { requireUserId } from "./lib/auth";
import { withChats } from "./lib/chats";
import { AGGREGATORS, cleanCompany, companyKey, hiringFor, junkCompany, referralRank, roleKey } from "./lib/company";
import { unverifiedNumbers } from "./lib/facts";
import { fitTwoPages as fitLength } from "./lib/cvLength";
import { noteBoard } from "./careers";
import { outcomeOf } from "./lib/outcomes";
import { SKIP_BELOW, TAILOR_FROM } from "./lib/posting";
import { cvSenior, cvWords, isLender, quickFit, quickFitParts, strongCompany } from "./lib/quickFit";
import { readWorkModes } from "./lib/defaults";
import { backOffice, offTarget, shopFloor } from "./lib/salesRoles";
import { briefV, followUpV, hiringContactV, jobFields, liveCheckV, resumeV, jobStatusV, outreachStatusV, outreachV, packV, prepV, callScriptV, researchV, scoreV } from "./lib/validators";
import { dropCss } from "./lib/inbox";

async function ownJob(ctx: QueryCtx, userId: Id<"users">, jobId: Id<"jobs">) {
  const job = await ctx.db.get("jobs", jobId);
  if (!job || job.userId !== userId) throw new ConvexError("Job not found.");
  return job;
}

type Details = Partial<Pick<Doc<"jobDetails">, "description" | "pack" | "research" | "prep" | "callScript" | "sent" | "scoreNotes" | "brief">>;
type Score = NonNullable<Doc<"jobs">["scores"]>[number];
type Brief = NonNullable<Doc<"jobs">["brief"]>;

async function detailsOf(ctx: QueryCtx, jobId: Id<"jobs">) {
  return await ctx.db.query("jobDetails").withIndex("by_jobId", (q) => q.eq("jobId", jobId)).unique();
}

/** Lists show two lines of a score's reason, so the job keeps about that much. */
const SHORT_REASON = 200;
const shortReason = (reason: string) => (reason.length > SHORT_REASON ? `${reason.slice(0, SHORT_REASON - 1).trimEnd()}…` : reason);

/** The light scores and brief a job keeps; the full text goes to jobDetails. */
function slimScores(scores: Score[]) {
  return scores.map((s) => ({ trackKey: s.trackKey, score: s.score, reason: shortReason(s.reason), gaps: [] }));
}
const slimBrief = (brief: Brief): Brief => ({ whatTheyWant: "", watchOuts: "", blocker: brief.blocker });

/** Whether a job still carries a full fit write-up that belongs in jobDetails. */
const heavyFit = (job: Doc<"jobs">) =>
  (job.scores ?? []).some((s) => s.gaps.length || s.reason.length > SHORT_REASON) || !!(job.brief?.whatTheyWant || job.brief?.watchOuts);

/** A job with its heavy parts filled in, whether they're still on the job or already in jobDetails. */
async function withDetails(ctx: QueryCtx, job: Doc<"jobs">): Promise<Doc<"jobs"> & Pick<Details, "sent" | "callScript"> & { applyForm?: Doc<"jobDetails">["applyForm"]; interviewAnswers?: Doc<"jobDetails">["interviewAnswers"]; referralNotes?: Doc<"jobDetails">["referralNotes"] }> {
  const d = await detailsOf(ctx, job._id);
  if (!d) return job;
  const scores = job.scores?.map((s) => {
    const note = d.scoreNotes?.find((n) => n.trackKey === s.trackKey);
    return note ? { ...s, reason: note.reason, gaps: note.gaps } : s;
  });
  return {
    ...job,
    description: d.description ?? job.description,
    pack: d.pack ?? job.pack,
    research: d.research ?? job.research,
    prep: d.prep ?? job.prep,
    callScript: d.callScript,
    sent: d.sent,
    scores,
    brief: d.brief ?? job.brief,
    applyForm: d.applyForm,
    interviewAnswers: d.interviewAnswers,
    referralNotes: d.referralNotes,
  };
}

/** The first time a job moves to applied or later, keeps a copy of the CV and cover letter that went out. */
export async function freezeSent(ctx: MutationCtx, job: Doc<"jobs">, status: string) {
  if (!["applied", "screening", "interview", "offer"].includes(status)) return;
  const d = await detailsOf(ctx, job._id);
  const pack = d?.pack ?? job.pack;
  if (!pack || d?.sent) return;
  await saveDetails(ctx, job, { sent: { at: Date.now(), resume: pack.resume, coverLetter: pack.coverLetter } });
  await ctx.db.patch("jobs", job._id, { hasSent: true });
}

const defined = (o: Details) => Object.fromEntries(Object.entries(o).filter(([, val]) => val !== undefined)) as Details;

/** Saves heavy parts to jobDetails, moving any still on the job there too, so the job itself stays light. */
async function saveDetails(ctx: MutationCtx, job: Doc<"jobs">, fields: Details) {
  const d = await detailsOf(ctx, job._id);
  const fit = heavyFit(job);
  const onJob = defined({
    description: job.description,
    pack: job.pack,
    research: job.research,
    prep: job.prep,
    ...(fit ? { scoreNotes: job.scores?.map(({ trackKey, reason, gaps }) => ({ trackKey, reason, gaps })), brief: job.brief } : {}),
  });
  const next = { ...onJob, ...defined(fields) };
  if (d) await ctx.db.patch("jobDetails", d._id, next);
  else if (Object.keys(next).length) await ctx.db.insert("jobDetails", { jobId: job._id, userId: job.userId, ...next });
  const hasPack = !!(next.pack ?? d?.pack);
  if (Object.keys(onJob).length || hasPack !== !!job.hasPack) {
    await ctx.db.patch("jobs", job._id, {
      description: undefined,
      pack: undefined,
      research: undefined,
      prep: undefined,
      hasPack,
      ...(fit ? { scores: job.scores && slimScores(job.scores), brief: job.brief && slimBrief(job.brief) } : {}),
    });
  }
}

/** Connections whose company matches: same name, or one name is the other plus a suffix like "Scientific". */
export async function contactsAt(ctx: QueryCtx, userId: Id<"users">, company: string) {
  const key = companyKey(company);
  if (key.length < 2) return [];
  const found = new Map<string, Doc<"contacts">>();
  const longer =
    key.length >= 5
      ? ctx.db.query("contacts").withIndex("by_userId_and_companyKey", (q) =>
          q.eq("userId", userId).gte("companyKey", key).lt("companyKey", key + "￿"),
        )
      : ctx.db.query("contacts").withIndex("by_userId_and_companyKey", (q) => q.eq("userId", userId).eq("companyKey", key));
  for (const c of await longer.take(60)) if (!c.left) found.set(c._id, c);
  // Contacts filed under a shorter name ("Google" for "Google Customer Solutions"). Only whole-word prefixes:
  // one lookup per letter ran up to ~20 lookups a company and timed out the referrals page (4 Nov).
  const words = company.trim().split(/\s+/);
  const prefixes = new Set(words.slice(1).map((_, i) => companyKey(words.slice(0, i + 1).join(" "))));
  for (const prefix of prefixes) {
    if (prefix.length < 6 || prefix.length >= key.length) continue;
    for (const c of await ctx.db
      .query("contacts")
      .withIndex("by_userId_and_companyKey", (q) => q.eq("userId", userId).eq("companyKey", prefix))
      .take(20)) {
      if (!c.left) found.set(c._id, c);
    }
  }
  return [...found.values()].sort((a, b) => referralRank(b.position) - referralRank(a.position));
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    // Room for a long search across several roles; older roles past this drop off the list.
    const recent = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(1000);
    // Jobs in motion always load, however old: past the newest 1,000 they vanished from Applications, Messages and
    // Today (19 Nov: a Rippling Sr Manager interview went missing). A few small indexed reads per status.
    const seen = new Set(recent.map((j) => j._id));
    const moving = [];
    for (const status of ["applying", "applied", "screening", "interview", "offer"] as const) {
      const rows = await ctx.db.query("jobs").withIndex("by_userId_and_status", (q) => q.eq("userId", userId).eq("status", status)).take(200);
      moving.push(...rows.filter((j) => !seen.has(j._id)));
    }
    const jobs = [...recent, ...moving];
    // Job preferences from Profile hide new jobs you said no to; anything you've already acted on stays.
    const prefs = await ctx.db.query("jobPrefs").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    // Jobs not moved to jobDetails yet still carry their heavy parts; leave them out of the list.
    // Lists show two lines of the score reason and only check the brief for a blocker; the job page loads the rest.
    // Sending all of it made the list close to 2 MB for 900 jobs and held Today up for seconds.
    // Job boards' reposts saved before 13 Nov stay out of the list unless you've acted on one.
    return jobs.filter((j) => j.status !== "new" || (!AGGREGATORS.test(j.company) && !hiddenByPrefs(j, prefs))).map((j) => ({
      ...j,
      // Jobs saved before a cleanup rule existed still show a tidy name (22 Nov: "Razorpaysoftwareprivatelimited").
      company: cleanCompany(j.company) || "Company not named",
      description: undefined,
      pack: undefined,
      research: undefined,
      prep: undefined,
      hasPack: !!j.hasPack || !!j.pack,
      scores: j.scores?.map((s) => ({ ...s, reason: s.reason.slice(0, 240), gaps: [] })),
      brief: j.brief ? { whatTheyWant: "", watchOuts: "", blocker: j.brief.blocker } : undefined,
    }));
  },
});

export const get = query({
  args: { jobId: v.id("jobs") },
  handler: async (ctx, { jobId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const job = await ctx.db.get("jobs", jobId);
    if (!job || job.userId !== userId) return null;
    const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    const people = await withChats(ctx, userId, await contactsAt(ctx, userId, job.company), profile?.chatsAt ?? 0);
    // How long the role has been on the company's careers board, and how often it was put back up.
    const seen = await ctx.db.query("roleSightings").withIndex("by_key", (q) => q.eq("key", job.roleKey ?? roleKey(job.company, job.title))).first();
    const sighting = seen ? { firstSeen: seen.firstSeen, reposts: seen.reposts } : null;
    const emails = (await ctx.db.query("jobEmails").withIndex("by_jobId_and_at", (q) => q.eq("jobId", jobId)).order("desc").take(50)).map((e) => ({ ...e, snippet: dropCss(e.snippet) }));
    const interviews = await ctx.db.query("interviews").withIndex("by_jobId_and_start", (q) => q.eq("jobId", jobId)).order("desc").take(10);
    const detailed = await withDetails(ctx, job);
    return { job: { ...detailed, company: cleanCompany(detailed.company) || "Company not named" }, people, sighting, emails, interviews };
  },
});

/**
 * Up to 2 other open jobs to score next, best first guess first (7 Dec: 100 of 136 new members scored one job and
 * never came back, with 2 of their 3 free scores a day unused). Reads at most 25 rows.
 */
export const nextToScore = query({
  args: { jobId: v.id("jobs") },
  returns: v.array(v.object({ _id: v.id("jobs"), title: v.string(), company: v.string() })),
  handler: async (ctx, { jobId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const rows = await ctx.db
      .query("jobs")
      .withIndex("by_userId_and_status_and_quickFit", (q) => q.eq("userId", userId).eq("status", "new"))
      .order("desc")
      .take(25);
    return rows
      .filter((j) => j._id !== jobId && !j.scores?.length && j.liveCheck?.state !== "closed")
      .slice(0, 2)
      .map((j) => ({ _id: j._id, title: j.title, company: cleanCompany(j.company) || "Company not named" }));
  },
});

/**
 * Strong matches still waiting for a tailored CV, for the "tailor the other ones" card a free-plan member sees after
 * using their one free CV (master list step 5, 17 Dec 2026). Shown only to free-plan members on a job with a CV, and
 * reads at most 60 small rows through an index, so it adds no real cost.
 */
export const strongWaiting = query({
  args: { jobId: v.id("jobs") },
  returns: v.object({ count: v.number(), top: v.array(v.object({ _id: v.id("jobs"), title: v.string(), company: v.string(), score: v.number() })) }),
  handler: async (ctx, { jobId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { count: 0, top: [] };
    const rows = await ctx.db
      .query("jobs")
      .withIndex("by_userId_and_status_and_quickFit", (q) => q.eq("userId", userId).eq("status", "new"))
      .order("desc")
      .take(60);
    const strong = rows
      .filter((j) => j._id !== jobId && !j.pack && j.liveCheck?.state !== "closed")
      .map((j) => ({ _id: j._id, title: j.title, company: cleanCompany(j.company) || "Company not named", score: Math.max(0, ...(j.scores ?? []).map((s) => s.score)) }))
      .filter((j) => j.score >= TAILOR_FROM)
      .sort((a, b) => b.score - a.score);
    return { count: strong.length, top: strong.slice(0, 2) };
  },
});

export const setStatus = mutation({
  args: { jobId: v.id("jobs"), status: jobStatusV },
  handler: async (ctx, { jobId, status }) => {
    const userId = await requireUserId(ctx);
    const job = await ownJob(ctx, userId, jobId);
    await ctx.db.patch("jobs", jobId, {
      status,
      appliedAt: status === "applied" && !job.appliedAt ? Date.now() : job.appliedAt,
      updatedAt: Date.now(),
      statusSetAt: Date.now(),
    });
    await freezeSent(ctx, job, status);
    return null;
  },
});

/** Stars or unstars a job. */
export const setFavorite = mutation({
  args: { jobId: v.id("jobs"), favorite: v.boolean() },
  handler: async (ctx, { jobId, favorite }) => {
    const userId = await requireUserId(ctx);
    await ownJob(ctx, userId, jobId);
    await ctx.db.patch("jobs", jobId, { favorite: favorite || undefined });
    return null;
  },
});

/** Don't ask this connection about this job. */
export const skipContact = mutation({
  args: { jobId: v.id("jobs"), contactId: v.id("contacts") },
  handler: async (ctx, { jobId, contactId }) => {
    const userId = await requireUserId(ctx);
    const job = await ownJob(ctx, userId, jobId);
    const skipped = job.skipped ?? [];
    if (!skipped.includes(contactId)) await ctx.db.patch("jobs", jobId, { skipped: [...skipped, contactId].slice(-50) });
    return null;
  },
});

/** Moves several jobs at once, e.g. marking a batch "Not for me". */
export const setStatusMany = mutation({
  args: { jobIds: v.array(v.id("jobs")), status: jobStatusV },
  handler: async (ctx, { jobIds, status }) => {
    const userId = await requireUserId(ctx);
    if (jobIds.length > 200) throw new ConvexError("Pick up to 200 jobs at a time.");
    for (const jobId of jobIds) {
      await ownJob(ctx, userId, jobId);
      await ctx.db.patch("jobs", jobId, { status, updatedAt: Date.now(), statusSetAt: Date.now() });
    }
    return null;
  },
});

export const saveCoverLetter = mutation({
  args: { jobId: v.id("jobs"), text: v.string() },
  handler: async (ctx, { jobId, text }) => {
    const userId = await requireUserId(ctx);
    const job = await withDetails(ctx, await ownJob(ctx, userId, jobId));
    if (!job.pack) throw new ConvexError("Tailor the CV first.");
    await saveDetails(ctx, job, { pack: { ...job.pack, coverLetter: text } });
    await ctx.db.patch("jobs", jobId, { updatedAt: Date.now() });
    return null;
  },
});

/** Saves your edits to the tailored CV, and re-checks its numbers against all your master CVs. */
export const saveTailoredResume = mutation({
  args: { jobId: v.id("jobs"), resume: resumeV },
  handler: async (ctx, { jobId, resume }) => {
    const userId = await requireUserId(ctx);
    const job = await withDetails(ctx, await ownJob(ctx, userId, jobId));
    if (!job.pack) throw new ConvexError("Write the CV first.");
    const p = job.pack;
    const unverified = await checkNumbers(ctx, userId, p, resume);
    // The first edit keeps JobPipe's version, so Undo can always go back to it.
    await saveDetails(ctx, job, { pack: { ...p, resume, unverified, written: p.written ?? p.resume } });
    await ctx.db.patch("jobs", jobId, { updatedAt: Date.now() });
    return unverified;
  },
});

/**
 * Your choice, from the tailored CV page: fits this job's copy on two pages by leaving out the side items least
 * related to the job (lib/cvLength.ts). Nothing is reworded and the master CV is untouched; "Undo my edits" brings it all back.
 */
export const fitTwoPages = mutation({
  args: { jobId: v.id("jobs") },
  handler: async (ctx, { jobId }) => {
    const userId = await requireUserId(ctx);
    const job = await withDetails(ctx, await ownJob(ctx, userId, jobId));
    const p = job.pack;
    if (!p || p.letterOnly) throw new ConvexError("Write the tailored CV first.");
    const out = fitLength(p.resume, `${job.title}\n${job.description ?? ""}`);
    if (!out.left.length) return { left: [], pages: out.pages };
    await saveDetails(ctx, job, { pack: { ...p, resume: out.resume, written: p.written ?? p.resume, shortened: [...(p.shortened ?? []), ...out.left] } });
    await ctx.db.patch("jobs", jobId, { updatedAt: Date.now() });
    return { left: out.left, pages: out.pages };
  },
});

/** Puts back the tailored CV as JobPipe wrote it, dropping your edits. */
export const restoreTailoredResume = mutation({
  args: { jobId: v.id("jobs") },
  handler: async (ctx, { jobId }) => {
    const userId = await requireUserId(ctx);
    const job = await withDetails(ctx, await ownJob(ctx, userId, jobId));
    const p = job.pack;
    if (!p?.written) throw new ConvexError("There are no edits to undo.");
    const unverified = await checkNumbers(ctx, userId, p, p.written);
    // What "Fit it on two pages" left out comes back too.
    const { written, ...rest } = p;
    await saveDetails(ctx, job, { pack: { ...rest, shortened: undefined, resume: written, unverified } });
    await ctx.db.patch("jobs", jobId, { updatedAt: Date.now() });
    return null;
  },
});

/** Numbers in the CV and messages that none of your master CVs or answers contain. */
async function checkNumbers(ctx: MutationCtx, userId: Id<"users">, p: NonNullable<Doc<"jobs">["pack"]>, resume: Doc<"resumes">["resume"]) {
  const masters = await ctx.db.query("resumes").withIndex("by_userId", (q) => q.eq("userId", userId)).take(20);
  const texts = [resume.headline, resume.summary, ...resume.experience.flatMap((e) => e.bullets), p.coverLetter, p.directNote ?? "", p.email ?? ""];
  const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
  const facts = (profile?.facts ?? []).map((f) => f.answer);
  return unverifiedNumbers(masters.map((m) => m.resume), texts, facts);
}

/** Saves your edits to one of the written messages. */
export const savePackText = mutation({
  args: { jobId: v.id("jobs"), field: v.union(v.literal("directNote"), v.literal("emailSubject"), v.literal("email")), text: v.string() },
  handler: async (ctx, { jobId, field, text }) => {
    const userId = await requireUserId(ctx);
    const job = await withDetails(ctx, await ownJob(ctx, userId, jobId));
    if (!job.pack) throw new ConvexError("Write the CV and messages first.");
    await saveDetails(ctx, job, { pack: { ...job.pack, [field]: text } });
    await ctx.db.patch("jobs", jobId, { updatedAt: Date.now() });
    return null;
  },
});

/** Saves your edits to the referral note. Empty text goes back to the ready draft. */
export const saveReferralNote = mutation({
  args: { jobId: v.id("jobs"), kind: v.union(v.literal("direct"), v.literal("intro")), text: v.string() },
  handler: async (ctx, { jobId, kind, text }) => {
    const userId = await requireUserId(ctx);
    await ownJob(ctx, userId, jobId);
    const d = await detailsOf(ctx, jobId);
    const referralNotes = { ...d?.referralNotes, [kind]: text.trim() ? text.slice(0, 5000) : undefined };
    if (d) await ctx.db.patch("jobDetails", d._id, { referralNotes });
    else await ctx.db.insert("jobDetails", { jobId, userId, referralNotes });
    return null;
  },
});

export const saveHiringContacts = mutation({
  args: { jobId: v.id("jobs"), contacts: v.array(hiringContactV) },
  handler: async (ctx, { jobId, contacts }) => {
    const userId = await requireUserId(ctx);
    await ownJob(ctx, userId, jobId);
    if (contacts.length > 10) throw new ConvexError("Keep up to 10 people per job.");
    if (contacts.some((c) => !c.name.trim())) throw new ConvexError("Each person needs a name.");
    await ctx.db.patch("jobs", jobId, { hiringContacts: contacts, updatedAt: Date.now() });
    return null;
  },
});

export const setOutreach = mutation({
  args: { jobId: v.id("jobs"), contactId: v.string(), status: outreachStatusV, message: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const job = await ownJob(ctx, userId, args.jobId);
    await ctx.db.patch("jobs", args.jobId, {
      outreach: job.outreach.map((o) =>
        o.contactId === args.contactId
          ? { ...o, status: args.status, message: args.message ?? o.message, sentAt: args.status === "sent" && !o.sentAt ? Date.now() : o.sentAt }
          : o,
      ),
      updatedAt: Date.now(),
    });
    return null;
  },
});

/** Marks a referral ask's follow-up as sent, with your edits to it. */
export const sendOutreachFollowUp = mutation({
  args: { jobId: v.id("jobs"), contactId: v.string(), index: v.number(), text: v.string() },
  handler: async (ctx, { jobId, contactId, index, text }) => {
    const userId = await requireUserId(ctx);
    const job = await ownJob(ctx, userId, jobId);
    await ctx.db.patch("jobs", jobId, {
      outreach: job.outreach.map((o) =>
        o.contactId === contactId ? { ...o, followUps: (o.followUps ?? []).map((f, i) => (i === index ? { ...f, text, sentAt: f.sentAt ?? Date.now() } : f)) } : o,
      ),
      updatedAt: Date.now(),
    });
    return null;
  },
});

// ---------- For actions ----------

/** Saves a freshly written follow-up to a referral ask, replacing an unsent one. */
export const saveOutreachFollowUpForAction = internalMutation({
  args: { userId: v.id("users"), jobId: v.id("jobs"), contactId: v.string(), followUp: followUpV },
  handler: async (ctx, { userId, jobId, contactId, followUp }) => {
    const job = await ownJob(ctx, userId, jobId);
    await ctx.db.patch("jobs", jobId, {
      outreach: job.outreach.map((o) => (o.contactId === contactId ? { ...o, followUps: [...(o.followUps ?? []).filter((f) => f.sentAt), followUp].slice(0, 2) } : o)),
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const forAction = internalQuery({
  args: { userId: v.id("users"), jobId: v.id("jobs") },
  handler: async (ctx, { userId, jobId }) => await withDetails(ctx, await ownJob(ctx, userId, jobId)),
});

export const contactsForAction = internalQuery({
  args: { userId: v.id("users"), ids: v.array(v.id("contacts")), now: v.number() },
  handler: async (ctx, { userId, ids, now }) => {
    const rows = await Promise.all(ids.slice(0, 10).map((id) => ctx.db.get("contacts", id)));
    // With the last few chat lines, so each note can pick up where you left off.
    return await withChats(ctx, userId, rows.filter((c): c is Doc<"contacts"> => !!c && c.userId === userId), now, { recent: true });
  },
});

/** Insert jobs that aren't already in the list. Returns how many were new. */
/** Scores jobs for one person with the free quick fit: their default CV, track titles and location. */
async function fitInputs(ctx: QueryCtx, userId: Id<"users">) {
  const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
  const resumeDoc =
    (profile?.defaultResumeId && (await ctx.db.get("resumes", profile.defaultResumeId))) ||
    (await ctx.db.query("resumes").withIndex("by_userId", (q) => q.eq("userId", userId)).first());
  const tracks = await ctx.db.query("tracks").withIndex("by_userId_and_key", (q) => q.eq("userId", userId)).take(50);
  const vocab = resumeDoc ? cvWords(resumeDoc.resume) : new Set<string>();
  // A paused role isn't wanted right now, so its titles don't lift a job.
  const titles = tracks.filter((t) => t.status === "active").flatMap((t) => t.titles);
  const senior = resumeDoc ? cvSenior(resumeDoc.resume) : false;
  const modes = readWorkModes(profile?.location ?? "", profile?.workModes);
  return [vocab, titles, profile?.location ?? "", senior, modes] as const;
}
type FitJob = { title: string; company?: string; description?: string; location: string; workSetting?: string };
async function quickFitFor(ctx: QueryCtx, userId: Id<"users">) {
  const a = await fitInputs(ctx, userId);
  return (job: FitJob) => quickFit(job, ...a);
}

/**
 * Read-only check of the free guess: for AI-scored jobs, the guess's parts beside the AI score, a page at a time.
 * npx convex run --prod jobs:fitAudit '{}' then pass back the cursor until done.
 */
export const fitAudit = internalQuery({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("jobs").order("desc").paginate({ cursor: cursor ?? null, numItems: 400 });
    const fits = new Map<Id<"users">, Awaited<ReturnType<typeof fitInputs>>>();
    const rows = [];
    for (const job of page.page) {
      if (!job.scores?.length) continue;
      if (!fits.has(job.userId)) fits.set(job.userId, await fitInputs(ctx, job.userId));
      const details = await ctx.db.query("jobDetails").withIndex("by_jobId", (q) => q.eq("jobId", job._id)).unique();
      const description = details?.description ?? job.description ?? "";
      rows.push({
        u: job.userId.slice(-4),
        title: job.title,
        loc: job.location,
        ai: Math.max(...job.scores.map((s) => s.score)),
        guess: job.quickFit ?? null,
        len: description.length,
        p: quickFitParts({ ...job, description }, ...fits.get(job.userId)!),
      });
    }
    return { rows, cursor: page.isDone ? null : page.continueCursor };
  },
});

// Matches the Jobs page, which moves new jobs older than this to "Older than 45 days".
const STALE_AFTER = 45 * 86_400_000;

/** This member's saved copy of a role, by link or by company + title, so adding it again costs nothing. */
export const savedId = internalQuery({
  args: { userId: v.id("users"), externalIds: v.array(v.string()), company: v.string(), title: v.string() },
  handler: async (ctx, { userId, externalIds, company, title }): Promise<Id<"jobs"> | null> => {
    for (const externalId of externalIds) {
      const j = await ctx.db.query("jobs").withIndex("by_userId_and_externalId", (q) => q.eq("userId", userId).eq("externalId", externalId)).unique();
      if (j) return j._id;
    }
    const j = await ctx.db.query("jobs").withIndex("by_userId_and_roleKey", (q) => q.eq("userId", userId).eq("roleKey", roleKey(cleanCompany(company) || company, title))).first();
    return j?._id ?? null;
  },
});

export const insertMany = internalMutation({
  args: { userId: v.id("users"), jobs: v.array(v.object(jobFields)), limit: v.optional(v.number()) },
  handler: async (ctx, { userId, jobs, limit }) => {
    let added = 0;
    /** Saved now or already there: what the Jobs page will show. */
    let kept = 0;
    let lastId: Id<"jobs"> | null = null;
    const fit = await quickFitFor(ctx, userId);
    for (const found of jobs) {
      // Boards send "Leading" or "Important Company of the Sector" for hidden employers, and escaped "&".
      const job = { ...found, company: cleanCompany(found.company) || "Company not named" };
      const key = roleKey(job.company, job.title);
      const existing =
        (await ctx.db
          .query("jobs")
          .withIndex("by_userId_and_externalId", (q) => q.eq("userId", userId).eq("externalId", job.externalId))
          .unique()) ??
        (await ctx.db
          .query("jobs")
          .withIndex("by_userId_and_roleKey", (q) => q.eq("userId", userId).eq("roleKey", key))
          .first());
      if (existing) {
        lastId = existing._id;
        kept++;
        // A careers board can move its links (like a company leaving Ashby's hosted page): keep the saved one working.
        if (job.source === "careers" && existing.source === "careers" && job.url && existing.url !== job.url) {
          await ctx.db.patch("jobs", existing._id, { url: job.url, sourceUrl: job.sourceUrl ?? job.url });
        }
        continue;
      }
      // Enough new roles for this search already (see agent.ts NEW_PER_SEARCH); the rest come later or not at all.
      if (limit !== undefined && added >= limit) continue;
      // Bank and lender sales jobs never fit a tech sales search; one you add yourself is still saved.
      const searched = job.source !== "pasted" && job.source !== "link" && job.source !== "email";
      if (searched && (isLender(job.title, job.company) || backOffice(job.title) || shopFloor(job.title, job.location))) continue;
      // Some boards return roles posted months ago. The Jobs list hides anything over 45 days old as likely
      // filled, so saving them only inflated "N found".
      const posted = job.postedAt ? Date.parse(job.postedAt) : NaN;
      // A role on the company's own careers board today is open, however long ago it went up.
      if (searched && job.source !== "careers" && !Number.isNaN(posted) && Date.now() - posted > STALE_AFTER) continue;
      const { description, pack, research, prep, ...light } = job;
      const forCompany = hiringFor(description, job.company);
      lastId = await ctx.db.insert("jobs", { userId, ...light, roleKey: key, hasPack: !!pack, quickFit: light.quickFit ?? fit(job), ...(forCompany ? { hiringFor: forCompany } : {}) });
      if (job.source !== "careers") await noteBoard(ctx, job.company, [job.sourceUrl, job.url]);
      if (description || pack || research || prep) await ctx.db.insert("jobDetails", { jobId: lastId, userId, ...defined({ description, pack, research, prep }) });
      added++;
      kept++;
    }
    return { added, kept, lastId };
  },
});

export const patchForAction = internalMutation({
  args: {
    userId: v.id("users"),
    jobId: v.id("jobs"),
    description: v.optional(v.string()),
    companyLogo: v.optional(v.string()),
    seniority: v.optional(v.string()),
    scores: v.optional(v.array(scoreV)),
    brief: v.optional(briefV),
    pack: v.optional(packV),
    trackKey: v.optional(v.string()),
    outreach: v.optional(v.array(outreachV)),
    liveCheck: v.optional(liveCheckV),
    wroteAnyway: v.optional(v.boolean()),
  },
  handler: async (ctx, { userId, jobId, description, pack, scores, brief, ...fields }) => {
    const job = await ownJob(ctx, userId, jobId);
    // The full fit write-up goes to jobDetails; the job keeps the scores, a short reason and any blocker.
    const scoreNotes = scores?.map(({ trackKey, reason, gaps }) => ({ trackKey, reason, gaps }));
    if (description !== undefined || pack !== undefined || scoreNotes || brief) await saveDetails(ctx, job, { description, pack, scoreNotes, brief });
    const change = Object.fromEntries(
      Object.entries({ ...fields, scores: scores && slimScores(scores), brief: brief && slimBrief(brief) }).filter(([, val]) => val !== undefined),
    );
    const forCompany = description !== undefined && !job.hiringFor ? hiringFor(description, job.company) : null;
    await ctx.db.patch("jobs", jobId, {
      ...change,
      ...(forCompany ? { hiringFor: forCompany } : {}),
      ...(pack && job.status === "new" ? { status: "applying" as const } : {}),
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const saveLiveCheck = internalMutation({
  args: { userId: v.id("users"), jobId: v.id("jobs"), liveCheck: liveCheckV },
  handler: async (ctx, { userId, jobId, liveCheck }) => {
    await ownJob(ctx, userId, jobId);
    await ctx.db.patch("jobs", jobId, { liveCheck });
    return null;
  },
});

/** One-off: give jobs saved before role keys existed a key, a page at a time. */
export const backfillRoleKeys = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("jobs").paginate({ cursor, numItems: 100 });
    for (const job of page.page) {
      if (!job.roleKey) await ctx.db.patch("jobs", job._id, { roleKey: roleKey(job.company, job.title) });
    }
    return { done: page.isDone, cursor: page.continueCursor };
  },
});

/** Gives saved jobs a quick fit, one person's batch at a time. Run once: npx convex run jobs:backfillQuickFit */
export const backfillQuickFit = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())), redo: v.optional(v.boolean()) },
  handler: async (ctx, { cursor, redo }) => {
    const page = await ctx.db.query("jobs").paginate({ cursor: cursor ?? null, numItems: 100 });
    const fits = new Map<Id<"users">, Awaited<ReturnType<typeof quickFitFor>>>();
    for (const job of page.page) {
      if (job.quickFit !== undefined && !redo) continue;
      if (!fits.has(job.userId)) fits.set(job.userId, await quickFitFor(ctx, job.userId));
      const details = await ctx.db.query("jobDetails").withIndex("by_jobId", (q) => q.eq("jobId", job._id)).unique();
      await ctx.db.patch("jobs", job._id, { quickFit: fits.get(job.userId)!({ ...job, description: details?.description ?? job.description }) });
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.jobs.backfillQuickFit, { cursor: page.continueCursor, redo });
    return null;
  },
});

/** Moves bank and lender jobs still marked new to "Not for me", a page at a time. */
export const dismissLenderJobs = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("jobs").paginate({ cursor: cursor ?? null, numItems: 200 });
    for (const job of page.page) {
      if (job.status === "new" && isLender(job.title, job.company)) await ctx.db.patch("jobs", job._id, { status: "dismissed" });
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.jobs.dismissLenderJobs, { cursor: page.continueCursor });
    return null;
  },
});

/** One-off tidy of saved jobs, a page at a time: escaped and placeholder company names fixed, accounts jobs moved to "Not for me". */
export const tidyJobs = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("jobs").paginate({ cursor: cursor ?? null, numItems: 200 });
    for (const job of page.page) {
      const company = cleanCompany(job.company) || "Company not named";
      if (company !== job.company) await ctx.db.patch("jobs", job._id, { company });
      if (job.status === "new" && backOffice(job.title)) await ctx.db.patch("jobs", job._id, { status: "dismissed" });
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.jobs.tidyJobs, { cursor: page.continueCursor });
    return null;
  },
});

/** Jobs worth applying to whose posting hasn't been checked in a day, for the morning run's free live check. */
export const toCheckLive = internalQuery({
  args: { userId: v.id("users"), before: v.number() },
  handler: async (ctx, { userId, before }) => {
    const recent = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(300);
    return recent
      // Jobs not scored by the AI yet count by their free first guess, so they get checked too.
      .filter((j) => (j.status === "new" || j.status === "applying") && (j.scores?.length ? Math.max(...j.scores.map((s) => s.score)) : (j.quickFit ?? 0)) >= SKIP_BELOW)
      .filter((j) => j.liveCheck?.state !== "closed" && (j.liveCheck?.at ?? 0) < before)
      .slice(0, 40)
      .map((j) => j._id);
  },
});

/**
 * Claims the one-time first scoring after sign-up. True only once per person, and only while none of their
 * jobs has an AI score yet: several roles search at once, and each asks.
 */
export const claimFirstScoring = internalMutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!profile || profile.firstScoredAt) return false;
    const recent = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).take(300);
    await ctx.db.patch("profiles", profile._id, { firstScoredAt: Date.now() });
    return !recent.some((j) => j.scores?.length);
  },
});

/**
 * Older than 45 days: posted then, or (no date given) saved then. The automatic runs don't pay to score these; Score on
 * Jobs still scores them (owner, 2 Dec 2026). A posting with no date counts from when JobPipe found it.
 */
export const SCORE_MAX_AGE_DAYS = 45;
export function tooOldToScore(j: { postedAt?: string; _creationTime: number }, now: number) {
  const posted = j.postedAt ? Date.parse(j.postedAt) : NaN;
  const since = Number.isFinite(posted) ? posted : j._creationTime;
  return now - since > SCORE_MAX_AGE_DAYS * 86_400_000;
}

/** Newest jobs not scored yet, for the morning run. */
export const unscoredIds = internalQuery({
  args: { userId: v.id("users"), limit: v.number() },
  handler: async (ctx, { userId, limit }) => {
    const now = Date.now();
    const recent = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(300);
    // The best quick fits first, so the day's AI scores go where they matter. Jobs that aren't B2B sales (offTarget) or
    // have no real employer are skipped: the morning run doesn't pay to score them. Score on Jobs still scores them.
    return recent
      .filter((j) => j.status === "new" && !j.scores?.length && j.liveCheck?.state !== "closed" && !offTarget(j.title, j.company) && !junkCompany(j.company) && !tooOldToScore(j, now))
      .sort((a, b) => (b.quickFit ?? 0) - (a.quickFit ?? 0))
      .slice(0, limit)
      .map((j) => j._id);
  },
});

/**
 * The jobs worth re-checking tonight: untouched, recent, near the top of the person's list (so on Today and in the
 * morning email), and not checked in the last two days. Closed ones stay closed until a check finds them open.
 */
export const toRecheck = internalQuery({
  args: { userId: v.id("users"), now: v.number(), limit: v.number() },
  handler: async (ctx, { userId, now, limit }) => {
    const recent = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(300);
    const fit = (j: Doc<"jobs">) => Math.max(-1, ...(j.scores ?? []).map((s) => s.score)) * 2 + (j.quickFit ?? 0) / 10;
    return recent
      .filter((j) => j.status === "new" && now - j._creationTime < 30 * 86_400_000 && !(j.liveCheck && now - j.liveCheck.at < 2 * 86_400_000))
      .sort((a, b) => fit(b) - fit(a))
      .slice(0, limit);
  },
});

/** Jobs saved since a time and not scored yet, best first guess first. */
export const unscoredSince = internalQuery({
  args: { userId: v.id("users"), since: v.number(), limit: v.number() },
  handler: async (ctx, { userId, since, limit }) => {
    const out = [];
    const now = Date.now();
    for await (const j of ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc")) {
      if (j._creationTime < since) break;
      if (j.status === "new" && !j.scores?.length && !offTarget(j.title, j.company) && !junkCompany(j.company) && !tooOldToScore(j, now)) out.push(j);
    }
    return out.sort((a, b) => (b.quickFit ?? 0) - (a.quickFit ?? 0)).slice(0, limit).map((j) => j._id);
  },
});

/** Which of these jobs reached a fit, for an alert. */
export const strongOf = internalQuery({
  args: { userId: v.id("users"), ids: v.array(v.id("jobs")), min: v.number() },
  handler: async (ctx, { userId, ids, min }) => {
    const out = [];
    for (const id of ids) {
      const j = await ctx.db.get("jobs", id);
      const fit = Math.max(0, ...(j?.scores ?? []).map((s) => s.score));
      if (j?.userId === userId && fit >= min) out.push({ id, title: j.title, company: j.company, where: j.location || "Not listed", fit });
    }
    return out.sort((a, b) => b.fit - a.fit);
  },
});

/** Recent applications with a known result, so scoring can learn which roles get replies. */
/**
 * For the GPT scoring test: scored jobs the member took up, and scored jobs they left untouched for 3+ days (dismissed
 * jobs rarely keep scores, 16 Dec).
 */
export const scoredByAction = internalQuery({
  args: { userId: v.id("users"), each: v.number(), now: v.number() },
  handler: async (ctx, { userId, each, now }) => {
    const recent = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(500);
    const scored = recent.filter((j) => j.scores?.length);
    const picked = scored.filter((j) => !["new", "dismissed"].includes(j.status)).slice(0, each);
    const left = scored.filter((j) => j.status === "dismissed" || (j.status === "new" && j._creationTime < now - 3 * 86_400_000)).slice(0, each);
    return [...picked, ...left].map((j) => ({ _id: j._id, title: j.title, company: j.company, status: j.status, scores: j.scores ?? [] }));
  },
});

export const pastOutcomes = internalQuery({
  args: { userId: v.id("users"), now: v.number() },
  handler: async (ctx, { userId, now }) => {
    const recent = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(500);
    const rows = [];
    for (const j of recent) {
      const outcome = outcomeOf(j, now);
      if (!outcome) continue;
      const best = [...(j.scores ?? [])].sort((a, b) => b.score - a.score)[0];
      const trackKey = j.trackKey ?? best?.trackKey ?? j.foundFor;
      rows.push({ title: j.title, company: j.company, trackKey, score: j.scores?.find((s) => s.trackKey === trackKey)?.score, outcome });
      if (rows.length >= 20) break;
    }
    return rows;
  },
});

/** Applications that got a no or no answer, with what scoring said was missing, for learning what keeps costing you. */
export const noesForAction = internalQuery({
  args: { userId: v.id("users"), now: v.number() },
  handler: async (ctx, { userId, now }) => {
    const recent = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(500);
    const rows = [];
    let replies = 0;
    for (const j of recent) {
      const outcome = outcomeOf(j, now);
      if (outcome === "response") replies++;
      if (outcome !== "rejected" && outcome !== "silent") continue;
      const best = [...(j.scores ?? [])].sort((a, b) => b.score - a.score)[0];
      const key = j.trackKey ?? best?.trackKey ?? j.foundFor;
      // Gaps and watch-outs live in jobDetails.
      const full = await withDetails(ctx, j);
      const s = full.scores?.find((x) => x.trackKey === key) ?? best;
      rows.push({ title: j.title, company: j.company, outcome, score: s?.score, gaps: s?.gaps ?? [], watchOuts: full.brief?.watchOuts ?? "" });
      if (rows.length >= 40) break;
    }
    return { noes: rows, replies };
  },
});

/** How many jobs found since `since` score 75 or more. */
export const strongSince = internalQuery({
  args: { userId: v.id("users"), since: v.number() },
  handler: async (ctx, { userId, since }) => {
    const recent = await ctx.db
      .query("jobs")
      .withIndex("by_userId", (q) => q.eq("userId", userId).gte("_creationTime", since))
      .take(300);
    return recent.filter((j) => (j.scores ?? []).some((s) => s.score >= 75)).length;
  },
});

/** Stores company research or interview prep on a job. */
export const saveExtras = internalMutation({
  args: { userId: v.id("users"), jobId: v.id("jobs"), research: v.optional(researchV), prep: v.optional(prepV), callScript: v.optional(callScriptV), description: v.optional(v.string()) },
  handler: async (ctx, { userId, jobId, ...extras }) => {
    await saveDetails(ctx, await ownJob(ctx, userId, jobId), extras);
    return null;
  },
});

export const saveContactsForAction = internalMutation({
  args: { userId: v.id("users"), jobId: v.id("jobs"), contacts: v.array(hiringContactV) },
  handler: async (ctx, { userId, jobId, contacts }) => {
    await ownJob(ctx, userId, jobId);
    await ctx.db.patch("jobs", jobId, { hiringContacts: contacts, updatedAt: Date.now() });
    return null;
  },
});

/** Changes one saved contact, read fresh here, so edits made while the AI was working aren't overwritten. */
export const updateContactForAction = internalMutation({
  args: { userId: v.id("users"), jobId: v.id("jobs"), contactId: v.string(), patch: hiringContactV.omit("id").partial() },
  handler: async (ctx, { userId, jobId, contactId, patch }) => {
    const job = await ownJob(ctx, userId, jobId);
    const hiringContacts = (job.hiringContacts ?? []).map((c) => (c.id === contactId ? { ...c, ...patch } : c));
    await ctx.db.patch("jobs", jobId, { hiringContacts, updatedAt: Date.now() });
    return null;
  },
});

/** Adds or rewrites referral notes by contact, keeping statuses and edits made meanwhile. */
export const mergeOutreachForAction = internalMutation({
  args: { userId: v.id("users"), jobId: v.id("jobs"), entries: v.array(outreachV) },
  handler: async (ctx, { userId, jobId, entries }) => {
    const job = await ownJob(ctx, userId, jobId);
    const outreach = [...job.outreach];
    for (const entry of entries) {
      const i = outreach.findIndex((o) => o.contactId === entry.contactId);
      if (i === -1) outreach.push(entry);
      else outreach[i] = { ...outreach[i], message: entry.message };
    }
    await ctx.db.patch("jobs", jobId, { outreach, updatedAt: Date.now() });
    return null;
  },
});

/** Every written message across your jobs, for the Messages page. Newest jobs first. */
export const messages = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    // As many as the Jobs list reads: at 400, older jobs' referral asks and their follow-ups went missing (13 Nov).
    const jobs = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(1000);
    // Only jobs with something written need their details loaded.
    const written = jobs.filter((j) => j.status !== "dismissed" && (j.hasPack || j.pack || j.outreach.length)).slice(0, 150);
    const full = await Promise.all(written.map((j) => withDetails(ctx, j)));
    return full
      .filter((j) => j.pack?.directNote || j.outreach.length)
      .map((j) => ({
        _id: j._id,
        title: j.title,
        company: j.company,
        status: j.status,
        updatedAt: j.updatedAt,
        packCreatedAt: j.pack?.createdAt ?? 0,
        directNote: j.pack?.directNote,
        emailSubject: j.pack?.emailSubject,
        email: j.pack?.email,
        hiringContacts: j.hiringContacts ?? [],
        outreach: j.outreach,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  },
});

/** The jobs the assistant should know about: everything in play, strongest first. */
export const recentForChat = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const jobs = await ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId)).order("desc").take(300);
    const best = (j: (typeof jobs)[number]) => Math.max(-1, ...(j.scores ?? []).map((s) => s.score));
    return jobs
      .filter((j) => j.status !== "dismissed")
      .sort((a, b) => Number(b.status !== "new") - Number(a.status !== "new") || best(b) - best(a))
      .slice(0, 40)
      .map((j) => ({ ...j, description: undefined, pack: undefined, research: undefined, prep: undefined }));
  },
});

export const setStatusForAction = internalMutation({
  args: { userId: v.id("users"), jobId: v.id("jobs"), status: jobStatusV },
  handler: async (ctx, { userId, jobId, status }) => {
    const job = await ownJob(ctx, userId, jobId);
    await ctx.db.patch("jobs", jobId, { status, appliedAt: status === "applied" && !job.appliedAt ? Date.now() : job.appliedAt, updatedAt: Date.now() });
    await freezeSent(ctx, job, status);
    return { title: job.title, company: job.company };
  },
});

/** One-off: move every job's heavy parts into jobDetails, 50 jobs at a time. Run with `npx convex run --prod jobs:moveDetails`. */
export const moveDetails = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("jobs").paginate({ cursor: cursor ?? null, numItems: 50 });
    let moved = 0;
    for (const job of page.page) {
      if (job.description !== undefined || job.pack !== undefined || job.research !== undefined || job.prep !== undefined || heavyFit(job)) {
        await saveDetails(ctx, job, {});
        moved++;
      }
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.jobs.moveDetails, { cursor: page.continueCursor });
    return { moved, done: page.isDone };
  },
});

/** One page of best AI scores for jobs found between two times, for scoreSpread (each page stays inside read limits). */
export const scorePage = internalQuery({
  args: { from: v.number(), to: v.number(), cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { from, to, cursor }) => {
    const page = await ctx.db.query("jobs").order("desc").paginate({ cursor, numItems: 250 });
    const scores = page.page.filter((j) => j._creationTime >= from && j._creationTime <= to && j.scores?.length).map((j) => Math.max(...j.scores!.map((s) => s.score)));
    const past = page.page.length > 0 && page.page[page.page.length - 1]._creationTime < from;
    // The free first guess beside it, for guessCheck: can a low guess safely skip the AI score?
    const pairs = page.page
      .filter((j) => j._creationTime >= from && j._creationTime <= to && j.scores?.length && j.quickFit !== undefined)
      .map((j) => [j.quickFit!, Math.max(...j.scores!.map((s) => s.score))] as [number, number]);
    // Examples for the owner: a low guess (under 40) the AI then scored 60+.
    const places = new Map<string, string>();
    const missed: string[] = [];
    for (const j of page.page) {
      if (!(j._creationTime >= from && j._creationTime <= to && j.scores?.length && (j.quickFit ?? 100) < 40 && Math.max(...j.scores.map((s) => s.score)) >= 60)) continue;
      if (!places.has(j.userId)) {
        const p = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", j.userId)).unique();
        places.set(j.userId, `${p?.location ?? "?"}${p?.workModes?.length ? ` ${p.workModes.join("/")}` : ""}`);
      }
      missed.push(`${j.title} at ${j.company} (${j.location || "?"}): guess ${j.quickFit}, AI ${Math.max(...j.scores.map((s) => s.score))} · person searches: ${places.get(j.userId)} · ${j.source}, found ${new Date(j._creationTime).toISOString().slice(0, 10)}`);
    }
    return { scores, pairs, missed, cursor: page.continueCursor, done: page.isDone || past };
  },
});

/** For the visibility audit: this person's saved copy of each role, by careers id or by company + title. */
export const savedFor = internalQuery({
  args: { userId: v.id("users"), roles: v.array(v.object({ externalId: v.string(), company: v.string(), title: v.string() })) },
  handler: async (ctx, { userId, roles }) => {
    const out = [];
    for (const r of roles.slice(0, 400)) {
      const job =
        (await ctx.db.query("jobs").withIndex("by_userId_and_externalId", (q) => q.eq("userId", userId).eq("externalId", `careers:${r.externalId}`)).unique()) ??
        (await ctx.db.query("jobs").withIndex("by_userId_and_roleKey", (q) => q.eq("userId", userId).eq("roleKey", roleKey(r.company, r.title))).first());
      out.push(job ? { externalId: r.externalId, status: job.status, quickFit: job.quickFit ?? null, ai: job.scores?.length ? Math.max(...job.scores.map((s) => s.score)) : null, savedAt: job._creationTime, closed: job.liveCheck?.state === "closed", favorite: !!job.favorite } : { externalId: r.externalId });
    }
    return out;
  },
});

/**
 * Recomputes the first guess of unopened jobs at companies not on the strong list, from scratch, so it's safe
 * to run again: a run that stops partway can simply be started over (17 Nov: a one-shot rescale stopped
 * partway and couldn't be resumed without lowering some jobs twice). Returns the next cursor.
 */
export const refitPage = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("jobs").paginate({ cursor, numItems: 50 });
    const fits = new Map<Id<"users">, Awaited<ReturnType<typeof quickFitFor>>>();
    let changed = 0;
    for (const job of page.page) {
      if (job.status !== "new" || !job.company || strongCompany(job.company)) continue;
      if (!fits.has(job.userId)) fits.set(job.userId, await quickFitFor(ctx, job.userId));
      const details = await ctx.db.query("jobDetails").withIndex("by_jobId", (q) => q.eq("jobId", job._id)).unique();
      const fit = fits.get(job.userId)!({ ...job, description: details?.description ?? job.description });
      if (fit !== job.quickFit) {
        await ctx.db.patch("jobs", job._id, { quickFit: fit });
        changed++;
      }
    }
    return { cursor: page.isDone ? null : page.continueCursor, changed };
  },
});

/**
 * One-time fill of hiringFor on jobs saved before 28 Nov 2026, read from their descriptions in jobDetails.
 * Run with dryRun first to see every match; call again with the returned cursor until isDone.
 */
export const fillHiringFor = internalMutation({
  args: { cursor: v.union(v.string(), v.null()), dryRun: v.boolean() },
  handler: async (ctx, { cursor, dryRun }) => {
    const page = await ctx.db.query("jobDetails").paginate({ numItems: 100, cursor });
    const matches: { company: string; hiringFor: string; title: string }[] = [];
    for (const d of page.page) {
      if (!d.description) continue;
      const job = await ctx.db.get("jobs", d.jobId);
      if (!job) continue;
      // Also re-checks names saved by an earlier, looser check, clearing ones that no longer match.
      const name = hiringFor(d.description, job.company) ?? undefined;
      if (name === job.hiringFor) continue;
      matches.push({ company: job.company, hiringFor: name ?? `(clear "${job.hiringFor}")`, title: job.title });
      if (!dryRun) await ctx.db.patch("jobs", job._id, { hiringFor: name });
    }
    return { matches, cursor: page.continueCursor, isDone: page.isDone };
  },
});

/** One member's saved-job count per role key, for roleCounts. */
export const trackCountsFor = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const counts: Record<string, number> = {};
    for await (const j of ctx.db.query("jobs").withIndex("by_userId", (q) => q.eq("userId", userId))) {
      const key = j.trackKey ?? j.foundFor;
      if (key) counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  },
});

/** Every switched-on role that isn't a single-company one, for roleCounts. */
export const activeTracks = internalQuery({
  args: {},
  handler: async (ctx) =>
    (await ctx.db.query("tracks").take(2000)).filter((t) => t.status === "active" && !t.company).map((t) => ({ userId: t.userId, key: t.key })),
});

/**
 * For each role key: how many members have it switched on, and how many saved jobs each of them has under it,
 * lowest first. Counts only, no names (1 Dec: checking whether SDR / BDR members find too few jobs and stop).
 * One read per member, so no single read hits the size limit. Run by hand: npx convex run jobs:roleCounts --prod
 */
export const roleCounts = internalAction({
  args: {},
  handler: async (ctx): Promise<Record<string, { members: number; underFive: number; jobs: number[] }>> => {
    const active: { userId: Id<"users">; key: string }[] = await ctx.runQuery(internal.jobs.activeTracks, {});
    const perUser = new Map<Id<"users">, Record<string, number>>();
    for (const userId of new Set(active.map((t) => t.userId))) perUser.set(userId, await ctx.runQuery(internal.jobs.trackCountsFor, { userId }));
    const byRole: Record<string, { members: number; underFive: number; jobs: number[] }> = {};
    for (const t of active) {
      const n = perUser.get(t.userId)?.[t.key] ?? 0;
      const row = (byRole[t.key] ??= { members: 0, underFive: 0, jobs: [] });
      row.members++;
      if (n < 5) row.underFive++;
      row.jobs.push(n);
    }
    for (const row of Object.values(byRole)) row.jobs.sort((a, b) => a - b);
    return byRole;
  },
});
