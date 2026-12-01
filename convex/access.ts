import { getAuthUserId, invalidateSessions, modifyAccountCredentials, retrieveAccount } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, env, internalAction, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { hasAccess, isOwnerEmail } from "./lib/auth";
import { PRESET_TRACKS } from "./lib/defaults";
import { salesTitle } from "./lib/salesRoles";
import { PLANS } from "./lib/plans";
import { cleanPostLink, SHARE_DAYS } from "./lib/sharePost";
import { lockAt, trialEnd, trialOver } from "./lib/trial";
import { appUrl, emailOn, partnerReminderEmail, partnerWelcomeEmail, REPLY_TO, sendEmail, welcomeEmail } from "./lib/email";

async function requireOwner(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  const user = userId ? await ctx.db.get("users", userId) : null;
  if (!isOwnerEmail(user?.email)) throw new ConvexError("Only the owner can manage the waitlist.");
}

export const allowed = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => await hasAccess(ctx, userId),
});

/** Whether you're let in yet, and whether you've joined the waitlist. Null when signed out. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    const user = await ctx.db.get("users", userId);
    return { approved: await hasAccess(ctx, userId), onWaitlist: !!row, answered: !!row?.name, rejected: !!row?.rejected, email: user?.email ?? "" };
  },
});

/** Put yourself on the waitlist. Safe to call more than once. */
export const join = mutation({
  // `ref`: the invite code from the link they arrived by, if a friend sent it.
  args: { ref: v.optional(v.string()), source: v.optional(v.string()) },
  handler: async (ctx, { ref, source }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const existing = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (existing) return null;
    const user = await ctx.db.get("users", userId);
    const code = ref?.trim().toUpperCase().slice(0, 12);
    const inviter = code ? await ctx.db.query("access").withIndex("by_inviteCode", (q) => q.eq("inviteCode", code)).first() : null;
    const accessId = await ctx.db.insert("access", {
      userId,
      email: user?.email ?? "",
      approved: false,
      ...(inviter && inviter.userId !== userId ? { invitedBy: inviter.userId } : {}),
      ...(source ? { source: source.trim().toLowerCase().slice(0, 40) } : {}),
    });
    await applyPartnerGrant(ctx, accessId);
    // The owner hears about new joiners in the one morning email (growth.sendMorning), not one email each.
    return null;
  },
});

/**
 * If a partner gave this person paid time, put it on their account: let them in, set paid-until, and note
 * the partner for the Billing page. Does nothing without an unused grant for their email.
 */
async function applyPartnerGrant(ctx: MutationCtx, accessId: Id<"access">) {
  const row = await ctx.db.get("access", accessId);
  if (!row?.email) return;
  const grant = await ctx.db
    .query("partnerGrants")
    .withIndex("by_email", (q) => q.eq("email", row.email.trim().toLowerCase()))
    .first();
  if (!grant || grant.appliedAt) return;
  const now = Date.now();
  await ctx.db.patch("access", accessId, {
    approved: true,
    rejected: undefined,
    decidedAt: row.decidedAt ?? now,
    paidUntil: Math.max(row.paidUntil ?? 0, grant.until),
    partner: { name: grant.name, url: grant.url, from: grant.from, until: grant.until },
    // They get the partner welcome email instead of the usual "you're in" one.
    welcomedAt: row.welcomedAt ?? now,
  });
  await ctx.db.patch("partnerGrants", grant._id, { appliedAt: now });
}

/**
 * Give people paid time through a partner deal, by sign-up email, and send each the partner welcome email.
 * Run by the owner from the command line, e.g.
 * npx convex run --prod access:grantPartner '{"people":[{"email":"a@x.com","firstName":"A"}],"name":"SaasPire","url":"https://saaspire.co/","from":<ms>,"until":<ms>}'
 * People already signed up get the time now; the rest get it when they join, and a reminder after 3 days if they haven't.
 * Running it twice doesn't double up or email twice.
 */
