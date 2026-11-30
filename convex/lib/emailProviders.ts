// Find email, more free lookups: GetProspect, Apollo and Tomba after Hunter.io, each on its free plan only.
// The owner's rule (30 Nov): never show a guessed email. A wrong address hurts the member more than no address,
// so an email counts only when the service itself says it checked the mailbox, and it's at the company's own website.
// Apollo docs: https://docs.apollo.io/reference/people-enrichment  Tomba docs: https://tomba.io/api/email-finder
// GetProspect docs: https://getprospect.com/api-docs/email-finder.md
import { domainOf, rootDomain, type FinderResult } from "./hunter";

export type Provider = "hunter" | "getprospect" | "apollo" | "tomba";
/** The order to ask in: Hunter and GetProspect charge only when they find a checked email, so they go first. */
export const PROVIDERS: Provider[] = ["hunter", "getprospect", "apollo", "tomba"];
/** Shown in the app and on the privacy page. */
export const PROVIDER_NAME: Record<Provider, string> = { hunter: "Hunter.io", getprospect: "GetProspect", apollo: "Apollo", tomba: "Tomba" };

/** A clean, lower-case email, or "" when it isn't one. */
export function cleanEmail(raw: unknown) {
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email) ? email : "";
}

/** Whether the email is at the company's own website, so a namesake at another company never slips through. */
export function atCompany(email: string, domain: string) {
  return !!email && !!domain && rootDomain(domainOf(email)) === rootDomain(domain);
}

/**
 * The only answer the app shows: found, checked by the service, at the company's website.
 * Anything less (a pattern guess, "accept all", another company) counts as not found.
 */
export function usable(out: FinderResult, domain: string): out is Extract<FinderResult, { kind: "found" }> {
  return out.kind === "found" && out.verified && atCompany(out.email, domain);
}

/** Whether this answer used up one of the free plan's credits, so the monthly count keeps it. */
export function charged(provider: Provider, out: FinderResult) {
  // Hunter and GetProspect charge only for a found email. Apollo and Tomba may charge for any search they answered.
  if (provider === "hunter" || provider === "getprospect") return out.kind === "found";
  return out.kind === "found" || out.kind === "none";
}

/** Reads Apollo's People Enrichment answer. "verified" is the only email_status we take; "extrapolated" is a guess. */
export function parseApollo(status: number, body: unknown): FinderResult {
  const b = (body ?? {}) as { person?: { email?: unknown; email_status?: unknown } | null; error?: unknown; message?: unknown };
  if (status === 429 || status === 422) return { kind: "usedUp" };
  if (status === 401) return { kind: "error", message: "Apollo didn't accept the app's key." };
  if (status === 403) return { kind: "error", message: "Apollo's free plan doesn't allow this lookup." };
  if (status === 404) return { kind: "none" };
  if (status < 200 || status >= 300) {
    const said = typeof b.error === "string" ? b.error : typeof b.message === "string" ? b.message : `answered ${status}`;
    return { kind: "error", message: `Apollo: ${said}` };
  }
  const email = cleanEmail(b.person?.email);
  // Apollo puts "email_not_unlocked@domain.com" where it holds an email it won't show yet.
  if (!email || email.startsWith("email_not_unlocked@")) return { kind: "none" };
  const verified = b.person?.email_status === "verified";
  return { kind: "found", email, score: verified ? 100 : 0, verified };
}

