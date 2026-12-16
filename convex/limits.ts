import { RateLimiter, HOUR } from "@convex-dev/rate-limiter";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { DataModel } from "./_generated/dataModel";
import { env, internalMutation, internalQuery, query, type QueryCtx } from "./_generated/server";
import { isOwnerEmail } from "./lib/auth";
import { DAILY_LIMITS } from "./lib/defaults";
import { FREE, PAYWALL_MARK, PLANS } from "./lib/plans";
import { trialOver } from "./lib/trial";
import type { Provider } from "./lib/emailProviders";

const DAY = 24 * HOUR;

/** What the free plan keeps once the trial is over: searching and CV uploads as usual, plus small AI allowances. */
const OPEN_AFTER_TRIAL: string[] = ["search", "readCv"];
const FREE_ALLOWANCE = { score: "freeScore", tailor: "freeTailor", addJob: "freeAddJob" } as const;

/** What each paid-only tool is called in the "needs a pass" message. */
const PAID_ONLY: Record<string, string> = {
  notes: "Referral notes, messages and quick writing",
  research: "Company research",
  prep: "Interview prep",
  chat: "The chat",
  findEmail: "Finding emails",
};
const passLine = `Get the ${PAYWALL_MARK} (${PLANS.passMonths} months, one payment) to turn every AI tool back on.`;

export const FRESH_ALERTS_A_DAY = 40;


export const rateLimiter = new RateLimiter(components.rateLimiter, {
  readCv: { kind: "fixed window", rate: DAILY_LIMITS.readCv, period: DAY },
  score: { kind: "fixed window", rate: DAILY_LIMITS.score, period: DAY },
  tailor: { kind: "fixed window", rate: DAILY_LIMITS.tailor, period: DAY },
  notes: { kind: "fixed window", rate: DAILY_LIMITS.notes, period: DAY },
  addJob: { kind: "fixed window", rate: DAILY_LIMITS.addJob, period: DAY },
  research: { kind: "fixed window", rate: DAILY_LIMITS.research, period: DAY },
  prep: { kind: "fixed window", rate: DAILY_LIMITS.prep, period: DAY },
  chat: { kind: "fixed window", rate: DAILY_LIMITS.chat, period: DAY },
  search: { kind: "fixed window", rate: DAILY_LIMITS.search, period: DAY },
  findEmail: { kind: "fixed window", rate: DAILY_LIMITS.findEmail, period: DAY },
  // The free plan, after the trial: on top of the daily limits above.
  freeScore: { kind: "fixed window", rate: FREE.scoresPerDay, period: DAY },
  // One tailored CV for the whole free plan: a ten-year window, so it never comes back.
  freeTailor: { kind: "fixed window", rate: FREE.tailorsTotal, period: 3650 * DAY },
  freeAddJob: { kind: "fixed window", rate: FREE.addedJobsPerDay, period: DAY },
  // Questions before the free CV (27 Nov, owner): a few tries in all, so opening them on a job and not writing isn't the end.
  freeQuestions: { kind: "fixed window", rate: 3, period: 3650 * DAY },
  // Mock interviews and call roleplays (1 Dec 2026, owner: practice is paid; a trial gets one to try).
  freePractice: { kind: "fixed window", rate: 1, period: 3650 * DAY },
  practice: { kind: "fixed window", rate: 3, period: DAY },
  // The free CV review on /cv-review, for everyone together: caps what strangers can spend on AI in a day.
  freeReview: { kind: "fixed window", rate: 30, period: DAY },
  // Sign-ups to the jobs email without an account, for everyone together: stops a script filling the list with strangers.
  subscribe: { kind: "fixed window", rate: 100, period: DAY },
  // "Your top 5 jobs" from a CV on the homepage, for everyone together. No AI, but each one reads a file and many roles.
  cvTop: { kind: "fixed window", rate: 300, period: DAY },
  // Error reports from browsers: enough to spot a real crash, not enough for a loop to flood the table.
  appError: { kind: "fixed window", rate: 30, period: DAY },
  /** Fresh job alerts for the whole app, leaving room in the email plan's daily limit for everything else. */
  freshAlert: { kind: "fixed window", rate: FRESH_ALERTS_A_DAY, period: DAY },
  /** AI title checks for the whole app (lib/titleCheck.ts): 300 batches of 100 titles, about 60 cents at most. */
  titleCheck: { kind: "fixed window", rate: 300, period: DAY },
});