export const grantPartner = internalMutation({
  args: {
    people: v.array(v.object({ email: v.string(), firstName: v.optional(v.string()) })),
    name: v.string(),
    url: v.string(),
    from: v.number(),
    until: v.number(),
  },
  handler: async (ctx, { people, ...deal }) => {
    const result: { email: string; status: "applied" | "waiting for sign-up" | "already granted" }[] = [];
    for (const person of people) {
      const email = person.email.trim().toLowerCase();
      if (!email) continue;
      const existing = await ctx.db.query("partnerGrants").withIndex("by_email", (q) => q.eq("email", email)).first();
      if (existing) {
        result.push({ email, status: "already granted" });
        continue;
      }
      const grantId = await ctx.db.insert("partnerGrants", { email, firstName: person.firstName?.trim() || undefined, ...deal });
      const row = await accessByEmail(ctx, email);
      if (row) await applyPartnerGrant(ctx, row._id);
      if (emailOn()) {
        await ctx.scheduler.runAfter(0, internal.access.sendPartnerWelcome, { grantId });
        if (!row) await ctx.scheduler.runAfter(3 * 86_400_000, internal.access.sendPartnerReminder, { grantId });
      }
      result.push({ email, status: row ? "applied" : "waiting for sign-up" });
    }
    return result;
  },
});

/**
 * Take someone off a partner deal (e.g. they got a job): deletes their grant, so they drop off the partner's
 * list, and ends the partner's paid time on their account. Their free account stays. Run by the owner, e.g.
 * npx convex run --prod access:removePartner '{"email":"a@x.com"}'
 */
export const removePartner = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const grant = await ctx.db.query("partnerGrants").withIndex("by_email", (q) => q.eq("email", email)).first();
    if (!grant) return "no partner grant for that email";
    const row = await accessByEmail(ctx, email);
    if (row) {
      // Only undo the partner's time; leave paid time they bought themselves.
      await ctx.db.patch("access", row._id, {
        partner: undefined,
        ...(row.paidUntil === grant.until ? { paidUntil: undefined } : {}),
      });
    }
    await ctx.db.delete("partnerGrants", grant._id);
    return row ? "removed, paid time ended" : "removed (had not signed up)";
  },
});

/**
 * Move a partner grant to another email (e.g. the partner gave the wrong one and the person signed up with
 * their own), optionally with new dates. Sends no email: the welcome isn't resent, and the 3-day reminder skips
 * anyone with an account. Applies at once if the new email has an account. Run by the owner, e.g.
 * npx convex run --prod access:movePartnerGrant '{"fromEmail":"old@x.com","toEmail":"new@x.com"}'
 */
export const movePartnerGrant = internalMutation({
  args: { fromEmail: v.string(), toEmail: v.string(), from: v.optional(v.number()), until: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const fromEmail = args.fromEmail.trim().toLowerCase();
    const toEmail = args.toEmail.trim().toLowerCase();
    const grant = await ctx.db.query("partnerGrants").withIndex("by_email", (q) => q.eq("email", fromEmail)).first();
    if (!grant) return "no partner grant for that email";
    const taken = await ctx.db.query("partnerGrants").withIndex("by_email", (q) => q.eq("email", toEmail)).first();
    if (taken) return "the new email already has a partner grant";
    await ctx.db.patch("partnerGrants", grant._id, {
      email: toEmail,
      appliedAt: undefined,
      ...(args.from !== undefined ? { from: args.from } : {}),
      ...(args.until !== undefined ? { until: args.until } : {}),
    });
    const row = await accessByEmail(ctx, toEmail);
    if (row) await applyPartnerGrant(ctx, row._id);
    return row ? "moved and applied" : "moved (no account on the new email yet)";
  },
});

async function accessByEmail(ctx: QueryCtx, email: string) {
  const user = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).first();
  return user ? await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", user._id)).unique() : null;
}

/** Who a partner email goes to, and whether they already have an account (sign in) or not (create one). */
export const partnerTarget = internalQuery({
  args: { grantId: v.id("partnerGrants") },
  handler: async (ctx, { grantId }) => {
    const grant = await ctx.db.get("partnerGrants", grantId);
    if (!grant) return null;
    return { ...grant, signedUp: !!(await accessByEmail(ctx, grant.email)) };
  },
});

