import { trialOver } from "./lib/trial";
import { contactsLoadedAt } from "./contacts";
import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { isOwnerEmail, requireUserId } from "./lib/auth";
import { resumeV, trackFields } from "./lib/validators";
import { internal } from "./_generated/api";
import { pickOwnMessages } from "./lib/chats";
import { SALES_LEADER_EXTRAS } from "./lib/salesRoles";
import { normalizePlace, readWorkModes } from "./lib/defaults";

async function findProfile(ctx: QueryCtx, userId: Id<"users">) {
  return await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
}

async function profileFor(ctx: MutationCtx, userId: Id<"users">) {
  const existing = await findProfile(ctx, userId);
  if (existing) return existing;
  const id = await ctx.db.insert("profiles", { userId, location: "India", onboarded: false, contactsCount: 0 });
  return (await ctx.db.get("profiles", id))!;
}

async function ownResume(ctx: QueryCtx, userId: Id<"users">, resumeId: Id<"resumes">) {
  const r = await ctx.db.get("resumes", resumeId);
  if (!r || r.userId !== userId) throw new ConvexError("CV not found.");
  return r;
}

async function listResumes(ctx: QueryCtx, userId: Id<"users">) {
  return await ctx.db.query("resumes").withIndex("by_userId", (q) => q.eq("userId", userId)).take(20);
}

/** Everything the app shell needs: who you are, your CVs, your tracks. Null when signed out. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get("users", userId);
    const profile = await findProfile(ctx, userId);
    const tracks = await ctx.db.query("tracks").withIndex("by_userId_and_key", (q) => q.eq("userId", userId)).take(20);
    const resumes = await listResumes(ctx, userId);
    const defaultResume = resumes.find((r) => r._id === profile?.defaultResumeId) ?? resumes[0] ?? null;
    const waitlist = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    return {
      isOwner: isOwnerEmail(user?.email),
      email: user?.email ?? "",
      onboarded: profile?.onboarded ?? false,
      location: profile?.location ?? "India",
      workModes: readWorkModes(profile?.location ?? "India", profile?.workModes),
      /** False until they've picked their places since several cities became possible: Today asks once. */
      placesAsked: !!profile?.placesAskedAt,
      markets: profile?.markets ?? "",
      writingSample: profile?.writingSample ?? "",
      writingRules: profile?.writingRules ?? "",
      linkedinPosts: profile?.linkedinPosts ?? "",
      myMessagesCount: profile?.myMessages ? profile.myMessages.split("\n---\n").length : 0,
      contactsCount: profile?.contactsCount ?? 0,
      contactsLoadedAt: await contactsLoadedAt(ctx, userId, profile),
      chatsCount: profile?.chatsCount ?? 0,
      autopilot: profile?.autopilot ?? false,
      answers: profile?.answers ?? [],
      facts: profile?.facts ?? [],
      lastAutopilot: profile?.lastAutopilot ?? null,
      /** When the Gmail script last checked in; null when it was never set up. */
      inboxAt: profile?.inboxAt ?? null,
      lessons: profile?.lessons ?? null,
      prevSeenAt: profile?.prevSeenAt ?? null,
      // Names only: every page loads this, and only the CVs page needs the full text (`resumes` below).
      resumes: resumes.map((r) => ({ _id: r._id, label: r.label })),
      defaultResumeId: defaultResume?._id ?? null,
      /** The default CV, for the greeting and quick checks. */
      resume: defaultResume?.resume ?? null,
      photoUrl: profile?.photo ? await ctx.storage.getUrl(profile.photo) : null,
      tracks,
      /** What they told us on the waitlist, so onboarding can start from it. */
      waitlist: { name: waitlist?.name ?? "", linkedin: waitlist?.linkedin ?? "", role: waitlist?.role ?? "" },
    };
  },
});

/** Notes a visit. A new visit starts after half an hour away; "new since" counts from the one before. */
export const markSeen = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const profile = await findProfile(ctx, userId);
    if (!profile) return null;
    const now = Date.now();
    if (profile.lastSeenAt && now - profile.lastSeenAt < 30 * 60_000) return null;
    await ctx.db.patch("profiles", profile._id, { prevSeenAt: profile.lastSeenAt ?? now, lastSeenAt: now });
    // Back after 14+ days: the morning search skipped them (autopilotUsers), so search for them now.
    if (profile.onboarded && profile.autopilot && profile.lastSeenAt && now - profile.lastSeenAt > QUIET_AFTER) {
      await ctx.scheduler.runAfter(0, internal.agent.autopilotFor, { userId });
    }
    // Back after a while: score their best few new jobs now, since the morning run skips people who are away.
    if (profile.onboarded && (!profile.lastSeenAt || now - profile.lastSeenAt > 12 * 3_600_000)) {
      await ctx.scheduler.runAfter(0, internal.agent.scoreOnVisit, { userId });
    }
    return null;
  },
});

