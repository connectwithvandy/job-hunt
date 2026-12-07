// Is a posting still open, and is it a real opening? Both are worked out without AI, so they cost nothing.
// Used by the server (the live check before writing a CV) and by the job page (the warnings).

const DAY = 86_400_000;

/** Below this best fit score, the app tells you to skip the job. You can still write it anyway. */
export const SKIP_BELOW = 60;

/**
 * Points taken off a fit score when ranking jobs, never from the score shown. A role posted months ago is
 * often filled even when the board still lists it (14 Nov: a 7-month-old SDR manager post ranked near the top),
 * and one whose posting looks closed goes below everything worth applying to.
 */
export function stalePenalty(j: { postedAt?: string | null; liveCheck?: { state: string } | null }, now = Date.now()) {
  if (j.liveCheck?.state === "closed") return 100;
  const posted = j.postedAt ? Date.parse(j.postedAt) : NaN;
  if (Number.isNaN(posted)) return 0;
  const days = (now - posted) / DAY;
  return days > 120 ? 25 : days > 60 ? 15 : days > 30 ? 5 : 0;
}

/** A fit score (or -1 when not scored) lowered for age or a closed posting, for sorting only. Never below 0 when scored. */
export const rankFit = (fit: number, j: Parameters<typeof stalePenalty>[0], now = Date.now()) => (fit < 0 ? fit : Math.max(0, fit - stalePenalty(j, now)));

/**
 * The Jobs page's "Best fit" order, for the morning email too (19 Nov: the email still docked older jobs by up to
 * 25 points, so its list didn't match the number on each job): real scores first, highest first, then first
 * guesses, highest first. A closed posting goes last; age only breaks a tie, newest first.
 */
export function byShownFit<J extends Parameters<typeof stalePenalty>[0]>(
  a: { fit?: number; guess: number; j: J },
  b: { fit?: number; guess: number; j: J },
) {
  const closed = (x: { j: J }) => (x.j.liveCheck?.state === "closed" ? 1 : 0);
  const scored = (x: { fit?: number }) => (x.fit === undefined || x.fit < 0 ? 1 : 0);
  const shown = (x: { fit?: number; guess: number }) => (x.fit === undefined || x.fit < 0 ? x.guess : x.fit);
  const posted = (x: { j: J }) => (x.j.postedAt ? Date.parse(x.j.postedAt) || 0 : 0);
  return closed(a) - closed(b) || scored(a) - scored(b) || shown(b) - shown(a) || posted(b) - posted(a);
}

/** From this AI score up, a job is worth a tailored CV: Today and the morning email say so. */
export const TAILOR_FROM = 70;

/** A live check older than this is done again before writing a CV. */
export const RECHECK_AFTER = DAY;

