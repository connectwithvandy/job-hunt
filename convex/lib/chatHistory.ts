/**
 * What part of a chat goes to the AI with each reply (4 Dec 2026, to cut the chat's AI cost; owner OK'd 2 Dec).
 * Short chats and mock interviews send up to the last 30 messages, as before. Past 20 messages, the older ones are
 * folded into a short summary written by the cheap model, and only the summary plus the newest messages go along.
 * The summary is redone once 20 messages pile up after it, so a reply sends 10 to 20 messages, never all of them.
 */
type Msg = { role: "user" | "assistant"; text: string };

export const FULL_WINDOW = 30;
export const SUMMARISE_AFTER = 20;
export const KEEP_RECENT = 10;

export type Plan =
  /** Send these messages as they are; no summary needed. */
  | { kind: "plain"; history: Msg[] }
  /** Send the stored summary plus these messages. */
  | { kind: "summary"; summary: string; history: Msg[] }
  /** Fold `fold` (on top of `previous`, if any) into a new summary covering the first `upTo` messages, then send it plus `history`. */
  | { kind: "refresh"; previous: string | null; fold: Msg[]; upTo: number; history: Msg[] };

/** `past` is the chat without the reply being written; `summaryUpTo` is how many of its first messages the summary covers. */
export function planHistory(past: Msg[], stored: { summary?: string; summaryUpTo?: number }, practice: boolean): Plan {
  if (practice || past.length <= SUMMARISE_AFTER) return { kind: "plain", history: past.slice(-FULL_WINDOW) };
  const upTo = stored.summary ? Math.min(stored.summaryUpTo ?? 0, past.length) : 0;
  if (stored.summary && past.length - upTo <= SUMMARISE_AFTER) return { kind: "summary", summary: stored.summary, history: past.slice(upTo) };
  const cut = past.length - KEEP_RECENT;
  return { kind: "refresh", previous: stored.summary ?? null, fold: past.slice(upTo, cut), upTo: cut, history: past.slice(cut) };
}