/** Your CVs in full, for the CVs page and printing a tailored CV. */
export const resumes = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    return (await listResumes(ctx, userId)).map((r) => ({ _id: r._id, label: r.label, resume: r.resume }));
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUserId(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

/**
 * Upload link for the CV-first sign-up (1 Dec 2026): anyone signed in and not turned down, since the CV is what
 * decides whether they get in. The read itself is capped for people not yet let in (agent.readSignupCv).
 */
export const signupUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Sign in first.");
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) throw new ConvexError("Join the waitlist first.");
    if (row.rejected) throw new ConvexError("JobPipe isn't open to you yet.");
    return await ctx.storage.generateUploadUrl();
  },
});

/** Where someone stands before their sign-up CV is read: the read is free for people let in, capped for the rest. */
export const signupReadCheck = internalQuery({
  args: { userId: v.id("users") },
  returns: v.object({ hasRow: v.boolean(), approved: v.boolean(), rejected: v.boolean(), resumes: v.number() }),
  handler: async (ctx, { userId }) => {
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    return { hasRow: !!row, approved: !!row?.approved, rejected: !!row?.rejected, resumes: (await listResumes(ctx, userId)).length };
  },
});

/** "Check your details" in sign-up: fixes to what the CV read gave, saved on the default CV and the waitlist row. */
export const saveDetails = mutation({
  args: { firstName: v.string(), surname: v.string(), email: v.string(), phone: v.string(), city: v.string(), linkedin: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const clean = (s: string, max: number) => s.trim().slice(0, max);
    const name = [clean(args.firstName, 60), clean(args.surname, 60)].filter(Boolean).join(" ");
    if (!name) throw new ConvexError("Add your name.");
    const linkedin = clean(args.linkedin, 200);
    if (linkedin && !/linkedin\.com\//i.test(linkedin)) throw new ConvexError("That doesn't look like a LinkedIn link.");
    const profile = await findProfile(ctx, userId);
    const resumes = await listResumes(ctx, userId);
    const r = resumes.find((x) => x._id === profile?.defaultResumeId) ?? resumes[0];
    if (r) {
      const contact = { ...r.resume.contact, email: clean(args.email, 120), phone: clean(args.phone, 40), location: clean(args.city, 80), linkedin };
      await ctx.db.patch("resumes", r._id, { resume: { ...r.resume, name, contact } });
    }
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (row) await ctx.db.patch("access", row._id, { name, ...(linkedin ? { linkedin } : {}) });
    return null;
  },
});

export const setPhoto = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const userId = await requireUserId(ctx);
    const meta = await ctx.db.system.get("_storage", storageId);
    if (!meta) throw new ConvexError("Upload failed. Try again.");
    if (!meta.contentType?.startsWith("image/") || meta.size > 5_000_000) {
      await ctx.storage.delete(storageId);
      throw new ConvexError("The photo should be a JPG, PNG or WebP under 5 MB.");
    }
    const profile = await profileFor(ctx, userId);
    if (profile.photo) await ctx.storage.delete(profile.photo);
    await ctx.db.patch("profiles", profile._id, { photo: storageId });
    return null;
  },
});

export const saveResume = mutation({
  args: { resumeId: v.id("resumes"), resume: resumeV },
  handler: async (ctx, { resumeId, resume }) => {
    const userId = await requireUserId(ctx);
    await ownResume(ctx, userId, resumeId);
    await ctx.db.patch("resumes", resumeId, { resume });
    return null;
  },
});

/**
 * Saves the "what the company sells" line for some roles on one CV, as you checked or typed them. An empty line
 * removes it. Only lines saved here reach the CV, so tailoring never uses a suggestion you didn't accept.
 */