export const markPartnerEmail = internalMutation({
  args: { grantId: v.id("partnerGrants"), kind: v.union(v.literal("welcome"), v.literal("reminder")) },
  handler: async (ctx, { grantId, kind }) => {
    await ctx.db.patch("partnerGrants", grantId, kind === "welcome" ? { welcomedAt: Date.now() } : { remindedAt: Date.now() });
    return null;
  },
});

export const sendPartnerWelcome = internalAction({
  args: { grantId: v.id("partnerGrants") },
  handler: async (ctx, { grantId }) => {
    const g = await ctx.runQuery(internal.access.partnerTarget, { grantId });
    if (!g || g.welcomedAt) return null;
    await sendEmail({ to: g.email, bcc: REPLY_TO, ...partnerWelcomeEmail(g) });
    await ctx.runMutation(internal.access.markPartnerEmail, { grantId, kind: "welcome" });
    return null;
  },
});

/** Three days on, a nudge for anyone who still hasn't created their account. Partner emails copy the owner (bcc), since they don't show in Gmail's Sent. */
export const sendPartnerReminder = internalAction({
  args: { grantId: v.id("partnerGrants") },
  handler: async (ctx, { grantId }) => {
    const g = await ctx.runQuery(internal.access.partnerTarget, { grantId });
    if (!g || g.remindedAt || g.signedUp) return null;
    await sendEmail({ to: g.email, bcc: REPLY_TO, ...partnerReminderEmail(g) });
    await ctx.runMutation(internal.access.markPartnerEmail, { grantId, kind: "reminder" });
    return null;
  },
});

/** Roles that are let straight in. Anyone picking "Other" waits for the owner to check their LinkedIn. */
const SALES_ROLES = new Set(["Account Executive", "SDR / BDR", "Sales leadership", "Customer Success", "GTM strategy / AI GTM", "GTM Engineering", "Founder's Office"]);

/**
 * Name, LinkedIn and the role you're after. Picking a sales role lets you in straight away (trial starts now,
 * welcome email goes out), so people arriving from search don't wait days. Returns whether you're in.
 */
export const describe = mutation({
  args: { name: v.string(), linkedin: v.string(), role: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const name = args.name.trim().slice(0, 100);
    const linkedin = args.linkedin.trim().slice(0, 300);
    const role = args.role.trim().slice(0, 60);
    if (!name) throw new ConvexError("Add your name.");
    if (!role) throw new ConvexError("Pick the role you're after.");
    if (linkedin && !/^(https?:\/\/)?([a-z]+\.)?linkedin\.com\//i.test(linkedin)) throw new ConvexError("That doesn't look like a LinkedIn profile link.");
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) throw new ConvexError("Join the waitlist first.");
    const letIn = SALES_ROLES.has(role) && !row.approved && !row.rejected;
    await ctx.db.patch("access", row._id, { name, linkedin: linkedin || undefined, role, ...(letIn ? { approved: true, decidedAt: Date.now() } : {}) });
    if (letIn) await queueWelcome(ctx, row._id);
    return letIn;
  },
});

/**
 * Joining from a job's Apply link (26 Nov 2026): the one-screen setup asks the role up front, so this joins and,
 * for a sales role, lets them in at once (the same rule as the waitlist questions), before their CV is read.
 * Safe to call more than once. Returns whether they're in.
 */