/** Words a job page shows once the role is closed. */
const CLOSED = [
  /no longer (accepting applications|available|open|active|exists?)/i,
  /(position|role|job|vacancy|opening|posting|requisition) (has been|was|is) (filled|closed|removed|taken down|expired)/i,
  /this (job|position|posting|role|vacancy) (has )?(expired|closed|ended)/i,
  /(job|position|page|posting) (not found|could not be found|doesn'?t exist|does not exist)/i,
  /applications? (for this (job|role|position) )?(are|is) (now )?closed/i,
  /we('re| are) no longer (hiring|recruiting) for this/i,
];

/** Reads a job page's status and text: "closed" only on clear signs, "unknown" when the site wouldn't answer. */
export function readLive(status: number, text: string, redirectedAway: boolean): { state: "open" | "closed" | "unknown"; note: string } {
  if (status === 404 || status === 410) return { state: "closed", note: "The job's page is gone." };
  // Sites that build the page in the browser send almost no text; that says nothing either way.
  if (status >= 400 || text.length < 200) return { state: "unknown", note: "The site didn't let us look. Open the posting to check." };
  // Only the top of the page: footers and "similar jobs" lists often hold these words for other roles.
  const top = text.slice(0, 6000);
  const hit = CLOSED.map((r) => top.match(r)?.[0]).find(Boolean);
  if (hit) return { state: "closed", note: `The page says "${hit}".` };
  if (redirectedAway) return { state: "closed", note: "The link now goes to the careers home page, not this job." };
  return { state: "open", note: "The posting is still up." };
}

/** True when a link that pointed at one job now lands on a page with no job in its address. */
export function sentHome(asked: string, landed: string) {
  try {
    const a = new URL(asked);
    const b = new URL(landed);
    if (a.href === b.href) return false;
    // Greenhouse and Lever add ?error=true or drop the job id when a role closes.
    if (/[?&]error=true/.test(b.search)) return true;
    const jobId = (u: URL) => u.pathname.match(/\d{4,}|[0-9a-f]{8}-[0-9a-f-]{27}/i)?.[0];
    return !!jobId(a) && !jobId(b);
  } catch {
    return false;
  }
}

/** Phrases used when a company collects CVs with no real opening behind them. */
const EVERGREEN = /\b(talent (pool|community|network|pipeline)|future (opportunities|openings|roles)|evergreen|general application|expression of interest|always (looking|hiring|on the lookout)|pipeline (role|requisition|for future))\b/i;

export type Ghost = { level: "none" | "some" | "likely"; signs: string[] };

/**
 * Signs a posting may not lead to a hire: up for months, put up again and again, or collecting CVs for later.
 * Observations, not a verdict: one sign is common on real jobs too.
 */
export function ghostSigns(
  job: { postedAt?: string; description?: string; source?: string; liveCheck?: { state: string } },
  sighting: { firstSeen: number; reposts: number } | null,
  now: number,
): Ghost {
  const signs: string[] = [];
  const posted = job.postedAt ? new Date(job.postedAt).getTime() : NaN;
  // The careers board's own record beats the posted date, which a repost resets.
  const since = Math.min(Number.isFinite(posted) ? posted : now, sighting?.firstSeen ?? now);
  const days = Math.floor((now - since) / DAY);
  if (days >= 60) signs.push(`Up for ${days} days. Roles open this long are often filled already, on hold, or kept up to collect CVs.`);
  if (sighting && sighting.reposts >= 1) {
    signs.push(`Taken down and put up again ${sighting.reposts === 1 ? "once" : `${sighting.reposts} times`}. A role that keeps coming back may be hard to fill, or not really open.`);
  }
  const text = job.description ?? "";
  const evergreen = text.match(EVERGREEN)?.[0];
  if (evergreen) signs.push(`The post mentions "${evergreen}", which usually means CVs are gathered for later, not for a role open now.`);
  // A LinkedIn post is short by nature; that says nothing about the role.
  if (text && text.length < 500 && job.source !== "post") signs.push("The description is very short, with few details about the actual work.");
  const level = signs.length === 0 ? "none" : signs.length === 1 && !evergreen ? "some" : "likely";
  return { level, signs };
}

/** Why the app says to skip a job, or null when it's worth writing for. */
export function skipReason(job: { scores?: { score: number }[]; brief?: { blocker?: string }; liveCheck?: { state: string; note: string } }) {
  if (job.liveCheck?.state === "closed") return `This posting looks closed. ${job.liveCheck.note}`;
  if (job.brief?.blocker) return `A hard blocker: ${job.brief.blocker}`;
  const best = Math.max(-1, ...(job.scores ?? []).map((s) => s.score));
  if (best >= 0 && best < SKIP_BELOW) return `Your best fit is ${best}, under the line of ${SKIP_BELOW}. Your time is better spent on a stronger match.`;
  return null;
}

/** Companies with a role that fits where you know someone, and how many people that adds up to. */
export function openDoors<C extends { peopleCount: number; fitting: number }>(warm: C[]) {
  const open = warm.filter((c) => c.fitting > 0);
  return { open, people: open.reduce((n, c) => n + c.peopleCount, 0) };
}

/** "Remote (Afghanistan, Australia, ... 30 countries)" -> "Remote (India, Afghanistan, Australia and 27 more)": long country lists crowd the job page.
 * Brackets can nest ("Cocos (Keeling) Islands"), so the outer group is found by counting, not by a pattern. */
export function shortPlace(location: string, keep = 3): string {
  let out = "";
  let depth = 0;
  let inner = "";
  for (const ch of location) {
    if (ch === "(") {
      if (depth > 0) inner += ch;
      depth++;
    } else if (ch === ")" && depth > 0) {
      depth--;
      if (depth > 0) inner += ch;
      else {
        out += `(${shortList(inner, keep)})`;
        inner = "";
      }
    } else if (depth > 0) inner += ch;
    else out += ch;
  }
  // An unclosed bracket: leave the rest as it was.
  return depth > 0 ? out + "(" + inner : out;
}

function shortList(inner: string, keep: number): string {
  // Split on commas outside nested brackets.
  const items: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of inner) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      items.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  items.push(cur.trim());
  const list = items.filter(Boolean);
  if (list.length <= keep + 1) return inner;
  const india = list.findIndex((p) => /^india$/i.test(p));
  const ordered = india > 0 ? [list[india], ...list.filter((_, i) => i !== india)] : list;
  return `${ordered.slice(0, keep).join(", ")} and ${list.length - keep} more`;
}

/** A real name, not empty or a placeholder the AI wrote ("Not specified", "Unknown", "N/A"). */
export const named = (w: string) => !!w.trim() && !/^(unknown|n\/?a|none|not (specified|mentioned|listed|available|provided|stated)|unspecified|-+)$/i.test(w.trim());