export const setCompanyLines = mutation({
  args: { resumeId: v.id("resumes"), lines: v.array(v.object({ id: v.string(), about: v.string() })) },
  handler: async (ctx, { resumeId, lines }) => {
    const userId = await requireUserId(ctx);
    const r = await ownResume(ctx, userId, resumeId);
    if (lines.length > 40) throw new ConvexError("Too many lines.");
    const byId = new Map(lines.map((l) => [l.id, l.about.replace(/\s+/g, " ").trim().slice(0, 140)]));
    const experience = r.resume.experience.map((e) => {
      if (!byId.has(e.id)) return e;
      return { ...e, about: byId.get(e.id) || undefined };
    });
    await ctx.db.patch("resumes", resumeId, { resume: { ...r.resume, experience } });
    return null;
  },
});

export const renameResume = mutation({
  args: { resumeId: v.id("resumes"), label: v.string() },
  handler: async (ctx, { resumeId, label }) => {
    const userId = await requireUserId(ctx);
    await ownResume(ctx, userId, resumeId);
    await ctx.db.patch("resumes", resumeId, { label: label.trim() || "CV" });
    return null;
  },
});

export const setDefaultResume = mutation({
  args: { resumeId: v.id("resumes") },
  handler: async (ctx, { resumeId }) => {
    const userId = await requireUserId(ctx);
    await ownResume(ctx, userId, resumeId);
    const profile = await profileFor(ctx, userId);
    await ctx.db.patch("profiles", profile._id, { defaultResumeId: resumeId });
    return null;
  },
});

export const deleteResume = mutation({
  args: { resumeId: v.id("resumes") },
  handler: async (ctx, { resumeId }) => {
    const userId = await requireUserId(ctx);
    await ownResume(ctx, userId, resumeId);
    const all = await listResumes(ctx, userId);
    if (all.length <= 1) throw new ConvexError("Keep at least one CV.");
    const profile = await profileFor(ctx, userId);
    const fallback = all.find((r) => r._id !== resumeId)!;
    if (profile.defaultResumeId === resumeId) await ctx.db.patch("profiles", profile._id, { defaultResumeId: fallback._id });
    // Tracks that used this CV fall back to the default.
    for (const t of await ctx.db.query("tracks").withIndex("by_userId_and_key", (q) => q.eq("userId", userId)).take(20)) {
      if (t.resumeId === resumeId) await ctx.db.patch("tracks", t._id, { resumeId: undefined });
    }
    await ctx.db.delete("resumes", resumeId);
    return null;
  },
});

export const saveTrack = mutation({
  args: trackFields,
  handler: async (ctx, track) => {
    const userId = await requireUserId(ctx);
    if (!track.name.trim() || !track.titles.length) throw new ConvexError("A track needs a name and at least one title.");
    if (track.resumeId) await ownResume(ctx, userId, track.resumeId);
    const existing = await ctx.db
      .query("tracks")
      .withIndex("by_userId_and_key", (q) => q.eq("userId", userId).eq("key", track.key))
      .unique();
    // The pay estimate isn't on the form, so keep the one already researched.
    if (existing) await ctx.db.replace("tracks", existing._id, { userId, ...track, pay: track.pay ?? existing.pay });
    else await ctx.db.insert("tracks", { userId, ...track });
    return null;
  },
});

const modeV = v.union(v.literal("onsite"), v.literal("hybrid"), v.literal("remote"));

export const completeOnboarding = mutation({
  args: { tracks: v.array(v.object(trackFields)), location: v.string(), workModes: v.optional(v.array(modeV)) },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    if (!args.tracks.length) throw new ConvexError("Pick at least one kind of role.");
    // No CV needed since the 1 Dec 2026 sign-up: people without one start from typed roles and add a CV later.
    const profile = await profileFor(ctx, userId);
    for (const track of args.tracks.slice(0, 8)) {
      const existing = await ctx.db
        .query("tracks")
        .withIndex("by_userId_and_key", (q) => q.eq("userId", userId).eq("key", track.key))
        .unique();
      if (existing) await ctx.db.replace("tracks", existing._id, { userId, ...track });
      else await ctx.db.insert("tracks", { userId, ...track });
    }
    // Someone who only sets up after their trial ran out gets a real one, starting now.
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (row && trialOver(row, Date.now())) await ctx.db.patch("access", row._id, { decidedAt: Date.now(), trialNoteAt: undefined, trialExtendedAt: undefined, trialEndedNoteAt: undefined });
    // Morning autopilot starts on, so new roles arrive (and the new-roles email has something to send) from day one.
    // Someone who turned it off keeps it off.
    await ctx.db.patch("profiles", profile._id, { onboarded: true, ...normalizePlace(args.location, args.workModes), placesAskedAt: Date.now(), autopilot: profile.autopilot ?? true });
    return null;
  },
});

