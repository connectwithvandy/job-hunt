"use client";

// The last two days of the free trial: a real countdown to when the AI tools stop (lib/trial.ts lockAt), and one
// pop-up on the last day saying what they have, what stops, and the plans. 30 Nov: trial members ran out with no
// moment in the app that said so; the emails alone didn't move them. Every number here is real: India's 2023 rules
// on tricky design ban fake deadlines and fake "places left".

import Link from "next/link";
import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { PLANS } from "../../convex/lib/plans";

const HOUR = 3_600_000;
/** The countdown shows in the last two days only; before that the plain "Trial day N" is enough. */
export const COUNTDOWN_FROM = 48 * HOUR;

/** "1 day 14 h", "14 h", "40 min": how long until the trial ends. */
export function timeLeft(ms: number) {
  if (ms < HOUR) return `${Math.max(1, Math.ceil(ms / 60_000))} min`;
  const hours = Math.floor(ms / HOUR);
  const days = Math.floor(hours / 24);
  return days ? `${days} day${days > 1 ? "s" : ""}${hours % 24 ? ` ${hours % 24} h` : ""}` : `${hours} h`;
}

/** Now, ticking once a minute, so a countdown on the page stays right while it's open. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** The trial's last day: shown once per trial, after any other pop-up on the page has closed. */
export function TrialEndingPopup({ locksAt, strong, tailored }: { locksAt: number; strong: number; tailored: number }) {
  const status = useQuery(api.payments.status);
  const [open, setOpen] = useState(false);
  const now = useNow();
  const key = `trialEndPopup:${locksAt}`;
  useEffect(() => {
    const left = locksAt - Date.now();
    if (left <= 0 || left > 24 * HOUR) return;
    try {
      if (localStorage.getItem(key)) return;
    } catch {}
    // Wait a moment and give way to another pop-up (setup guide, places): one at a time.
    const t = setInterval(() => {
      if (document.querySelector('[role="dialog"]')) return;
      clearInterval(t);
      setOpen(true);
    }, 1500);
    return () => clearInterval(t);
  }, [locksAt, key]);
  if (!open || !status) return null;
  const close = () => {
    try {
      localStorage.setItem(key, "1");
    } catch {}
    setOpen(false);
  };
  const month = status.prices.month;
  const seats = status.founding && status.foundingLeft > 0 ? status.foundingLeft : 0;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:hidden" role="dialog" aria-modal="true" aria-labelledby="trial-end-title">
      <div className="card w-full max-w-md p-6">
        <h2 id="trial-end-title" className="text-lg font-semibold">
          Your free trial ends in {timeLeft(locksAt - now)}
        </h2>
        {strong + tailored > 0 && (
          <p className="mt-3 text-sm text-ink-2">
            So far you have {strong} strong {strong === 1 ? "match" : "matches"}
            {tailored ? ` and ${tailored} tailored ${tailored === 1 ? "CV" : "CVs"}` : ""}. All of it stays yours.
          </p>
        )}
        <p className="mt-3 text-sm text-ink-2">
          After that, the free plan keeps your daily jobs and tracker, with 3 AI scores a day. New tailored CVs, notes and interview practice
          need a plan.
        </p>
        {seats > 0 && (
          <p className="mt-3 text-sm text-ink-2">
            Founding price: ₹{month.rupees} a month, kept for as long as you stay. {seats} of {PLANS.foundingSeats} places left.
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/billing" className="btn btn-primary" onClick={close}>
            See plans
          </Link>
          <button type="button" className="text-sm text-ink-3 hover:text-ink" onClick={close}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
