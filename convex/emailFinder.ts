// Find email: a hiring contact's work email from free plans only: Hunter.io, then GetProspect, then Apollo, then Tomba.
// Only an email the service checked is shown, never a guess (owner, 30 Nov). Each service has one monthly budget
// for the whole app (limits.ts finderBudget), each person gets a few a day, and a found email is kept for everyone.
import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, env, internalQuery, query, type QueryCtx } from "./_generated/server";
import { internalMutation } from "./lib/functions";
import { requireUserId } from "./lib/auth";
import { companyKey } from "./lib/company";
import { domainOf, hunterFind, isCompanyDomain, namedFor, rootDomain, splitName, type FinderResult } from "./lib/hunter";
import { apolloFind, charged, getProspectFind, personKey, PROVIDERS, tombaFind, usable, type Provider } from "./lib/emailProviders";
import { finderBudget, finderUsed } from "./limits";

const USED_UP = "This month's free email lookups are used up. More next month.";
/** A found email is kept this long for everyone; people change jobs, so after that it's looked up again. */
const KEEP_FOUND = 180 * 24 * 60 * 60 * 1000;

/** The services switched on: the ones whose keys are set. */
function switchedOn(): Provider[] {
  const has: Record<Provider, boolean> = {
    hunter: !!env.HUNTER_API_KEY,
    getprospect: !!env.GETPROSPECT_API_KEY,
    apollo: !!env.APOLLO_API_KEY,
    tomba: !!env.TOMBA_API_KEY && !!env.TOMBA_SECRET,
  };
  return PROVIDERS.filter((p) => has[p]);
}

/** Asks one service. */
function ask(provider: Provider, domain: string, first: string, last: string): Promise<FinderResult> {
  if (provider === "hunter") return hunterFind(env.HUNTER_API_KEY!, domain, first, last);
  if (provider === "getprospect") return getProspectFind(env.GETPROSPECT_API_KEY!, domain, first, last);
  if (provider === "apollo") return apolloFind(env.APOLLO_API_KEY!, domain, first, last);
  return tombaFind(env.TOMBA_API_KEY!, env.TOMBA_SECRET!, domain, first, last);
}

async function allUsedUp(ctx: QueryCtx, on: Provider[]) {
  for (const p of on) if ((await finderUsed(ctx, p)) < finderBudget(p)) return false;
  return true;
}

/** Whether Find email works right now, so the card can say so before you click. */
export const status = query({
  args: {},
  handler: async (ctx): Promise<{ on: boolean; usedUp: boolean }> => {
    if (!(await getAuthUserId(ctx))) return { on: false, usedUp: false };
    const on = switchedOn();
    return { on: on.length > 0, usedUp: on.length > 0 && (await allUsedUp(ctx, on)) };
  },
});

/** A checked email someone already found for this person at this company, if it's recent. */
export const known = internalQuery({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const row = await ctx.db.query("foundEmails").withIndex("by_key", (q) => q.eq("key", key)).first();
    return row && Date.now() - row.at < KEEP_FOUND ? row.email : null;
  },
});

/** Keeps a checked email for everyone, replacing an older one for the same person. */
export const remember = internalMutation({
  args: { key: v.string(), email: v.string(), provider: v.string() },
  handler: async (ctx, { key, email, provider }) => {
    const row = await ctx.db.query("foundEmails").withIndex("by_key", (q) => q.eq("key", key)).first();
    if (row) await ctx.db.patch("foundEmails", row._id, { email, provider, at: Date.now() });
    else await ctx.db.insert("foundEmails", { key, email, provider, at: Date.now() });
    return null;
  },
});

/** The person, and the company's website if the app already knows it from somewhere free. */
export const lookupFor = internalQuery({
  args: { userId: v.id("users"), jobId: v.id("jobs"), contactId: v.string() },
  handler: async (ctx, { userId, jobId, contactId }) => {
    const job = await ctx.db.get("jobs", jobId);
    if (!job || job.userId !== userId) throw new ConvexError("Job not found.");
    const person = job.hiringContacts?.find((c) => c.id === contactId);
    if (!person) return null;
    const key = companyKey(job.company);
    // Best first: a colleague's email you already have, then websites you or the app saved, then the job's own links.
    const fromEmails = (job.hiringContacts ?? []).filter((c) => c.email).map((c) => domainOf(c.email));
    const prospect = key ? await ctx.db.query("prospects").withIndex("by_userId_and_key", (q) => q.eq("userId", userId).eq("key", key)).first() : null;
    const resumes = await ctx.db.query("resumes").withIndex("by_userId", (q) => q.eq("userId", userId)).take(10);
    const fromCv = resumes.flatMap((r) => r.resume.experience.filter((e) => e.domain && companyKey(e.company) === key).map((e) => domainOf(e.domain!)));
    const fromLinks = [job.url, job.sourceUrl ?? ""].map((u) => rootDomain(domainOf(u)));
    const mail = await ctx.db.query("jobEmails").withIndex("by_jobId_and_at", (q) => q.eq("jobId", jobId)).order("desc").take(10);
    const fromMail = [job.lastEmail?.from ?? "", ...mail.map((m) => m.from)].map((f) => rootDomain(domainOf(f)));
    const all = [...fromEmails, domainOf(prospect?.website ?? ""), ...fromCv, ...fromLinks, ...fromMail].filter((d) => isCompanyDomain(d, job.company));
    // A website carrying the company's name beats any other: a job link can be a site the app doesn't know is a job board.
    const domain = all.find((d) => namedFor(d, job.company)) ?? all[0] ?? "";
    return { name: person.name, email: person.email, company: job.company, domain };
  },
});