export const setLocation = mutation({
  args: { location: v.string(), workModes: v.optional(v.array(modeV)) },
  handler: async (ctx, { location, workModes }) => {
    const userId = await requireUserId(ctx);
    const profile = await profileFor(ctx, userId);
    await ctx.db.patch("profiles", profile._id, { ...normalizePlace(location, workModes ?? profile.workModes), placesAskedAt: Date.now() });
    return null;
  },
});

const levelV = v.union(v.literal("director"), v.literal("manager"), v.literal("senior"), v.literal("mid"), v.literal("junior"));

/** Your job preferences, for the Profile page. */
export const jobPrefs = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const profile = await findProfile(ctx, userId);
    const prefs = await ctx.db.query("jobPrefs").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    // Expected CTC from setup, shown beside the pay floor so the two don't drift apart.
    const expected = profile?.answers?.find((a) => a.question === "Expected CTC")?.answer ?? null;
    return { minPayL: prefs?.minPayL ?? null, levels: prefs?.levels ?? [], blockedWords: prefs?.blockedWords ?? [], maxAgeDays: prefs?.maxAgeDays ?? 45, expected };
  },
});

export const setJobPrefs = mutation({
  args: { minPayL: v.union(v.number(), v.null()), levels: v.array(levelV), blockedWords: v.array(v.string()), maxAgeDays: v.optional(v.number()) },
  handler: async (ctx, { minPayL, levels, blockedWords, maxAgeDays }) => {
    const userId = await requireUserId(ctx);
    if (minPayL !== null && (minPayL < 0 || minPayL > 1000)) throw new ConvexError("Type the pay in lakhs a year, like 25.");
    if (maxAgeDays !== undefined && ![14, 30, 45, 90].includes(maxAgeDays)) throw new ConvexError("Pick 2 weeks, 30 days, 45 days or 3 months.");
    const words = [...new Set(blockedWords.map((w) => w.trim()).filter(Boolean))].slice(0, 30).map((w) => w.slice(0, 40));
    const doc = {
      userId,
      minPayL: minPayL || undefined,
      levels: levels.length ? [...new Set(levels)] : undefined,
      blockedWords: words.length ? words : undefined,
      // 45 is the default, so it isn't stored.
      maxAgeDays: maxAgeDays && maxAgeDays !== 45 ? maxAgeDays : undefined,
    };
    const existing = await ctx.db.query("jobPrefs").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (existing) await ctx.db.replace("jobPrefs", existing._id, doc);
    else await ctx.db.insert("jobPrefs", doc);
    return null;
  },
});

// ---------- For actions ----------

/**
 * How much automatic AI scoring someone gets (each score is a paid AI call, about $0.01):
 * paid (in the app or through a partner) and the owner get the full morning batch; people who used the app in the
 * last 3 days get a few; everyone else gets none until they come back, when their visit scores their top jobs.
 */
export const scoringTier = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }): Promise<"paid" | "active" | "idle"> => {
    // The owner scores by ticking too: her account was the biggest automatic scorer (13 Nov).
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if ((row?.paidUntil ?? 0) > Date.now()) return "paid";
    const profile = await findProfile(ctx, userId);
    return profile?.lastSeenAt && Date.now() - profile.lastSeenAt < 3 * 86_400_000 ? "active" : "idle";
  },
});

/** The work types a search keeps: in office, hybrid, remote. */
export const workModesFor = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const profile = await findProfile(ctx, userId);
    return readWorkModes(profile?.location ?? "India", profile?.workModes);
  },
});

export const context = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get("users", userId);
    const profile = await findProfile(ctx, userId);
    const tracks = await ctx.db.query("tracks").withIndex("by_userId_and_key", (q) => q.eq("userId", userId)).take(20);
    const resumes: Doc<"resumes">[] = await listResumes(ctx, userId);
    const fallback = resumes.find((r) => r._id === profile?.defaultResumeId) ?? resumes[0];
    return {
      email: user?.email ?? "",
      location: profile?.location ?? "India",
      workModes: readWorkModes(profile?.location ?? "India", profile?.workModes),
      /** False until they've picked their places since several cities became possible: Today asks once. */
      placesAsked: !!profile?.placesAskedAt,
      markets: profile?.markets ?? "",
      voice: { sample: profile?.writingSample ?? "", rules: profile?.writingRules ?? "", posts: profile?.linkedinPosts ?? "", messages: profile?.myMessages ?? "" },
      tracks,
      resume: fallback?.resume ?? null,
      resumes: resumes.map((r) => ({ _id: r._id, resume: r.resume })),
      answers: profile?.answers ?? [],
      /** What you told the AI beyond your CV, used like CV facts when tailoring. */
      facts: profile?.facts ?? [],
      /** The CV each track should be pitched from. */
      resumeFor: Object.fromEntries(tracks.map((t) => [t.key, (resumes.find((r) => r._id === t.resumeId) ?? fallback)?.resume ?? null])),
    };
  },
});