/** What the free plan says when its allowance is used up. */
const FREE_USED: Record<(typeof FREE_ALLOWANCE)[keyof typeof FREE_ALLOWANCE], string> = {
  freeScore: `The free plan scores ${FREE.scoresPerDay} jobs a day, and today's are used.`,
  freeTailor: `The free plan includes ${FREE.tailorsTotal} tailored CV to try, and yours is used.`,
  freeAddJob: `The free plan adds ${FREE.addedJobsPerDay} jobs a day by hand, and today's are used.`,
};

const LABELS: Record<keyof typeof DAILY_LIMITS, string> = {
  readCv: "CV uploads",
  score: "job scores",
  tailor: "tailored CVs",
  notes: "notes and quick writing (referral notes, messages, questions before a CV, Fill from my CV)",
  addJob: "added jobs",
  research: "company lookups",
  prep: "interview preps",
  chat: "chat messages",
  search: "job searches",
  findEmail: "email lookups",
};

/**
 * What each kind of AI work counts for against the whole app's daily limit, roughly by what it costs:
 * a job score on Sonnet is 1, a tailored CV and letter on Opus is 15. Kinds not listed use no AI.
 */
const AI_UNITS: Partial<Record<keyof typeof LABELS, number>> = { readCv: 1, score: 1, addJob: 1, notes: 2, chat: 2, research: 5, prep: 5, tailor: 15 };

/**
 * The whole app's daily AI safety cap: a bill stop for a bug or a runaway loop, not a limit members should meet.
 * Members' own daily limits (DAILY_LIMITS, FREE) are what stop them. A unit is roughly $0.01, so 1000 is about $10.
 * 29 Nov: it was 200 units shared by every trial member; 7 people were stopped mid-trial on 26-27 Nov by "today's
 * limit" because others had used it up. The owner gets an email within the hour if it trips (errors.mailOwner).
 */
export const aiLimit = () => ({ kind: "fixed window" as const, rate: Number(env.AI_DAILY_UNITS ?? 1000), period: DAY });

/** What the morning run's automatic AI (nobody waiting for it) may use a day: 100 units, about $1, as before 29 Nov. */
export const backgroundLimit = () => ({ kind: "fixed window" as const, rate: Number(env.AI_BACKGROUND_UNITS ?? 100), period: DAY });

/** Shown when the safety cap trips. errors.mailOwner looks for these words to email the owner within the hour. */
export const AI_CAP_MESSAGE = "JobPipe's AI tools have reached today's limit. They'll be back tomorrow, and job search still works.";

/**
 * Spend `count` of today's allowance, or throw a friendly error. The owner has no limit.
 * With `checkOnly`, only makes sure it's there, so slow AI work can spend it after it succeeds.
 */
