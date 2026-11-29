// One-off, 29 Nov 2026: password logins saved with capital letters, moved to lowercase so they still work now that
// auth.ts lowercases every email before looking the login up. A login whose lowercase twin already exists (a second
// account made by typing a capital) is left alone: the person uses the lowercase one.
// Run: npx convex run --prod emailCase:lowercaseLogins '{"dryRun":true}' first, then without dryRun.
import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

export const lowercaseLogins = internalMutation({
  args: { dryRun: v.boolean() },
  handler: async (ctx, { dryRun }) => {
    const logins = await ctx.db.query("authAccounts").take(5000);
    const taken = new Set(logins.filter((a) => a.provider === "password").map((a) => a.providerAccountId));
    const moved: string[] = [];
    const skipped: string[] = [];
    for (const a of logins) {
      if (a.provider !== "password") continue;
      const lower = a.providerAccountId.trim().toLowerCase();
      if (lower === a.providerAccountId) continue;
      if (taken.has(lower)) {
        skipped.push(a.providerAccountId);
        continue;
      }
      moved.push(a.providerAccountId);
      if (dryRun) continue;
      await ctx.db.patch("authAccounts", a._id, { providerAccountId: lower });
      const user = await ctx.db.get("users", a.userId);
      if (user?.email && user.email !== user.email.toLowerCase()) await ctx.db.patch("users", user._id, { email: user.email.toLowerCase() });
      const access = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", a.userId)).unique();
      if (access && access.email !== access.email.toLowerCase()) await ctx.db.patch("access", access._id, { email: access.email.toLowerCase() });
    }
    return { moved, skipped, dryRun };
  },
});
