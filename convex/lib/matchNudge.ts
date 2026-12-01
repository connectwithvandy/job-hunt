// The daily win-back email (growth.sendMatchNudges): members with a 70+ match who have never tailored a CV.
// 2 Dec 2026: 186 people scored jobs but only 38 tailored one, and nobody pays before they see a tailored CV.

const DAY = 86_400_000;

/** A match this strong is worth a tailored CV (same bar as lib/email.ts STRONG). */
export const MATCH_FROM = 70;
/** At most one of these emails a week per person, so it never feels like spam. */
export const MATCH_GAP = 7 * DAY;
/** Only people who opened JobPipe in the last 14 days: older ones get other emails. */
export const MATCH_ACTIVE = 14 * DAY;
/** Stop after 4 emails (about a month) if they still haven't tailored. */
export const MATCH_MAX = 4;

export type MatchState = { at?: number; job?: string; count?: number };

/** Is this person due the email today, given their best untailored match? */
export function matchNudgeDue(state: MatchState, best: { id: string; score: number } | undefined, now: number) {
  if (!best || best.score < MATCH_FROM) return false;
  if ((state.count ?? 0) >= MATCH_MAX) return false;
  if (state.at && now - state.at < MATCH_GAP) return false;
  // Never the same job twice: a new best match has to have come in since the last one.
  if (state.job === best.id) return false;
  return true;
}