export const consume = internalMutation({
  args: {
    userId: v.id("users"),
    kind: v.union(v.literal("readCv"), v.literal("score"), v.literal("tailor"), v.literal("notes"), v.literal("addJob"), v.literal("research"), v.literal("prep"), v.literal("chat"), v.literal("search"), v.literal("findEmail")),
    count: v.optional(v.number()),
    checkOnly: v.optional(v.boolean()),
    /** Automatic work nobody is waiting for (the morning run). It may only use the first half of the day's AI budget. */
    background: v.optional(v.boolean()),
  },
  handler: async (ctx, { userId, kind, count, checkOnly, background }) => {
    const user = await ctx.db.get("users", userId);
    if (isOwnerEmail(user?.email)) return null;
    if (!OPEN_AFTER_TRIAL.includes(kind)) {
      const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
      if (trialOver(row, Date.now())) {
        const free = FREE_ALLOWANCE[kind as keyof typeof FREE_ALLOWANCE];
        if (!free) throw new ConvexError(`${PAID_ONLY[kind] ?? "This"} ${kind === "notes" ? "are" : "is"} part of the paid plan. ${passLine}`);
        const freeArgs = { key: userId, count: count ?? 1 };
        const { ok } = checkOnly ? await rateLimiter.check(ctx, free, freeArgs) : await rateLimiter.limit(ctx, free, freeArgs);
        if (!ok) throw new ConvexError(`${FREE_USED[free]} ${passLine}`);
      }
    }
    // Reading a CV is how a new member gets started, so the app-wide limit never blocks it: on 23 Nov the
    // 200 units were gone by 9:15am and a new member's CV upload failed at "First, your CV". About 1c a CV;
    // the per-person daily limit below still applies.
    const units = kind === "readCv" ? 0 : (AI_UNITS[kind] ?? 0) * (count ?? 1);
    if (units) {
      // The morning run gets its own small daily share, so it can't spend members' AI before they log in (23 Nov).
      if (background) {
        const bgArgs = { count: units, config: backgroundLimit() };
        const { ok } = checkOnly ? await rateLimiter.check(ctx, "appAiBackground", bgArgs) : await rateLimiter.limit(ctx, "appAiBackground", bgArgs);
        if (!ok) throw new ConvexError("Background AI paused: today's share for automatic work is used.");
      }
      const appArgs = { count: units, config: aiLimit() };
      const { ok } = checkOnly ? await rateLimiter.check(ctx, "appAi", appArgs) : await rateLimiter.limit(ctx, "appAi", appArgs);
      if (!ok) throw new ConvexError(AI_CAP_MESSAGE);
    }
    const args = { key: userId, count: count ?? 1 };
    const { ok, retryAfter } = checkOnly ? await rateLimiter.check(ctx, kind, args) : await rateLimiter.limit(ctx, kind, args);
    if (!ok) {
      const hours = Math.max(1, Math.ceil(retryAfter / HOUR));
      throw new ConvexError(`You've used today's ${DAILY_LIMITS[kind]} ${LABELS[kind]}. More in about ${hours} ${hours === 1 ? "hour" : "hours"}.`);
    }
    return null;
  },
});

// ---------- Google Jobs: one free monthly quota for everyone ----------

/**
 * Reserve up to `want` Google Jobs searches for this person this month; returns how many they got.
 * JSearch's free plan is one quota for the whole app (about 200 a month), so it's split evenly between
 * everyone let in. The owner can use what others leave, up to the total.
 */
export const reserveGoogle = internalMutation({
  args: { userId: v.id("users"), want: v.number() },
  handler: async (ctx, { userId, want }) => {
    const budget = Number(env.JSEARCH_MONTHLY ?? 190);
    const month = new Date().toISOString().slice(0, 7);
    const rows = await ctx.db.query("googleUsage").withIndex("by_month_userId", (q) => q.eq("month", month)).take(500);
    const used = rows.reduce((n, r) => n + r.count, 0);
    // Month's pool used up: stop before reading the member list (it read 500 rows on every call, 7 Dec).
    if (used >= budget) return 0;
    const mine = rows.find((r) => r.userId === userId);
    // Everyone let in, plus the owner, who never needs a waitlist row (counted once even if they have one).
    // Only enough rows to tell whether there are more people than searches: past that everyone's share is 0, and
    // reading all 500 on every search was 10% of the app's database reads (16 Dec, 0 of 190 used all month).
    const approved = await ctx.db.query("access").withIndex("by_approved", (q) => q.eq("approved", true)).take(budget + 2);
    const people = approved.filter((a) => !isOwnerEmail(a.email)).length + 1;
    // The owner gets the same share as everyone: on 6 Nov their searches had used 128 of 190, leaving none for others.
    const share = Math.floor(budget / people);
    const granted = Math.max(0, Math.min(want, budget - used, share - (mine?.count ?? 0)));
    if (!granted) return 0;
    if (mine) await ctx.db.patch("googleUsage", mine._id, { count: mine.count + granted });
    else await ctx.db.insert("googleUsage", { month, userId, count: granted });
    return granted;
  },
});

/** Google Jobs searches used by everyone this month, and the month's budget, for the owner's service check. */
export const googleUsed = internalQuery({
  args: {},
  handler: async (ctx) => {
    const month = new Date().toISOString().slice(0, 7);
    const rows = await ctx.db.query("googleUsage").withIndex("by_month_userId", (q) => q.eq("month", month)).take(500);
    return { used: rows.reduce((n, r) => n + r.count, 0), budget: Number(env.JSEARCH_MONTHLY ?? 190) };
  },
});

// ---------- Find email: one free monthly quota per email service, for everyone ----------

const PROVIDER = v.union(v.literal("hunter"), v.literal("getprospect"), v.literal("apollo"), v.literal("tomba"));
const BUDGET_DEFAULT: Record<Provider, number> = { hunter: 25, getprospect: 45, apollo: 50, tomba: 20 };