/** Asks Apollo for one person's work email at one website. Never asks for personal emails or phone numbers. */
export async function apolloFind(apiKey: string, domain: string, first: string, last: string): Promise<FinderResult> {
  const params = new URLSearchParams({ first_name: first, last_name: last, domain, reveal_personal_emails: "false", reveal_phone_number: "false" });
  try {
    const res = await fetch(`https://api.apollo.io/api/v1/people/match?${params}`, {
      method: "POST",
      headers: { "x-api-key": apiKey, "Content-Type": "application/json", "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(25_000),
    });
    return parseApollo(res.status, await res.json().catch(() => null));
  } catch {
    return { kind: "error", message: "Apollo didn't answer. Try again in a minute." };
  }
}

/** Reads Tomba's Email Finder answer. Only a "valid" check counts. */
export function parseTomba(status: number, body: unknown): FinderResult {
  const b = (body ?? {}) as { data?: { email?: unknown; score?: unknown; verification?: { status?: unknown } | null } | null; errors?: { message?: unknown } };
  if (status === 429) return { kind: "usedUp" };
  if (status === 401 || status === 403) return { kind: "error", message: "Tomba didn't accept the app's key." };
  if (status === 404) return { kind: "none" };
  if (status < 200 || status >= 300) {
    const said = typeof b.errors?.message === "string" ? b.errors.message : `answered ${status}`;
    return { kind: "error", message: `Tomba: ${said}` };
  }
  const email = cleanEmail(b.data?.email);
  if (!email) return { kind: "none" };
  const score = typeof b.data?.score === "number" ? Math.max(0, Math.min(100, Math.round(b.data.score))) : 0;
  return { kind: "found", email, score, verified: b.data?.verification?.status === "valid" };
}

/** Asks Tomba for one person's email at one website. */
export async function tombaFind(key: string, secret: string, domain: string, first: string, last: string): Promise<FinderResult> {
  const params = new URLSearchParams({ domain, first_name: first, last_name: last });
  try {
    const res = await fetch(`https://api.tomba.io/v1/email-finder?${params}`, {
      headers: { "X-Tomba-Key": key, "X-Tomba-Secret": secret },
      signal: AbortSignal.timeout(25_000),
    });
    return parseTomba(res.status, await res.json().catch(() => null));
  } catch {
    return { kind: "error", message: "Tomba didn't answer. Try again in a minute." };
  }
}

/**
 * Reads GetProspect's Email Finder answer. It serves only mailboxes it confirmed ("valid"); an accept-all or unknown
 * result comes back as not_found and costs nothing.
 */
export function parseGetProspect(status: number, body: unknown): FinderResult {
  const b = (body ?? {}) as { data?: { email?: unknown; status?: unknown } | null; errors?: { name?: unknown; message?: unknown }[] };
  if (status === 402) return { kind: "usedUp" };
  if (status === 401 || status === 403) return { kind: "error", message: "GetProspect didn't accept the app's key." };
  if (status === 408 || status === 429) return { kind: "error", message: "GetProspect is still searching. Try again in a few minutes." };
  if (status === 404) return { kind: "none" };
  if (status < 200 || status >= 300) {
    const said = typeof b.errors?.[0]?.message === "string" ? b.errors[0].message : `answered ${status}`;
    return { kind: "error", message: `GetProspect: ${said}` };
  }
  const email = cleanEmail(b.data?.email);
  if (!email || b.data?.status === "not_found") return { kind: "none" };
  const verified = b.data?.status === "valid";
  return { kind: "found", email, score: verified ? 100 : 0, verified };
}

/** Asks GetProspect for one person's work email at one website. A live search can take over a minute. */
export async function getProspectFind(apiKey: string, domain: string, first: string, last: string): Promise<FinderResult> {
  try {
    const res = await fetch("https://api.getprospect.com/v2/email/find", {
      method: "POST",
      headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ data: { first_name: first, last_name: last, domain } }),
      signal: AbortSignal.timeout(95_000),
    });
    return parseGetProspect(res.status, await res.json().catch(() => null));
  } catch {
    return { kind: "error", message: "GetProspect didn't answer. Try again in a minute." };
  }
}

/** The key for the shared list of found emails: one person at one company, however their name was typed. */
export function personKey(domain: string, first: string, last: string) {
  const n = (s: string) => s.normalize("NFKD").replace(/[^\p{L}]/gu, "").toLowerCase();
  return `${rootDomain(domain)}|${n(first)}|${n(last)}`;
}