export const saveLessonsForAction = internalMutation({
  args: {
    userId: v.id("users"),
    lessons: v.object({
      at: v.number(),
      basedOn: v.number(),
      summary: v.string(),
      items: v.array(v.object({ gap: v.string(), seen: v.number(), fix: v.string(), kind: v.union(v.literal("cv"), v.literal("skill"), v.literal("targeting")) })),
    }),
  },
  handler: async (ctx, { userId, lessons }) => {
    const profile = await profileFor(ctx, userId);
    await ctx.db.patch("profiles", profile._id, { lessons });
    return null;
  },
});

/** Save a CV read from an upload: replace one, or add a new one (the first becomes the default). */
export const storeParsedResume = internalMutation({
  args: { userId: v.id("users"), resume: resumeV, replaceId: v.optional(v.id("resumes")), label: v.optional(v.string()) },
  handler: async (ctx, { userId, resume, replaceId, label }) => {
    if (replaceId) {
      const old = await ownResume(ctx, userId, replaceId);
      // Lines you already accepted on what each company sells stay with the same company in the new upload.
      const about = new Map(old.resume.experience.filter((e) => e.about).map((e) => [e.company.trim().toLowerCase(), e.about]));
      const experience = resume.experience.map((e) => (!e.about && about.get(e.company.trim().toLowerCase()) ? { ...e, about: about.get(e.company.trim().toLowerCase()) } : e));
      await ctx.db.patch("resumes", replaceId, { resume: { ...resume, experience } });
      return replaceId;
    }
    const existing = await listResumes(ctx, userId);
    if (existing.length >= 10) throw new ConvexError("You can keep up to 10 CVs. Delete one first.");
    const id = await ctx.db.insert("resumes", { userId, label: label?.trim() || (existing.length ? `CV ${existing.length + 1}` : "Main CV"), resume });
    const profile = await profileFor(ctx, userId);
    if (!profile.defaultResumeId) await ctx.db.patch("profiles", profile._id, { defaultResumeId: id });
    return id;
  },
});

/**
 * Sign-up's background full read lands here. It keeps the name and contact now on the CV, because the member
 * may have corrected them on the details screen while the full read ran.
 */
export const fillSignupResume = internalMutation({
  args: { userId: v.id("users"), resumeId: v.id("resumes"), resume: resumeV },
  returns: v.null(),
  handler: async (ctx, { userId, resumeId, resume }) => {
    const old = await ctx.db.get("resumes", resumeId);
    if (!old || old.userId !== userId) return null;
    const contact = { ...resume.contact, ...old.resume.contact, links: resume.contact.links ?? old.resume.contact.links };
    await ctx.db.patch("resumes", resumeId, { resume: { ...resume, name: old.resume.name || resume.name, contact } });
    return null;
  },
});

// ---------- Autopilot ----------

export const setAutopilot = mutation({
  args: { on: v.boolean() },
  handler: async (ctx, { on }) => {
    const userId = await requireUserId(ctx);
    const profile = await profileFor(ctx, userId);
    await ctx.db.patch("profiles", profile._id, { autopilot: on });
    return null;
  },
});

/**
 * Morning search skips people away this long (25 Nov 2026: ~65 of 102 searched daily hadn't opened JobPipe in a week,
 * a big share of compute). It runs again the moment they come back (markSeen). Paid and partner people always get it.
 */
export const QUIET_AFTER = 14 * 86_400_000;

/** Whether the morning search runs for this person today. The owner's health count uses it too, so people away on
 * purpose aren't reported as "missed" (30 Nov: 56 of the 67 "missed" were away 14+ days). */
export async function inMorningRun(ctx: QueryCtx, p: Doc<"profiles">, now: number) {
  if (now - (p.lastSeenAt ?? p._creationTime) < QUIET_AFTER) return true;
  const access = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", p.userId)).unique();
  // Partner people too, as the note above says (30 Nov: only paid ones were kept).
  return (access?.paidUntil ?? 0) > now || (access?.partner?.until ?? 0) > now;
}

