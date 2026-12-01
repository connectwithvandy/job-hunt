// Who gets the "post about JobPipe, get free days" email (sharePostEmail.ts sends it): members active this week.

import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { isOwnerEmail } from "./lib/auth";

const DAY = 86_400_000;

/**
 * Members who opened JobPipe in the last 7 days and have tailored a CV or applied at least once (scores alone
 * don't count: the morning search scores by itself). Skips anyone who already claimed the free days, said stop,
 * or already had this email. `to` narrows it to one person (a test), ignoring those rules.
 */
export const recipients = internalQuery({
  args: { to: v.optional(v.string()) },
  returns: v.array(v.object({ userId: v.id("users"), email: v.string(), name: v.optional(v.string()), inviteCode: v.optional(v.string()) })),
  handler: async (ctx, { to }) => {
    const now = Date.now();
    const rows = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(1000);
    const out: { userId: Id<"users">; email: string; name?: string; inviteCode?: string }[] = [];
    for (const r of rows) {
      if (!r.email) continue;
      if (to) {
        if (r.email.toLowerCase() !== to.toLowerCase()) continue;
      } else {
        if (isOwnerEmail(r.email) || r.alertsOff || r.rejected || r.sharePostAt) continue;
        const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", r.userId)).unique();
        if (!profile?.lastSeenAt || now - profile.lastSeenAt > 7 * DAY) continue;
        const usage = await ctx.db.query("usageTotals").withIndex("by_userId", (q) => q.eq("userId", r.userId)).unique();
        if (!usage || (usage.tailored < 1 && usage.applied < 1)) continue;
        if (await ctx.db.query("sharePostSends").withIndex("by_userId", (q) => q.eq("userId", r.userId)).first()) continue;
      }
      out.push({ userId: r.userId, email: r.email, name: r.name, inviteCode: r.inviteCode });
    }
    return out;
  },
});

/** Their invite code, made now if they never shared, so the posts carry their own link. */
export const ensureCode = internalMutation({
  args: { userId: v.id("users") },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { userId }) => {
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!row) return null;
    if (row.inviteCode) return row.inviteCode;
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (let tries = 0; tries < 5; tries++) {
      const code = Array.from({ length: 6 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
      if (await ctx.db.query("access").withIndex("by_inviteCode", (q) => q.eq("inviteCode", code)).first()) continue;
      await ctx.db.patch("access", row._id, { inviteCode: code });
      return code;
    }
    return null;
  },
});

export const record = internalMutation({
  args: { userId: v.id("users"), email: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.insert("sharePostSends", { ...args, sentAt: Date.now() });
    return null;
  },
});