export const quickJoin = mutation({
  args: { role: v.string(), ref: v.optional(v.string()), source: v.optional(v.string()) },
  returns: v.boolean(),
  handler: async (ctx, { role: rawRole, ref, source }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const role = rawRole.trim().slice(0, 60);
    if (!role) throw new ConvexError("Pick the role you're after.");
    let row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) {
      const user = await ctx.db.get("users", userId);
      const code = ref?.trim().toUpperCase().slice(0, 12);
      const inviter = code ? await ctx.db.query("access").withIndex("by_inviteCode", (q) => q.eq("inviteCode", code)).first() : null;
      const accessId = await ctx.db.insert("access", {
        userId,
        email: user?.email ?? "",
        approved: false,
        ...(user?.name ? { name: user.name.slice(0, 100) } : {}),
        ...(inviter && inviter.userId !== userId ? { invitedBy: inviter.userId } : {}),
        ...(source ? { source: source.trim().toLowerCase().slice(0, 40) } : {}),
      });
      await applyPartnerGrant(ctx, accessId);
      row = (await ctx.db.get("access", accessId))!;
    }
    // Every preset role on the setup screen is a sales role, so picking one lets them in like the waitlist does.
    const sales = SALES_ROLES.has(role) || PRESET_TRACKS.some((t) => t.name === role);
    const letIn = sales && !row.approved && !row.rejected;
    await ctx.db.patch("access", row._id, { role, ...(letIn ? { approved: true, decidedAt: Date.now() } : {}) });
    if (letIn) await queueWelcome(ctx, row._id);
    return letIn || row.approved;
  },
});

/** Whether "Continue with Google" is set up (AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET), so the button only shows when it works. */
export const googleOn = query({
  args: {},
  returns: v.boolean(),
  handler: async () => !!process.env.AUTH_GOOGLE_ID && !!process.env.AUTH_GOOGLE_SECRET,
});

/** The name they confirmed on the one-screen setup, for the owner's lists and emails. */
export const setName = mutation({
  args: { name: v.string() },
  returns: v.null(),
  handler: async (ctx, { name }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (row && name.trim()) await ctx.db.patch("access", row._id, { name: name.trim().slice(0, 100) });
    return null;
  },
});

/** A typed role counts as sales when it is one of the preset role names or reads like a sales or GTM job title. */
export const salesRole = (role: string) => SALES_ROLES.has(role) || PRESET_TRACKS.some((t) => t.name === role) || salesTitle(role) || /\bgtm\b/i.test(role);

/**
 * The CV-first sign-up (1 Dec 2026): after the CV is read, a sales or GTM job on it lets them in at once.
 * Also keeps the name and LinkedIn from the CV for the owner's lists. Returns whether they're in.
 */
export const decideFromCv = internalMutation({
  args: { userId: v.id("users"), roles: v.array(v.string()), name: v.string(), linkedin: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { userId, roles, name, linkedin }) => {
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) return false;
    if (row.approved) return true;
    const letIn = !row.rejected && roles.some((r) => salesRole(r.trim()));
    await ctx.db.patch("access", row._id, {
      ...(!row.name && name.trim() ? { name: name.trim().slice(0, 100) } : {}),
      ...(!row.linkedin && linkedin.trim() ? { linkedin: linkedin.trim().slice(0, 300) } : {}),
      ...(roles[0] ? { role: roles[0].trim().slice(0, 60) } : {}),
      ...(letIn ? { approved: true, decidedAt: Date.now() } : {}),
    });
    if (letIn) await queueWelcome(ctx, row._id);
    return letIn;
  },
});

/**
 * The no-CV sign-up (1 Dec 2026): name, optional LinkedIn and the roles they typed. Any sales or GTM role lets
 * them in; otherwise they wait for the owner. Returns whether they're in.
 */
export const describeRoles = mutation({
  args: { name: v.string(), linkedin: v.string(), roles: v.array(v.string()) },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const name = args.name.trim().slice(0, 100);
    const linkedin = args.linkedin.trim().slice(0, 300);
    const roles = [...new Set(args.roles.map((r) => r.trim().slice(0, 60)).filter(Boolean))].slice(0, 8);
    if (!name) throw new ConvexError("Add your name.");
    if (!roles.length) throw new ConvexError("Type at least one role you're after.");
    if (linkedin && !/^(https?:\/\/)?([a-z]+\.)?linkedin\.com\//i.test(linkedin)) throw new ConvexError("That doesn't look like a LinkedIn profile link.");
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) throw new ConvexError("Join the waitlist first.");
    const letIn = roles.some(salesRole) && !row.approved && !row.rejected;
    await ctx.db.patch("access", row._id, { name, linkedin: linkedin || undefined, role: roles.join(", ").slice(0, 200), ...(letIn ? { approved: true, decidedAt: Date.now() } : {}) });
    if (letIn) await queueWelcome(ctx, row._id);
    return letIn || row.approved;
  },
});