/** Members (let in) with morning search on. Starts from let-in members, not profiles: profiles also include waitlist
 * sign-ups, and the old take(300) on profiles left the newest 20 members out of the morning search (1 Dec check). */
export async function morningProfiles(ctx: QueryCtx) {
  const out: Doc<"profiles">[] = [];
  for (const r of await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(2000)) {
    const p = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", r.userId)).unique();
    if (p?.autopilot) out.push(p);
  }
  // The owner signs in without being let in, so no access row: the 1 Dec change above left them out of every
  // morning search from 2 Dec (found 3 Dec: Today said "last ran 2d ago").
  for (const email of (process.env.OWNER_EMAILS ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
    const u = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).first();
    if (!u || out.some((p) => p.userId === u._id)) continue;
    const p = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", u._id)).unique();
    if (p?.autopilot) out.push(p);
  }
  return out;
}

export const autopilotUsers = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const profiles = await morningProfiles(ctx);
    const out: Id<"users">[] = [];
    for (const p of profiles) if (await inMorningRun(ctx, p, now)) out.push(p.userId);
    return out;
  },
});

/** Everyone with morning search on and the titles they're after, so a daytime read only wakes people it matters to. */
export const freshAudience = internalQuery({
  args: {},
  handler: async (ctx) => {
    const profiles = await morningProfiles(ctx);
    const out = [];
    for (const p of profiles) {
      const tracks = await ctx.db.query("tracks").withIndex("by_userId_and_key", (q) => q.eq("userId", p.userId)).take(50);
      out.push({ userId: p.userId, titles: tracks.filter((t) => t.status === "active" && !t.company).flatMap((t) => t.titles) });
    }
    return out;
  },
});

/** Saves who this morning's search started with, for the health count (stats.healthFacts). */
export const saveMorningRun = internalMutation({
  args: { userIds: v.array(v.id("users")) },
  handler: async (ctx, { userIds }) => {
    await ctx.db.insert("morningRuns", { at: Date.now(), userIds });
    return null;
  },
});

export const recordAutopilot = internalMutation({
  args: { userId: v.id("users"), added: v.number(), scored: v.number(), strong: v.number(), funded: v.optional(v.number()), failed: v.optional(v.array(v.string())) },
  handler: async (ctx, { userId, ...run }) => {
    const profile = await profileFor(ctx, userId);
    await ctx.db.patch("profiles", profile._id, { lastAutopilot: { at: Date.now(), ...run } });
    return null;
  },
});

/** The morning's strong-fit count once bulk scores are in, since they can land after the run was recorded. */
export const setAutopilotStrong = internalMutation({
  args: { userId: v.id("users"), strong: v.number() },
  returns: v.null(),
  handler: async (ctx, { userId, strong }) => {
    const profile = await profileFor(ctx, userId);
    if (profile.lastAutopilot) await ctx.db.patch("profiles", profile._id, { lastAutopilot: { ...profile.lastAutopilot, strong } });
    return null;
  },
});

export const saveResumeForAction = internalMutation({
  args: { userId: v.id("users"), resumeId: v.id("resumes"), resume: resumeV },
  handler: async (ctx, { userId, resumeId, resume }) => {
    await ownResume(ctx, userId, resumeId);
    await ctx.db.patch("resumes", resumeId, { resume });
    return null;
  },
});

export const saveAnswers = mutation({
  args: { answers: v.array(v.object({ question: v.string(), answer: v.string() })) },
  handler: async (ctx, { answers }) => {
    const userId = await requireUserId(ctx);
    if (answers.length > 40) throw new ConvexError("Keep up to 40 answers.");
    const profile = await profileFor(ctx, userId);
    await ctx.db.patch("profiles", profile._id, {
      answers: answers.map((a) => ({ question: a.question.trim(), answer: a.answer.trim() })).filter((a) => a.question),
    });
    return null;
  },
});

/** Adds or updates one saved answer, matched by question. */
export const saveAnswerForAction = internalMutation({
  args: { userId: v.id("users"), question: v.string(), answer: v.string() },
  handler: async (ctx, { userId, question, answer }) => {
    const profile = await profileFor(ctx, userId);
    const rest = (profile.answers ?? []).filter((a) => a.question.toLowerCase() !== question.trim().toLowerCase());
    await ctx.db.patch("profiles", profile._id, { answers: [...rest, { question: question.trim(), answer: answer.trim() }].slice(-40) });
    return null;
  },
});