/** Puts the found email on the person, read fresh, and only if they still have none. */
export const saveFound = internalMutation({
  args: { userId: v.id("users"), jobId: v.id("jobs"), contactId: v.string(), email: v.string(), score: v.number(), verified: v.boolean() },
  handler: async (ctx, { userId, jobId, contactId, email, score, verified }) => {
    const job = await ctx.db.get("jobs", jobId);
    if (!job || job.userId !== userId) return false;
    const person = job.hiringContacts?.find((c) => c.id === contactId);
    if (!person || person.email) return false;
    const emailLookup = { email, score, verified, at: Date.now() };
    const hiringContacts = (job.hiringContacts ?? []).map((c) => (c.id === contactId ? { ...c, email, emailLookup } : c));
    await ctx.db.patch("jobs", jobId, { hiringContacts, updatedAt: Date.now() });
    return true;
  },
});

type FindResult =
  | { status: "found"; email: string; score: number; verified: boolean; domain: string; saved: boolean }
  | { status: "none"; domain: string }
  /** The app doesn't know the company's website, or the lookup couldn't use it: ask for it. */
  | { status: "needDomain"; tried: string };

/** Looks up one hiring contact's work email. `domain` is the company website, when you typed it. */
export const find = action({
  args: { jobId: v.id("jobs"), contactId: v.string(), domain: v.optional(v.string()) },
  handler: async (ctx, { jobId, contactId, domain: typed }): Promise<FindResult> => {
    const on = switchedOn();
    if (!on.length) throw new ConvexError("Find email isn't switched on yet.");
    const userId: Id<"users"> = await requireUserId(ctx);
    const info: { name: string; email: string; company: string; domain: string } | null = await ctx.runQuery(internal.emailFinder.lookupFor, { userId, jobId, contactId });
    if (!info) throw new ConvexError("That person isn't on this job any more.");
    if (info.email) throw new ConvexError(`${info.name} already has an email saved. Clear it with Edit to look again.`);
    const name = splitName(info.name);
    if (!name) throw new ConvexError("Add their first and last name first, so the lookup can match them.");
    let domain = info.domain;
    if (typed !== undefined) {
      domain = domainOf(typed);
      if (!isCompanyDomain(domain, info.company)) throw new ConvexError(`Type ${info.company}'s own website, like acme.com.`);
    }
    if (!domain) return { status: "needDomain", tried: "" };

    const save = async (email: string) => {
      const saved: boolean = await ctx.runMutation(internal.emailFinder.saveFound, { userId, jobId, contactId, email, score: 100, verified: true });
      return { status: "found" as const, email, score: 100, verified: true, domain, saved };
    };
    // Someone already found this person: free, and doesn't count against your daily share.
    const key = personKey(domain, name.first, name.last);
    const before: string | null = await ctx.runQuery(internal.emailFinder.known, { key });
    if (before) return await save(before);

    // Your daily share first (the owner has none), then each service's free monthly lookups, in turn.
    await ctx.runMutation(internal.limits.consume, { userId, kind: "findEmail", checkOnly: true });
    let searched = false;
    let anyLeft = false;
    let lastError = "";
    for (const provider of on) {
      const held: boolean = await ctx.runMutation(internal.limits.reserveFinder, { provider });
      if (!held) continue;
      anyLeft = true;
      const out = await ask(provider, domain, name.first, name.last);
      if (!charged(provider, out)) await ctx.runMutation(internal.limits.releaseFinder, { provider, usedUp: out.kind === "usedUp" });
      if (out.kind === "found" || out.kind === "none") searched = true;
      if (usable(out, domain)) {
        await ctx.runMutation(internal.limits.consume, { userId, kind: "findEmail" });
        await ctx.runMutation(internal.emailFinder.remember, { key, email: out.email, provider });
        return await save(out.email);
      }
      // The person asked not to be looked up: respect it everywhere, not just at Hunter.
      if (out.kind === "claimed") throw new ConvexError(`${info.name} asked not to have their email looked up. Message them on LinkedIn instead.`);
      // Hunter checks the website has a mail server: when it says no, the others won't do better.
      if (out.kind === "badDomain") return { status: "needDomain", tried: domain };
      if (out.kind === "error") lastError = out.message;
    }
    if (searched) {
      await ctx.runMutation(internal.limits.consume, { userId, kind: "findEmail" });
      return { status: "none", domain };
    }
    if (!anyLeft) throw new ConvexError(USED_UP);
    throw new ConvexError(lastError || USED_UP);
  },
});