/** The optional "Moving into sales?" note from someone on the waitlist, shown on the owner's waitlist page. */
export const setNote = mutation({
  args: { note: v.string() },
  returns: v.null(),
  handler: async (ctx, { note }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) throw new ConvexError("Join the waitlist first.");
    await ctx.db.patch("access", row._id, { note: note.trim().slice(0, 500) || undefined });
    return null;
  },
});

/** Everyone who signed up, waiting first. Owner only. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireOwner(ctx);
    const notIn = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", false)).order("desc").take(1000);
    const approved = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).order("desc").take(1000);
    return { waiting: notIn.filter((a) => !a.rejected), rejected: notIn.filter((a) => a.rejected), approved, emailOn: emailOn() };
  },
});

/**
 * Three months' paid time for someone paid for outside the app, like a group deal by payment link. Owner only.
 * Adds to any time they already have. No payment row, so it doesn't use a founding seat.
 */
export const addPaidTime = mutation({
  args: { accessId: v.id("access") },
  handler: async (ctx, { accessId }) => {
    await requireOwner(ctx);
    const row = await ctx.db.get("access", accessId);
    if (!row) throw new ConvexError("That person isn't on the list.");
    const paidUntil = Math.max(Date.now(), row.paidUntil ?? 0) + PLANS.passMonths * 30 * 86_400_000;
    await ctx.db.patch("access", accessId, { paidUntil });
    return paidUntil;
  },
});

/** Undo paid time added by mistake. Owner only. */
export const clearPaidTime = mutation({
  args: { accessId: v.id("access") },
  handler: async (ctx, { accessId }) => {
    await requireOwner(ctx);
    await ctx.db.patch("access", accessId, { paidUntil: undefined });
    return null;
  },
});

/** Queue the "you're in" email, once per person. Does nothing when email is off. */
async function queueWelcome(ctx: MutationCtx, accessId: Id<"access">) {
  if (!emailOn()) return;
  await ctx.scheduler.runAfter(0, internal.access.sendWelcome, { accessId });
}

export const welcomeTarget = internalQuery({
  args: { accessId: v.id("access") },
  handler: async (ctx, { accessId }) => {
    const row = await ctx.db.get("access", accessId);
    if (!row?.email || !row.approved || row.welcomedAt) return null;
    return { email: row.email, name: row.name, role: row.role };
  },
});

export const markWelcomed = internalMutation({
  args: { accessId: v.id("access") },
  handler: async (ctx, { accessId }) => {
    await ctx.db.patch("access", accessId, { welcomedAt: Date.now() });
    return null;
  },
});

export const joinerDetails = internalQuery({
  args: { accessId: v.id("access") },
  handler: async (ctx, { accessId }) => {
    const row = await ctx.db.get("access", accessId);
    if (!row || row.approved || row.rejected) return null;
    return { email: row.email, name: row.name, linkedin: row.linkedin, role: row.role };
  },
});

/** Emails the owner that someone new is waiting, with what they told us and a link to let them in. */
export const tellOwner = internalAction({
  args: { accessId: v.id("access") },
  handler: async (ctx, { accessId }) => {
    const owner = (env.OWNER_EMAILS ?? "").split(",").map((s) => s.trim()).filter(Boolean)[0];
    const p = await ctx.runQuery(internal.access.joinerDetails, { accessId });
    if (!owner || !p) return null;
    await sendEmail({
      to: owner,
      subject: `JobPipe waitlist: ${p.name || p.email} joined`,
      text: [
        "Someone new is on the waitlist.",
        "",
        `Name: ${p.name || "(not given yet)"}`,
        `Email: ${p.email}`,
        `Role: ${p.role || "(not given)"}`,
        `LinkedIn: ${p.linkedin || "(not given)"}`,
        "",
        `Let them in: ${appUrl()}/admin`,
      ].join("\n"),
    });
    return null;
  },
});

