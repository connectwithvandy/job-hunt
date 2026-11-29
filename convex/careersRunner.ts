// The careers-board read, run from GitHub Actions since 28 Nov 2026 (scripts/careers-runner.ts,
// .github/workflows/careers-boards.yml). Reading boards is mostly waiting on slow pages, and Convex bills Node
// actions 512 MB for every second of it: careersRefresh.refresh was most of the monthly bill. GitHub's runners are
// free for a public repo, so the script reads the boards there and only sends what changed. These functions are
// what it calls. They are public (a script can't call internal ones) and each one checks CAREERS_RUNNER_SECRET,
// which is set both here and as a GitHub secret. Default runtime: they only read and write the database.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, env, internalAction } from "./_generated/server";
import type { CareerBoard } from "./lib/careerBoards";
import { pickedBoards } from "./lib/pickedBoards";
import { boardV, careerJobV } from "./careers";

function check(secret: string) {
  const want = env.CAREERS_RUNNER_SECRET;
  if (!want || secret !== want) throw new Error("Not allowed");
}

/** What to read: the titles members track, and every board (hand-picked, with moves applied, then the found ones). */
export const plan = action({
  args: { secret: v.string() },
  handler: async (ctx, { secret }): Promise<{ titles: string[]; picked: CareerBoard[]; found: CareerBoard[]; off: boolean }> => {
    check(secret);
    const titles: string[] = await ctx.runQuery(internal.careers.trackTitles, {});
    const picked = await pickedBoards(ctx);
    const found: CareerBoard[] = await ctx.runQuery(internal.careers.discovered, {});
    return { titles, picked, found, off: env.SCHEDULED_OFF === "1" };
  },
});

/** The roles already saved for one company, so the script can tell new from closed. */
export const saved = action({
  args: { secret: v.string(), company: v.string() },
  handler: async (ctx, { secret, company }): Promise<{ externalId: string; url: string }[]> => {
    check(secret);
    const rows: { externalId: string; url: string }[] = await ctx.runQuery(internal.careers.linksFor, { company });
    return rows.map(({ externalId, url }) => ({ externalId, url }));
  },
});

/** One batch of changes from a board read: up to 50 roles in and 200 out per call. */
export const apply = action({
  args: { secret: v.string(), add: v.array(careerJobV), remove: v.array(v.string()) },
  handler: async (ctx, { secret, add, remove }) => {
    check(secret);
    if (add.length) await ctx.runMutation(internal.careers.addJobs, { jobs: add });
    if (remove.length) await ctx.runMutation(internal.careers.removeJobs, { externalIds: remove });
    return null;
  },
});

/**
 * After every board is read: the same follow-ups careersRefresh.refresh ran after its last chunk. Marks the boards
 * read, logs hand-picked pages that failed or listed nothing, looks for pages that moved, sends new roles to the
 * people they fit, and (morning read only) sweeps out roles no board lists any more.
 */
export const finish = action({
  args: {
    secret: v.string(),
    fresh: v.boolean(),
    since: v.number(),
    read: v.array(v.string()),
    failed: v.array(v.string()),
    empty: v.array(v.string()),
    broken: v.array(v.string()),
    /** Boards GitHub couldn't read because the site refused its runners (Workable): Convex reads these itself. */
    handOff: v.optional(v.array(boardV)),
  },
  handler: async (ctx, { secret, fresh, since, read, failed, empty, broken, handOff = [] }) => {
    check(secret);
    if (handOff.length) {
      const titles: string[] = await ctx.runQuery(internal.careers.trackTitles, {});
      // One board every 30 seconds: Workable refuses Convex too when asked back to back (28 Nov: 59 of 90 answered
      // 429; 10 seconds apart, about 20 still did). Scheduled apart rather than waited on, since Node bills the waiting.
      for (const [i, board] of handOff.entries()) await ctx.scheduler.runAfter(i * 30_000, internal.careersRefresh.syncChanged, { boards: [board], titles, mark: true });
    }
    for (let i = 0; i < read.length; i += 400) await ctx.runMutation(internal.careers.markRead, { names: read.slice(i, i + 400) });
    if (!fresh && (failed.length || empty.length)) {
      const parts = [failed.length ? `failed: ${failed.join("; ")}` : "", empty.length ? `listed no jobs: ${empty.join(", ")}` : ""].filter(Boolean);
      await ctx.runMutation(internal.errors.logServer, { message: `Hand-picked careers pages not read. ${parts.join(". ")}`, page: "careers boards" });
    }
    const toHeal = [...new Set([...empty, ...broken])];
    if (!fresh && toHeal.length) await ctx.scheduler.runAfter(0, internal.careersRefresh.heal, { names: toHeal });
    await ctx.scheduler.runAfter(0, internal.agent.freshRun, { since });
    if (!fresh) await ctx.scheduler.runAfter(0, internal.careersRefresh.sweep, {});
    return null;
  },
});

/**
 * Starts the GitHub read on time. GitHub's own timer runs late or not at all when it's busy (29 Nov 2026: the 6:37
 * read never started; 28 Nov: the 18:05 read started at 21:51), so Convex's crons start it instead (crons.ts).
 * Needs GITHUB_DISPATCH_TOKEN: a fine-grained GitHub token for this repo with "Actions: Read and write". Without it,
 * nothing starts and the owner hears about it in the morning email.
 */
export const start = internalAction({
  args: { fresh: v.boolean() },
  handler: async (ctx, { fresh }): Promise<null> => {
    if (env.SCHEDULED_OFF === "1") return null;
    const token = env.GITHUB_DISPATCH_TOKEN;
    const fail = async (why: string) => {
      console.error(`Careers boards start failed: ${why}`);
      await ctx.runMutation(internal.errors.logServer, { message: `The careers-board read didn't start: ${why}`, page: "careersRunner.start" });
    };
    if (!token) {
      await fail("GITHUB_DISPATCH_TOKEN isn't set in Convex.");
      return null;
    }
    const res = await fetch("https://api.github.com/repos/connectwithvandy/job-hunt/actions/workflows/careers-boards.yml/dispatches", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      body: JSON.stringify({ ref: "main", inputs: { fresh } }),
    });
    if (res.status !== 204) await fail(`GitHub said ${res.status}: ${(await res.text()).slice(0, 200)}`);
    else console.log(`Careers boards started on GitHub (${fresh ? "slower boards" : "every board"}).`);
    return null;
  },
});