/**
 * The most lookups the whole app may use with one email service this month, inside its free plan:
 * Hunter.io 25 (of 50), GetProspect 45 (of 600 a year), Apollo 50 (of about 75), Tomba 20 (of 25).
 * Set HUNTER_MONTHLY, GETPROSPECT_MONTHLY, APOLLO_MONTHLY or TOMBA_MONTHLY to change it.
 */
export function finderBudget(provider: Provider) {
  const set = { hunter: env.HUNTER_MONTHLY, getprospect: env.GETPROSPECT_MONTHLY, apollo: env.APOLLO_MONTHLY, tomba: env.TOMBA_MONTHLY }[provider];
  const n = Number(set ?? BUDGET_DEFAULT[provider]);
  return Number.isFinite(n) && n >= 0 ? n : BUDGET_DEFAULT[provider];
}

/** This month's lookups used per service. */
export async function finderUsed(ctx: QueryCtx, provider: Provider) {
  const month = new Date().toISOString().slice(0, 7);
  const row = await ctx.db.query("finderUsage").withIndex("by_provider_and_month", (q) => q.eq("provider", provider).eq("month", month)).unique();
  return row?.count ?? 0;
}

/**
 * Holds one of this month's lookups with one service before searching, so two people can't both take the last one.
 * Returns false when they're used up. Hand it back with releaseFinder when the search cost the service nothing.
 * Applies to the owner too: it's the free plan's limit, not a per-person one.
 */
export const reserveFinder = internalMutation({
  args: { provider: PROVIDER },
  handler: async (ctx, { provider }) => {
    const month = new Date().toISOString().slice(0, 7);
    const row = await ctx.db.query("finderUsage").withIndex("by_provider_and_month", (q) => q.eq("provider", provider).eq("month", month)).unique();
    if ((row?.count ?? 0) >= finderBudget(provider)) return false;
    if (row) await ctx.db.patch("finderUsage", row._id, { count: row.count + 1 });
    else await ctx.db.insert("finderUsage", { provider, month, count: 1 });
    return true;
  },
});

/** Gives back a held lookup that cost nothing. `usedUp`: the service says its free credits are gone, so mark the month full. */
export const releaseFinder = internalMutation({
  args: { provider: PROVIDER, usedUp: v.optional(v.boolean()) },
  handler: async (ctx, { provider, usedUp }) => {
    const month = new Date().toISOString().slice(0, 7);
    const row = await ctx.db.query("finderUsage").withIndex("by_provider_and_month", (q) => q.eq("provider", provider).eq("month", month)).unique();
    if (!row) return null;
    if (usedUp) await ctx.db.patch("finderUsage", row._id, { count: Math.max(row.count, finderBudget(provider)) });
    else if (row.count > 0) await ctx.db.patch("finderUsage", row._id, { count: row.count - 1 });
    return null;
  },
});

/** Free scores left today for someone on the free plan, or null when the free limit doesn't apply (trial, paid, owner). */
export const freeScoresLeftFor = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get("users", userId);
    if (isOwnerEmail(user?.email)) return null;
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    if (!trialOver(row, Date.now())) return null;
    const { value } = await rateLimiter.getValue(ctx, "freeScore", { key: userId });
    return Math.max(0, Math.floor(value));
  },
});

/** True for people on the free plan: trial over, nothing paid. Lets AI extras skip quietly instead of failing. */
export const onFreePlan = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get("users", userId);
    if (isOwnerEmail(user?.email)) return false;
    const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
    return trialOver(row, Date.now());
  },
});

/**
 * A free-plan member whose one tailored CV is still unused may get the questions before it (27 Nov, owner: the free
 * CV is their first taste, so it should carry their real numbers). Spends one of three tries and the app-wide AI
 * budget; false once the free CV is used, the tries are gone, or today's AI is spent.
 */
export const freeQuestionsOk = internalMutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const { ok: cvLeft } = await rateLimiter.check(ctx, "freeTailor", { key: userId });
    if (!cvLeft) return false;
    const { ok: appOk } = await rateLimiter.check(ctx, "appAi", { count: AI_UNITS.notes ?? 2, config: aiLimit() });
    if (!appOk) return false;
    const { ok } = await rateLimiter.limit(ctx, "freeQuestions", { key: userId });
    if (!ok) return false;
    await rateLimiter.limit(ctx, "appAi", { count: AI_UNITS.notes ?? 2, config: aiLimit() });
    return true;
  },
});