/** Sends the personal "you're in" email: their first name, the role they asked for, and how to start. */
export const sendWelcome = internalAction({
  args: { accessId: v.id("access") },
  handler: async (ctx, { accessId }) => {
    const target = await ctx.runQuery(internal.access.welcomeTarget, { accessId });
    if (!target) return null;
    await sendEmail({ to: target.email, ...welcomeEmail(target) });
    await ctx.runMutation(internal.access.markWelcomed, { accessId });
    return null;
  },
});

export const setApproved = mutation({
  args: { accessId: v.id("access"), approved: v.boolean() },
  handler: async (ctx, { accessId, approved }) => {
    await requireOwner(ctx);
    const row = await ctx.db.get("access", accessId);
    if (!row) throw new ConvexError("That person isn't on the waitlist any more.");
    await ctx.db.patch("access", accessId, { approved, rejected: approved ? false : row.rejected, decidedAt: Date.now() });
    if (approved) await queueWelcome(ctx, accessId);
    // Taken off the app: stop their morning searches too.
    if (!approved) {
      const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique();
      if (profile?.autopilot) await ctx.db.patch("profiles", profile._id, { autopilot: false });
    }
    return null;
  },
});

/** Turn someone down, or take that back. They're never let in by it; "Let in" undoes it. Owner only. */
export const setRejected = mutation({
  args: { accessId: v.id("access"), rejected: v.boolean() },
  handler: async (ctx, { accessId, rejected }) => {
    await requireOwner(ctx);
    const row = await ctx.db.get("access", accessId);
    if (!row) throw new ConvexError("That person isn't on the waitlist any more.");
    await ctx.db.patch("access", accessId, { rejected, ...(rejected ? { approved: false } : {}), decidedAt: Date.now() });
    return null;
  },
});

/** Let several people in at once. Owner only. */
export const approveMany = mutation({
  args: { accessIds: v.array(v.id("access")) },
  handler: async (ctx, { accessIds }) => {
    await requireOwner(ctx);
    const now = Date.now();
    const emails: string[] = [];
    for (const id of accessIds.slice(0, 100)) {
      const row = await ctx.db.get("access", id);
      if (!row || row.approved) continue;
      await ctx.db.patch("access", id, { approved: true, rejected: false, decidedAt: now });
      await queueWelcome(ctx, id);
      if (row.email) emails.push(row.email);
    }
    return emails;
  },
});

/** Who a password reset is for, checked as the owner. */
export const resetTarget = internalQuery({
  args: { accessId: v.id("access") },
  handler: async (ctx, { accessId }) => {
    await requireOwner(ctx);
    const row = await ctx.db.get("access", accessId);
    if (!row?.email) throw new ConvexError("That person isn't on the waitlist any more.");
    return { userId: row.userId, email: row.email };
  },
});

/**
 * A new temporary password for someone who forgot theirs, shown to the owner to pass on. Owner only.
 * For when the emailed reset code doesn't reach them (or email is off). It also signs them out everywhere.
 */
export const resetPassword = action({
  args: { accessId: v.id("access") },
  handler: async (ctx, { accessId }): Promise<{ email: string; password: string }> => {
    const { userId, email } = await ctx.runQuery(internal.access.resetTarget, { accessId });
    // 12 letters and digits, without look-alikes (0/O, 1/l/I), so it's easy to read out or type.
    const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const password = Array.from(crypto.getRandomValues(new Uint32Array(12)), (n) => chars[n % chars.length]).join("");
    await modifyAccountCredentials(ctx, { provider: "password", account: { id: email, secret: password } });
    await invalidateSessions(ctx, { userId });
    return { email, password };
  },
});

