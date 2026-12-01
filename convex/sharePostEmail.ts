// "Post about JobPipe on LinkedIn, get 5 free days" email to members active this week (1 Dec 2026).
// Preview:  npx convex run --prod sharePostEmail:send '{"dryRun":true}'
// Test:     npx convex run --prod sharePostEmail:send '{"to":"you@example.com"}'   (a member's address; not recorded)
// Send:     npx convex run --prod sharePostEmail:send '{"limit":30}'

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { sendEmail, sharePostEmail } from "./lib/email";

type Person = { userId: Id<"users">; email: string; name?: string; inviteCode?: string };

export const send = internalAction({
  args: { limit: v.optional(v.number()), dryRun: v.optional(v.boolean()), to: v.optional(v.string()) },
  returns: v.string(),
  handler: async (ctx, { limit = 30, dryRun, to }): Promise<string> => {
    if (to) {
      const [p]: Person[] = await ctx.runQuery(internal.sharePostData.recipients, { to });
      const code = p ? await ctx.runMutation(internal.sharePostData.ensureCode, { userId: p.userId }) : null;
      const mail = sharePostEmail({ name: p?.name ?? "Vandana", inviteCode: code });
      await sendEmail({ to, ...mail, subject: `[Test] ${mail.subject}` });
      return `Test sent to ${to}.`;
    }
    const people: Person[] = await ctx.runQuery(internal.sharePostData.recipients, {});
    if (!people.length) return "Nobody to send to: no one active this week who hasn't had it or claimed.";
    if (dryRun) {
      const mail = sharePostEmail({ name: people[0].name, inviteCode: people[0].inviteCode ?? "ABC123" });
      return `${people.length} people would get it (${Math.min(limit, people.length)} in this batch):\n${people.map((p) => `${p.name ?? "(no name)"} <${p.email}>`).join("\n")}\n\nOne of them:\n\nSubject: ${mail.subject}\n\n${mail.text}`;
    }
    let sent = 0;
    const failed: string[] = [];
    for (const p of people.slice(0, limit)) {
      try {
        const code = p.inviteCode ?? (await ctx.runMutation(internal.sharePostData.ensureCode, { userId: p.userId }));
        await sendEmail({ to: p.email, ...sharePostEmail({ name: p.name, inviteCode: code }) });
        await ctx.runMutation(internal.sharePostData.record, { userId: p.userId, email: p.email });
        sent++;
      } catch (err) {
        failed.push(`${p.email}: ${String((err as Error)?.message ?? err).slice(0, 120)}`);
        if (/429|quota|limit/i.test(String(err))) break;
      }
    }
    return `Sent ${sent}. ${people.length - sent} still to go.${failed.length ? `\nFailed:\n${failed.join("\n")}` : ""}`;
  },
});