// ---------- What the AI knows beyond your CV ----------

const MAX_FACTS = 40;
const factV = v.object({ question: v.string(), answer: v.string() });
type Fact = { question: string; answer: string; at: number };

/** Trims each fact, drops empty answers, and keeps the newest 40. */
function cleanFacts(facts: { question: string; answer: string; at?: number }[], now: number): Fact[] {
  return facts
    .map((f) => ({ question: f.question.trim().slice(0, 300), answer: f.answer.trim().slice(0, 1000), at: f.at ?? now }))
    .filter((f) => f.answer)
    .slice(-MAX_FACTS);
}

/** Adds answered questions to what the AI knows. An answer to a question already there replaces the old one. */
async function appendFacts(ctx: MutationCtx, userId: Id<"users">, facts: { question: string; answer: string }[]) {
  const profile = await profileFor(ctx, userId);
  const fresh = cleanFacts(facts, Date.now());
  if (!fresh.length) return null;
  const asked = new Set(fresh.map((f) => f.question.toLowerCase()));
  const kept = (profile.facts ?? []).filter((f) => !asked.has(f.question.toLowerCase()));
  await ctx.db.patch("profiles", profile._id, { facts: [...kept, ...fresh].slice(-MAX_FACTS) });
  return null;
}

export const addFacts = mutation({
  args: { facts: v.array(factV) },
  handler: async (ctx, { facts }) => {
    const userId = await requireUserId(ctx);
    if (facts.length > MAX_FACTS) throw new ConvexError(`Add up to ${MAX_FACTS} at a time.`);
    return await appendFacts(ctx, userId, facts);
  },
});

/** Replaces the whole list, after you edit it on the CVs page. */
export const setFacts = mutation({
  args: { facts: v.array(v.object({ question: v.string(), answer: v.string(), at: v.optional(v.number()) })) },
  handler: async (ctx, { facts }) => {
    const userId = await requireUserId(ctx);
    if (facts.length > MAX_FACTS) throw new ConvexError(`Keep up to ${MAX_FACTS}.`);
    const profile = await profileFor(ctx, userId);
    await ctx.db.patch("profiles", profile._id, { facts: cleanFacts(facts, Date.now()) });
    return null;
  },
});

/** The same as addFacts, for seeding facts from the command line. */
export const addFactsForAction = internalMutation({
  args: { userId: v.id("users"), facts: v.array(factV) },
  handler: async (ctx, { userId, facts }) => await appendFacts(ctx, userId, facts.slice(0, MAX_FACTS)),
});

/** Adds rules learned from your change requests to your writing rules, skipping ones already there, kept under 1500 characters. */
export const addWritingRulesForAction = internalMutation({
  args: { userId: v.id("users"), rules: v.array(v.string()) },
  handler: async (ctx, { userId, rules }) => {
    const profile = await profileFor(ctx, userId);
    const current = (profile.writingRules ?? "").trim();
    const have = new Set(
      current
        .split("\n")
        .map((l) => l.replace(/^[-*•]\s*/, "").trim().toLowerCase())
        .filter(Boolean),
    );
    let next = current;
    for (const rule of rules) {
      const r = rule.replace(/\s+/g, " ").trim().slice(0, 200);
      if (!r || have.has(r.toLowerCase())) continue;
      const line = `- ${r}`;
      const joined = next ? `${next}\n${line}` : line;
      if (joined.length > 1500) break;
      next = joined;
      have.add(r.toLowerCase());
    }
    if (next !== current) await ctx.db.patch("profiles", profile._id, { writingRules: next });
    return null;
  },
});

export const setMarkets = mutation({
  args: { markets: v.string() },
  handler: async (ctx, { markets }) => {
    const userId = await requireUserId(ctx);
    const profile = await profileFor(ctx, userId);
    await ctx.db.patch("profiles", profile._id, { markets: markets.trim().slice(0, 300) });
    return null;
  },
});

export const setWritingSample = mutation({
  args: { sample: v.string(), rules: v.optional(v.string()), posts: v.optional(v.string()) },
  handler: async (ctx, { sample, rules, posts }) => {
    const userId = await requireUserId(ctx);
    const profile = await profileFor(ctx, userId);
    await ctx.db.patch("profiles", profile._id, {
      writingSample: sample.trim().slice(0, 4000),
      ...(rules !== undefined ? { writingRules: rules.trim().slice(0, 1500) } : {}),
      ...(posts !== undefined ? { linkedinPosts: posts.trim().slice(0, 6000) } : {}),
    });
    return null;
  },
});