/** Your account at a glance, for the menu and the Account page: name, email, LinkedIn and paid time. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get("users", userId);
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    const resume = profile?.defaultResumeId ? await ctx.db.get("resumes", profile.defaultResumeId) : null;
    return {
      email: user?.email ?? "",
      name: row?.name || resume?.resume.name || "",
      linkedin: row?.linkedin ?? "",
      paidUntil: row?.paidUntil ?? null,
      trialEndsAt: trialEnd(row),
      // When the AI tools really stop (day 10 for everyone): the countdown in the app counts to this.
      trialLocksAt: lockAt(row),
      trialOver: !isOwnerEmail(user?.email) && trialOver(row, Date.now()),
      isOwner: isOwnerEmail(user?.email),
      // The owner has no waitlist row, so there's nowhere to keep an edited name.
      canEdit: !!row,
      alertsOff: !!row?.alertsOff,
      inviteCode: row?.inviteCode ?? null,
      // 20%-off credits from invited friends who paid, not yet used.
      inviteCredits: row?.inviteCredits ?? 0,
      // Set once they've claimed free days for a LinkedIn post about JobPipe.
      sharePostAt: row?.sharePostAt ?? null,
      // How many people signed up through their invite link.
      invited: row ? (await ctx.db.query("access").withIndex("by_invitedBy", (q) => q.eq("invitedBy", userId)).take(100)).length : 0,
    };
  },
});

/** Your invite code, made the first time you share: six letters and digits that are easy to read aloud. */
export const inviteCode = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    // The owner has no access row; their link still works, just without tracking.
    if (!row) return null;
    if (row.inviteCode) return row.inviteCode;
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (let tries = 0; tries < 5; tries++) {
      const code = Array.from({ length: 6 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
      const taken = await ctx.db.query("access").withIndex("by_inviteCode", (q) => q.eq("inviteCode", code)).first();
      if (taken) continue;
      await ctx.db.patch("access", row._id, { inviteCode: code });
      return code;
    }
    throw new ConvexError("Couldn't make your invite link. Try again.");
  },
});

/**
 * Free paid days for posting about JobPipe on LinkedIn. Once per person, each post once. We can't read the post
 * (LinkedIn needs a sign-in), so the link is kept for the owner to spot-check in Admin → People.
 */
export const claimShareDays = mutation({
  args: { url: v.string() },
  handler: async (ctx, { url }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) throw new ConvexError("This is for members.");
    if (row.sharePostAt) throw new ConvexError("You've already had your free days for a post. Thank you!");
    const link = cleanPostLink(url);
    if (!link) throw new ConvexError("That doesn't look like a LinkedIn post link. On your post, press ⋯ then \"Copy link to post\".");
    const used = await ctx.db.query("access").withIndex("by_sharePostUrl", (q) => q.eq("sharePostUrl", link)).first();
    if (used) throw new ConvexError("That post has already been used.");
    // Added after the trial too, so someone mid-trial gains 5 real days.
    const paidUntil = Math.max(Date.now(), row.paidUntil ?? 0, lockAt(row) ?? 0) + SHARE_DAYS * 86_400_000;
    await ctx.db.patch("access", row._id, { paidUntil, sharePostUrl: link, sharePostAt: Date.now() });
    return paidUntil;
  },
});

/** Turn the "new roles for you" email on or off from Profile → Notifications (the email's own link also turns it off). */
export const setAlerts = mutation({
  args: { on: v.boolean() },
  handler: async (ctx, { on }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) throw new ConvexError("This account has no email settings.");
    await ctx.db.patch("access", row._id, { alertsOff: !on });
    return null;
  },
});

/** Change your name and LinkedIn link. */
export const updateProfile = mutation({
  args: { name: v.string(), linkedin: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    const name = args.name.trim().slice(0, 100);
    const linkedin = args.linkedin.trim().slice(0, 300);
    if (!name) throw new ConvexError("Add your name.");
    if (linkedin && !/^(https?:\/\/)?([a-z]+\.)?linkedin\.com\//i.test(linkedin)) throw new ConvexError("That doesn't look like a LinkedIn profile link.");
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) throw new ConvexError("Your name comes from your CV.");
    await ctx.db.patch("access", row._id, { name, linkedin: linkedin || undefined });
    return null;
  },
});