/**
 * Starts a mock interview or call roleplay in one chat (1 Dec 2026, owner: "if you need additional stuff, you need to pay
 * for that"). Paid members get 3 a day, a trial gets 1 in all, the owner is never limited. The whole chat counts as one
 * practice, so the coach guide stays on for its later turns. Returns why not, so the chat can say it kindly.
 */
export const startPractice = internalMutation({
  args: { userId: v.id("users"), chatId: v.id("chats") },
  returns: v.union(v.literal("ok"), v.literal("trialUsed"), v.literal("today"), v.literal("paid")),
  handler: async (ctx, { userId, chatId }) => {
    const chat = await ctx.db.get("chats", chatId);
    if (!chat || chat.userId !== userId) return "paid";
    if (chat.practiceAt) return "ok";
    const now = Date.now();
    const user = await ctx.db.get("users", userId);
    if (!isOwnerEmail(user?.email)) {
      const row = await ctx.db.query("access").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
      if ((row?.paidUntil ?? 0) > now) {
        if (!(await rateLimiter.limit(ctx, "practice", { key: userId })).ok) return "today";
      } else if (trialOver(row, now)) return "paid";
      else if (!(await rateLimiter.limit(ctx, "freePractice", { key: userId })).ok) return "trialUsed";
    }
    await ctx.db.patch("chats", chatId, { practiceAt: now });
    return "ok";
  },
});

// ---------- What's left today, for the page ----------

async function myKey(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError("Please sign in again.");
  return userId;
}

/** How many scores, tailored CVs and notes you have left today; the page shows them next to the buttons. */
export const { getRateLimit: scoresLeft, getServerTime } = rateLimiter.hookAPI<DataModel>("score", { key: myKey });
export const { getRateLimit: cvsLeft } = rateLimiter.hookAPI<DataModel>("tailor", { key: myKey });
export const { getRateLimit: notesLeft } = rateLimiter.hookAPI<DataModel>("notes", { key: myKey });
export const { getRateLimit: prepLeft } = rateLimiter.hookAPI<DataModel>("prep", { key: myKey });
/** The free plan's own allowances (after the trial): the page shows these instead of the paid daily numbers. */
export const { getRateLimit: freeTailorLeft } = rateLimiter.hookAPI<DataModel>("freeTailor", { key: myKey });
export const { getRateLimit: freeScoresLeft } = rateLimiter.hookAPI<DataModel>("freeScore", { key: myKey });

/**
 * True when the app-wide AI safety cap has tripped today (never for the owner), so the page
 * says so instead of "45 scores left today" next to a button that will fail (27 Nov walk).
 */
export const aiPaused = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;
    const user = await ctx.db.get("users", userId);
    if (isOwnerEmail(user?.email)) return false;
    const { ok } = await rateLimiter.check(ctx, "appAi", { count: AI_UNITS.score ?? 1, config: aiLimit() });
    return !ok;
  },
});

/**
 * Spends one AI title-check batch (100 titles, about $0.002) from its own daily cap and one unit of the app-wide
 * AI budget. False when either is used up: the search then saves the unchecked jobs, as before the check existed.
 */
export const spendTitleCheck = internalMutation({
  // checkOnly: asks before the AI call without using anything up; the batch is spent after the AI answers, so a
  // failed call (AI out of credit, 29 Nov) doesn't burn the day's checks. A few batches running at once may go a
  // handful over the cap, which costs fractions of a cent.
  args: { checkOnly: v.optional(v.boolean()) },
  returns: v.boolean(),
  handler: async (ctx, { checkOnly }) => {
    const { ok: appOk } = await rateLimiter.check(ctx, "appAi", { count: 1, config: aiLimit() });
    const { ok } = await rateLimiter.check(ctx, "titleCheck");
    if (checkOnly) return appOk && ok;
    await rateLimiter.limit(ctx, "titleCheck");
    await rateLimiter.limit(ctx, "appAi", { count: 1, config: aiLimit() });
    return true;
  },
});

/** Takes one of today's homepage CV matches for everyone together; false when they're used up. */
export const takeCvTop = internalMutation({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => (await rateLimiter.limit(ctx, "cvTop")).ok,
});