/** Your own longer LinkedIn messages, picked from messages.csv in the browser, so notes sound like your DMs. */
export const setMyMessages = mutation({
  args: { messages: v.array(v.string()) },
  handler: async (ctx, { messages }) => {
    const userId = await requireUserId(ctx);
    const profile = await profileFor(ctx, userId);
    const kept = messages.map((m) => m.trim().slice(0, 600)).filter(Boolean).slice(0, 15);
    await ctx.db.patch("profiles", profile._id, { myMessages: kept.join("\n---\n").slice(0, 6000) || undefined });
    return null;
  },
});

export const savePayForAction = internalMutation({
  args: { userId: v.id("users"), trackKey: v.string(), pay: trackFields.pay },
  handler: async (ctx, { userId, trackKey, pay }) => {
    const track = await ctx.db.query("tracks").withIndex("by_userId_and_key", (q) => q.eq("userId", userId).eq("key", trackKey)).unique();
    if (!track) throw new ConvexError("That role is gone.");
    await ctx.db.patch("tracks", track._id, { pay });
    return null;
  },
});

// ---------- Your voice from chats you already loaded ----------

const ownLineV = v.object({ text: v.string(), at: v.number() });

/** Collects the longer lines you wrote from your saved chats, a page at a time, then keeps your voice from them. */
export const voiceFromChats = internalMutation({
  args: { userId: v.id("users"), cursor: v.optional(v.union(v.string(), v.null())), found: v.array(ownLineV) },
  handler: async (ctx, { userId, cursor, found }) => {
    const page = await ctx.db
      .query("linkedinChats")
      .withIndex("by_userId_and_profileKey", (q) => q.eq("userId", userId))
      .paginate({ cursor: cursor ?? null, numItems: 500 });
    const lines = [...found, ...page.page.flatMap((c) => c.recent.filter((m) => m.fromMe && m.text.length >= 120).map((m) => ({ text: m.text, at: m.at })))]
      .sort((a, b) => b.at - a.at)
      .slice(0, 300);
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.users.voiceFromChats, { userId, cursor: page.continueCursor, found: lines });
      return null;
    }
    const picked = pickOwnMessages(lines);
    const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (profile && !profile.myMessages && picked.length) await ctx.db.patch("profiles", profile._id, { myMessages: picked.join("\n---\n").slice(0, 6000) });
    return null;
  },
});

/** For everyone who loaded chats before voices were kept: finds their voice from what's already saved. */
export const backfillVoice = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("profiles").paginate({ cursor: cursor ?? null, numItems: 100 });
    for (const p of page.page) {
      if ((p.chatsCount ?? 0) > 0 && !p.myMessages) await ctx.scheduler.runAfter(0, internal.users.voiceFromChats, { userId: p.userId, found: [] });
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.users.backfillVoice, { cursor: page.continueCursor });
    return null;
  },
});

/** One-off: gives existing Sales Leadership tracks the team-lead titles new tracks now start with. Safe to run twice. */
export const addLeaderTitles = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    let changed = 0;
    for await (const t of ctx.db.query("tracks")) {
      if (t.key !== "sales-leadership") continue;
      const missing = SALES_LEADER_EXTRAS.filter((x) => !t.titles.some((y) => y.toLowerCase() === x.toLowerCase()));
      if (!missing.length) continue;
      await ctx.db.patch(t._id, { titles: [...t.titles, ...missing] });
      changed++;
    }
    return changed;
  },
});

/** One-off (4 Nov 2026): turns morning autopilot on for every set-up member who never chose either way. Safe to run twice. */
export const autopilotForAll = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    let changed = 0;
    for (const row of await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000)) {
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      if (!profile?.onboarded || profile.autopilot !== undefined) continue;
      await ctx.db.patch("profiles", profile._id, { autopilot: true });
      changed++;
    }
    return changed;
  },
});

/**
 * Switch one member's morning search on or off, for the owner (23 Nov: Daya of SaasPire had it off).
 * npx convex run --prod users:setAutopilotFor '{"userId":"...","on":true}'
 */
export const setAutopilotFor = internalMutation({
  args: { userId: v.id("users"), on: v.boolean() },
  returns: v.boolean(),
  handler: async (ctx, { userId, on }) => {
    const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!profile) return false;
    await ctx.db.patch("profiles", profile._id, { autopilot: on });
    return true;
  },
});