export const emailOf = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => (await ctx.db.get("users", userId))?.email ?? "",
});

/** Change your password: the current one first, so someone at an unlocked laptop can't. */
export const changePassword = action({
  args: { current: v.string(), next: v.string() },
  handler: async (ctx, { current, next }): Promise<null> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Please sign in again.");
    if (next.length < 8) throw new ConvexError("Use at least 8 characters.");
    const email: string = await ctx.runQuery(internal.access.emailOf, { userId });
    try {
      await retrieveAccount(ctx, { provider: "password", account: { id: email, secret: current } });
    } catch {
      throw new ConvexError("That current password isn't right.");
    }
    await modifyAccountCredentials(ctx, { provider: "password", account: { id: email, secret: next } });
    return null;
  },
});


/**
 * Where each person from a partner deal is up to. Run by the owner:
 * npx convex run --prod access:partnerStatus '{"name":"SaasPire"}'
 */
export const partnerStatus = internalQuery({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const grants = await ctx.db.query("partnerGrants").take(500);
    const out = [];
    for (const g of grants.filter((g) => g.name.toLowerCase() === name.trim().toLowerCase())) {
      const row = await accessByEmail(ctx, g.email);
      const profile = row ? await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", row.userId)).unique() : null;
      const day = (at?: number) => (at ? new Date(at + 19_800_000).toISOString().slice(0, 10) : "no");
      out.push({
        email: g.email,
        firstName: g.firstName ?? "",
        welcomeEmail: day(g.welcomedAt),
        reminderEmail: day(g.remindedAt),
        signedUp: day(g.appliedAt),
        setupDone: !!profile?.onboarded,
      });
    }
    return out;
  },
});

/** Everyone given time through a partner deal, grouped by partner, for the admin Partners tab. Owner only. */
export const partners = query({
  args: {},
  handler: async (ctx) => {
    await requireOwner(ctx);
    const grants = await ctx.db.query("partnerGrants").take(500);
    const groups = new Map<string, { name: string; url: string; people: { email: string; firstName?: string; from: number; until: number; welcomedAt?: number; remindedAt?: number; appliedAt?: number; accessId?: Id<"access"> }[] }>();
    for (const g of grants) {
      const row = await accessByEmail(ctx, g.email);
      const group = groups.get(g.name) ?? { name: g.name, url: g.url, people: [] };
      group.people.push({ email: g.email, firstName: g.firstName, from: g.from, until: g.until, welcomedAt: g.welcomedAt, remindedAt: g.remindedAt, appliedAt: g.appliedAt, accessId: row?._id });
      groups.set(g.name, group);
    }
    return [...groups.values()];
  },
});

/** Records that you hit a paid-only limit (the "Get the Job Hunt Pass" button showed), so the owner knows who wants more. */
export const notePaywall = mutation({
  args: { what: v.string() },
  handler: async (ctx, { what }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) return null;
    await ctx.db.patch("access", row._id, { paywallAt: Date.now(), paywallWhat: what.slice(0, 160), paywallCount: (row.paywallCount ?? 0) + 1 });
    return null;
  },
});

/** Places partners paid for, so Admin can say "4 of 5 signed up" instead of only counting those who did. */
export const partnerSeats = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    await requireOwner(ctx);
    return (await ctx.db.query("partnerGrants").take(500)).length;
  },
});

/** Marks one of the owner's own extra accounts as internal, so it stays out of the numbers. Run from the CLI. */
export const markInternal = internalMutation({
  args: { email: v.string(), internal: v.optional(v.boolean()) },
  handler: async (ctx, { email, internal: on }) => {
    const user = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email.trim().toLowerCase())).first();
    const row = user ? await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", user._id)).unique() : null;
    if (!row) throw new ConvexError("No account with that email.");
    await ctx.db.patch("access", row._id, { internal: on ?? true });
    return row.email;
  },
});
