"use client";

import { isInternalAccount } from "../../../convex/lib/internalAccounts";
import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useState, useTransition } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { PageHead } from "@/components/bits";
import { errorMessage } from "@/lib/errors";
import { Loading } from "@/components/Loading";
import { ActionButton, attempt, Feedback, type ActionState } from "@/components/ui";
import { usePageTitle } from "@/lib/usePageTitle";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "people", label: "People" },
  { key: "partners", label: "Partners" },
  { key: "codes", label: "Promo codes" },
  { key: "feedback", label: "Feedback" },
] as const;

/** The owner's admin centre: who's waiting, who's using JobPipe and what people say. Errors are still saved (errors:recent) but have no tab: the owner asks Claude about them (29 Nov). */
export default function AdminCentre() {
  usePageTitle("Admin");
  const me = useQuery(api.users.me);
  const list = useQuery(api.access.list, me?.isOwner ? {} : "skip");
  const feedback = useQuery(api.feedback.list, me?.isOwner ? {} : "skip");
  const setSolved = useMutation(api.feedback.setSolved);
  const reviews = useQuery(api.cvReviews.list, me?.isOwner ? {} : "skip");
  const surveys = useQuery(api.surveys.list, me?.isOwner ? {} : "skip");
  const partners = useQuery(api.access.partners, me?.isOwner ? {} : "skip");
  const setApproved = useMutation(api.access.setApproved);
  const setRejected = useMutation(api.access.setRejected);
  const addPaidTime = useMutation(api.access.addPaidTime);
  const clearPaidTime = useMutation(api.access.clearPaidTime);
  const approveMany = useMutation(api.access.approveMany);
  const resetPassword = useAction(api.access.resetPassword);
  const [reset, setReset] = useState<{ email: string; password: string } | null>(null);
  const [picked, setPicked] = useState<Set<Id<"access">>>(new Set());
  const count = useAction(api.stats.funnel);
  const [usageError, setUsageError] = useState("");
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof count>> | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("overview");
  // Usage reads everyone's jobs, so it loads once when the owner opens the page, then on "Count again".
  const isOwner = !!me?.isOwner;
  useEffect(() => {
    if (isOwner) count({}).then(setUsage, (err) => setUsageError(errorMessage(err)));
  }, [isOwner, count]);
  if (!me) return <Loading />;
  if (!me.isOwner) return <p className="text-ink-2">Only the owner can see the waitlist.</p>;
  if (!list) return <Loading />;

  const row = (a: Doc<"access">, approve: boolean) => (
    <li key={a._id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3">
      <label className="flex items-center gap-3">
        {approve && (
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={picked.has(a._id)}
            onChange={(e) => {
              const next = new Set(picked);
              if (e.target.checked) next.add(a._id);
              else next.delete(a._id);
              setPicked(next);
            }}
          />
        )}
        <div>
          <div className="font-medium">
            {a.name ? `${a.name} · ${a.email}` : a.email || "No email"}
            {a.partner && <span className="ml-2 rounded-full bg-line px-2 py-0.5 text-xs font-normal text-ink-2">{a.partner.name}</span>}
            {a.invitedBy && (
              <span className="ml-2 rounded-full bg-soft px-2 py-0.5 text-xs font-normal text-ink-2">
                invited by {[...list.approved, ...list.waiting].find((x) => x.userId === a.invitedBy)?.email ?? "a member"}
              </span>
            )}
          </div>
          <div className="text-xs text-ink-3">
            {[approve && !a.role ? "Left at setup, no role given" : a.role, `Signed up ${new Date(a._creationTime).toLocaleDateString()}`, approve && a.source && `from ${a.source}`, !approve && (a.welcomedAt ? "Welcome email sent" : list.emailOn ? "Welcome email not sent yet" : ""), !approve && (a.paidUntil ? `Paid until ${new Date(a.paidUntil).toLocaleDateString()}` : "Not paid")]
              .filter(Boolean)
              .join(" · ")}
            {a.linkedin && (
              <>
                {" · "}
                <a className="underline" href={a.linkedin.startsWith("http") ? a.linkedin : `https://${a.linkedin}`} target="_blank" rel="noreferrer">
                  LinkedIn
                </a>
              </>
            )}
          </div>
          {a.note && <div className="mt-1 text-xs text-ink-2">Note: “{a.note}”</div>}
          {!approve && usage && <UsageLine now={usage.now} u={usage.usage.find((u) => u.accessId === a._id)} />}
        </div>
      </label>
      {approve ? (
        // Waiting rows: "Let in" stays out front; the rarer actions sit behind the "⋯", like the Let in table (4 Dec).
        <div className="flex items-center gap-1">
          {!a.rejected && (
            <ActionButton size="sm" variant="primary" run={async () => {
                await setApproved({ accessId: a._id, approved: true });
                if (a.email && !list.emailOn) window.location.href = welcomeEmail([a.email]);
              }}>
              Let in
            </ActionButton>
          )}
          <details className="relative">
            <summary className="cursor-pointer list-none rounded px-2 py-1 text-ink-3 hover:bg-line hover:text-ink" aria-label={`More for ${a.email}`}>
              ⋯
            </summary>
            <div className="card absolute right-0 z-10 mt-1 flex w-48 flex-col items-stretch gap-1 p-2">{buttons(a, approve, true)}</div>
          </details>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">{buttons(a, approve)}</div>
      )}
    </li>
  );

  // The actions on one person. On the Let in table they sit behind the "⋯" on each row.
  const buttons = (a: Doc<"access">, approve: boolean, inMenu = false) => (
    <>
      <ActionButton size="sm" variant="ghost" run={async () => {
          if (!window.confirm(`Give ${a.email} a new password? Their old one stops working and they're signed out.`)) return;
          setReset(await resetPassword({ accessId: a._id }));
        }}>
        Reset password
      </ActionButton>
      {!approve && (
        <ActionButton size="sm" variant="ghost" run={async () => {
            if (!window.confirm(`Add 3 months of paid time for ${a.email}? Only for someone paid for outside the app.`)) return;
            await addPaidTime({ accessId: a._id });
          }}>
          Add 3 months paid
        </ActionButton>
      )}
      {!approve && !!a.paidUntil && (
        <ActionButton size="sm" variant="ghost" run={async () => {
            if (!window.confirm(`Remove all paid time for ${a.email}? If their free trial is over, their AI tools stop.`)) return;
            await clearPaidTime({ accessId: a._id });
          }}>
          Clear paid time
        </ActionButton>
      )}
      {approve && !a.rejected && (
        <ActionButton size="sm" variant="ghost" run={async () => {
            if (!window.confirm(`Turn down ${a.email}? They'll see a short "not this round" note. You can let them in later.`)) return;
            await setRejected({ accessId: a._id, rejected: true });
          }}>
          Reject
        </ActionButton>
      )}
      {!(inMenu && !a.rejected) && (
        <ActionButton size="sm" variant={approve ? "primary" : "ghost"} run={async () => {
            if (!approve && !window.confirm(`Remove ${a.email}'s access? Their saved jobs stay, but they can't use JobPipe.`)) return;
            await setApproved({ accessId: a._id, approved: approve });
            // With email on, JobPipe sends the welcome itself. Without it, open your email app with the note ready.
            if (approve && a.email && !list.emailOn) window.location.href = welcomeEmail([a.email]);
          }}>
          {approve ? "Let in" : "Remove access"}
        </ActionButton>
      )}
    </>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHead
        title="Admin"
        sub={`Only you see this. Anyone who picks a sales role at signup gets in straight away; people who pick "Other" wait for you. ${
          list.emailOn
            ? "Letting someone in sends them a personal \"you're in\" email from vandana@jobpipe.in."
            : "Letting someone in opens your email app with a note to tell them. (Automatic email is off until RESEND_API_KEY is set.)"
        }`}
      />
      <div className="mb-8 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.key} type="button" className={`btn btn-sm ${tab === t.key ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab(t.key)}>
            {t.label}
            {t.key === "people" && list.waiting.length > 0 ? ` (${list.waiting.length} waiting)` : ""}
          </button>
        ))}
      </div>
      {usageError && <p className="mb-3 text-sm text-bad">Couldn&apos;t count usage: {usageError}</p>}
      {tab === "overview" && <Overview list={list} usage={usage} ownerEmail={me?.email} count={async () => setUsage(await count({}))} />}
      {tab === "partners" && <Partners groups={partners} usage={usage} />}
      {tab === "codes" && <PromoCodes />}
      {tab === "people" && (
        <>
      {reset && (
        <div className="card mb-6 space-y-2 p-5 text-sm">
          <p>
            New password for <b>{reset.email}</b>: <code className="rounded bg-line px-1.5 py-0.5 font-mono">{reset.password}</code>
          </p>
          <p className="text-ink-2">It&apos;s shown only once. Send it to them; they sign in with it as usual.</p>
          <div className="flex gap-3">
            <a className="btn btn-primary btn-sm" href={passwordEmail(reset.email, reset.password)}>
              Email it to them
            </a>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReset(null)}>
              Done
            </button>
          </div>
        </div>
      )}
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-medium text-ink-2">Waiting ({list.waiting.length})</h2>
        {list.waiting.length > 1 && (
          <button
            type="button"
            className="text-sm text-ink-3 underline hover:text-ink"
            onClick={() => setPicked(picked.size === list.waiting.length ? new Set() : new Set(list.waiting.map((a) => a._id)))}
          >
            {picked.size === list.waiting.length ? "Clear" : "Select all"}
          </button>
        )}
        {picked.size > 0 && (
          <ActionButton
            size="sm"
            variant="primary"
            run={async () => {
              const emails = await approveMany({ accessIds: [...picked] });
              setPicked(new Set());
              // Without email on: one note to everyone, each hidden from the others.
              if (emails.length && !list.emailOn) window.location.href = welcomeEmail(emails);
            }}
          >
            Let in {picked.size} {picked.size === 1 ? "person" : "people"}
          </ActionButton>
        )}
      </div>
      {list.waiting.length ? <ul className="mb-10">{list.waiting.map((a) => row(a, true))}</ul> : <p className="mb-10 text-sm text-ink-3">Nobody waiting.</p>}
      {list.rejected.length > 0 && (
        <details className="mb-10">
          <summary className="mb-2 cursor-pointer text-sm font-medium text-ink-2">Turned down ({list.rejected.length})</summary>
          <ul>{list.rejected.map((a) => row(a, true))}</ul>
        </details>
      )}
      <div className="mb-2 flex items-center gap-3">
        <h2 className="text-sm font-medium text-ink-2">Let in ({list.approved.length})</h2>
        <CountButton count={async () => setUsage(await count({}))} done={!!usage} />
      </div>
      {list.approved.length ? (
        <PeopleTable
          rows={list.approved}
          usage={usage}
          inviter={(id) => [...list.approved, ...list.waiting].find((x) => x.userId === id)?.email ?? "a member"}
          actions={(a) => buttons(a, false)}
        />
      ) : (
        <p className="text-sm text-ink-3">Nobody yet.</p>
      )}
        </>
      )}
      {tab === "feedback" && (
        <>
      <details className="mb-10">
      <summary className="mb-2 cursor-pointer text-sm font-medium text-ink-2">Free CV reviews ({reviews?.length ?? 0})</summary>
      {reviews?.length ? (
        <ul>
          {reviews.map((r) => (
            <li key={r._id} className="border-b border-line py-2 text-sm">
              {r.email} · {r.role} · <b>{r.score}</b>/100 · <span className="text-ink-3">{new Date(r._creationTime).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-3">Nobody yet. They come from jobpipe.in/cv-review.</p>
      )}
      </details>
      <h2 className="mt-10 mb-2 text-sm font-medium text-ink-2">
        Help messages and feedback ({feedback?.filter((f) => !f.solvedAt).length ?? 0} open of {feedback?.length ?? 0})
      </h2>
      {feedback?.length ? (
        <ul>
          {feedback.map((f) => (
            <li key={f._id} className={`border-b border-line text-sm ${f.solvedAt ? "opacity-60" : ""}`}>
              <details>
                <summary className="flex cursor-pointer items-center gap-3 py-2">
                  <span className="min-w-0 flex-1 truncate">{f.text}</span>
                  <span className="shrink-0 text-xs text-ink-3">
                    {f.email} · {new Date(f._creationTime).toLocaleDateString()}
                  </span>
                </summary>
                <p className="whitespace-pre-wrap pb-2">{f.text}</p>
                <p className="flex flex-wrap items-center gap-3 pb-3 text-xs text-ink-3">
                  <span>{f.page} · {new Date(f._creationTime).toLocaleString()}</span>
                  {f.email && (
                    <a className="underline hover:text-ink" href={`mailto:${f.email}?subject=${encodeURIComponent("Re: your JobPipe question")}`}>
                      Reply by email
                    </a>
                  )}
                  <button type="button" className="underline hover:text-ink" onClick={() => void setSolved({ id: f._id, solved: !f.solvedAt })}>
                    {f.solvedAt ? "Solved · open again" : "Mark solved"}
                  </button>
                </p>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-3">Nothing yet.</p>
      )}
      <SurveyAnswers rows={surveys} />
        </>
      )}
    </div>
  );
}

const SURVEY_LABELS = { found_jobs: "Day 3 · finding good jobs?", recommend: "Day 12 · recommend, 0 to 10", interviews: "Monthly · interviews yet?" } as const;

/** What people answered in the timed pop-up: a quick summary, then each answer. */
function SurveyAnswers({ rows }: { rows: Doc<"surveyAnswers">[] | undefined }) {
  const answered = (rows ?? []).filter((r) => !r.skipped);
  const scores = answered.filter((r) => r.score !== undefined).map((r) => r.score!);
  const average = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : null;
  const tally = (kind: "found_jobs" | "interviews") => {
    const counts = new Map<string, number>();
    for (const r of answered) if (r.kind === kind && r.choice) counts.set(r.choice, (counts.get(r.choice) ?? 0) + 1);
    return [...counts].map(([c, n]) => `${c}: ${n}`).join(" · ") || "none yet";
  };
  return (
    <section className="mt-10">
      <h2 className="mb-2 text-sm font-medium text-ink-2">Pop-up answers ({answered.length} answered, {(rows?.length ?? 0) - answered.length} closed)</h2>
      <ul className="mb-3 grid gap-1 text-sm">
        <li>Finding good jobs: {tally("found_jobs")}</li>
        <li>Recommend: {average ? `${average} average from ${scores.length}` : "none yet"}</li>
        <li>Interviews: {tally("interviews")}</li>
      </ul>
      {answered.length ? (
        <details>
        <summary className="cursor-pointer text-sm text-ink-3">Show each answer</summary>
        <ul>
          {answered.map((r) => (
            <li key={r._id} className="flex items-center gap-3 border-b border-line py-2 text-sm" title={r.note ?? undefined}>
              <span className="shrink-0 text-ink-3">{SURVEY_LABELS[r.kind]}:</span>
              <b className="shrink-0">{r.score ?? r.choice}</b>
              <span className="min-w-0 flex-1 truncate">{r.note}</span>
              <span className="shrink-0 text-xs text-ink-3">
                {r.email} · {new Date(r._creationTime).toLocaleDateString()}
              </span>
            </li>
          ))}
        </ul>
        </details>
      ) : (
        <p className="text-sm text-ink-3">Nothing yet. The first questions go out on people&apos;s second day.</p>
      )}
    </section>
  );
}

/** The "Count" button. Counting reads everyone's jobs, so it runs only when you click. */
function CountButton({ count, done }: { count: () => Promise<void>; done: boolean }) {
  const [state, setState] = useState<ActionState>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => start(async () => setState(await attempt(count)))}>
        {pending ? "Counting…" : done ? "Count again" : "Show usage"}
      </button>
      <Feedback state={state} />
    </>
  );
}

/** One person's usage: when they were last on, and what they've done. */
function UsageLine({ now, u }: { now: number; u?: { lastSeenAt?: number; setUp: boolean; jobs: number; scored: number; tailored: number; applied: number } }) {
  if (!u) return null;
  const days = u.lastSeenAt ? Math.floor((now - u.lastSeenAt) / 86_400_000) : null;
  const seen = days === null ? "Never opened the app" : days === 0 ? "Last on today" : days === 1 ? "Last on yesterday" : `Last on ${days} days ago`;
  const parts = u.setUp ? [`${u.jobs} jobs found`, `${u.scored} scored`, `${u.tailored} CVs tailored`, `${u.applied} applied`] : ["Hasn't finished setup"];
  return <div className={`mt-0.5 text-xs ${days === null || days > 3 ? "text-red-500" : "text-ink-2"}`}>{[seen, ...parts].join(" · ")}</div>;
}

/** The numbers at a glance: who's waiting, who's using it, who's gone quiet, who paid. Then the step-by-step funnel. */
function Overview({ list: all, usage, ownerEmail, count }: { list: { waiting: Doc<"access">[]; approved: Doc<"access">[] }; usage: { usage: { lastSeenAt?: number }[]; steps: { step: string; people: number }[]; now: number } | null; ownerEmail?: string; count: () => Promise<void> }) {
  // Your own account and your test accounts aren't members, so they don't count (the funnel leaves them out too).
  const member = (a: Doc<"access">) => !a.internal && !isInternalAccount(a.email, ownerEmail ? [ownerEmail] : []);
  const list = { waiting: all.waiting.filter(member), approved: all.approved.filter(member) };
  const day = 86_400_000;
  const active = usage ? usage.usage.filter((u) => u.lastSeenAt && usage.now - u.lastSeenAt < 7 * day).length : null;
  const quiet = usage ? usage.usage.filter((u) => !u.lastSeenAt || usage.now - u.lastSeenAt > 3 * day).length : null;
  // Partner people have paid time too, but nobody paid us in the app for it, so they're counted on their own.
  const paid = usage ? list.approved.filter((a) => (a.paidUntil ?? 0) > usage.now && !a.partner).length : null;
  const partnered = list.approved.filter((a) => a.partner).length;
  const seats = useQuery(api.access.partnerSeats) ?? 0;
  const tiles = [
    { label: "Waiting to be let in", value: list.waiting.length },
    { label: "Let in", value: list.approved.length },
    { label: "Used it in the last 7 days", value: active },
    { label: "Quiet 3+ days or never opened", value: quiet },
    { label: "Paid in the app", value: paid },
    // Places partners paid for vs people who signed up: "4" alone read as a missing person (19 Nov, Aryama not signed up yet).
    ...(partnered || seats ? [{ label: seats ? `of ${seats} partner places signed up` : "Through a partner", value: partnered }] : []),
  ];
  return (
    <>
      <div className="mb-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <div className="text-2xl font-semibold tabular-nums">{t.value ?? "…"}</div>
            <div className="text-xs text-ink-3">{t.label}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink-3">The People tab shows each person&apos;s usage. Red means quiet 3+ days: worth a nudge.</p>
      <Funnel rows={usage?.steps ?? null} count={count} />
    </>
  );
}

type PartnerGroup = {
  name: string;
  url: string;
  people: { email: string; firstName?: string; from: number; until: number; welcomedAt?: number; remindedAt?: number; appliedAt?: number; accessId?: Id<"access"> }[];
};
type UsageData = { usage: { accessId: Id<"access">; lastSeenAt?: number; setUp: boolean; jobs: number; scored: number; tailored: number; applied: number }[]; now: number };

/** Each partner's people: did the welcome go out, did they sign up, and what they've done since. */
function Partners({ groups, usage }: { groups: PartnerGroup[] | undefined; usage: UsageData | null }) {
  if (!groups) return <Loading />;
  if (!groups.length) return <p className="text-sm text-ink-3">No partner deals yet.</p>;
  const day = (at: number) => new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return (
    <>
      {groups.map((g) => {
        const signedUp = g.people.filter((p) => p.appliedAt).length;
        const setUp = g.people.filter((p) => usage?.usage.find((u) => u.accessId === p.accessId)?.setUp).length;
        return (
          <section key={g.name} className="mb-10">
            <h2 className="mb-1 text-sm font-medium text-ink-2">
              <a className="underline" href={g.url} target="_blank" rel="noreferrer">
                {g.name}
              </a>{" "}
              · {g.people.length} people · {signedUp} signed up · {usage ? `${setUp} set up` : "counting…"}
            </h2>
            <ul>
              {g.people.map((p) => (
                <li key={p.email} className="border-b border-line py-3">
                  <div className="font-medium">{p.firstName ? `${p.firstName} · ${p.email}` : p.email}</div>
                  <div className="text-xs text-ink-3">
                    {[
                      `${day(p.from)} to ${day(p.until)}`,
                      p.welcomedAt ? `Welcome sent ${day(p.welcomedAt)}` : "Welcome not sent yet",
                      p.remindedAt && `Reminder sent ${day(p.remindedAt)}`,
                      p.appliedAt ? `Signed up ${day(p.appliedAt)}` : "Hasn't signed up",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  {usage && p.accessId && <UsageLine now={usage.now} u={usage.usage.find((u) => u.accessId === p.accessId)} />}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/** How far the people you let in have got. */
function Funnel({ rows, count }: { rows: { step: string; people: number }[] | null; count: () => Promise<void> }) {
  return (
    <section className="mt-10">
      <div className="mb-2 flex items-center gap-3">
        <h2 className="text-sm font-medium text-ink-2">How far people get</h2>
        <CountButton count={count} done={!!rows} />
      </div>
      {rows && (
        <ol className="grid gap-1 text-sm">
          {rows.map((r) => (
            <li key={r.step} className="flex max-w-sm justify-between border-b border-line py-1.5">
              <span>{r.step}</span>
              <span className="tabular-nums">{r.people}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** A mailto: link for a "you're in" note, opened in your own email app. Several people go in Bcc, hidden from each other. */
function welcomeEmail(to: string[]) {
  const subject = "You're in: JobPipe";
  const body = `Hi,

You're off the JobPipe waitlist. Sign in at https://jobpipe.in with ${to.length === 1 ? to[0] : "the email you signed up with"} and you'll go straight in.

Upload your CV, pick the roles you want, and it'll find and score jobs for you.
`;
  const params = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return to.length === 1 ? `mailto:${encodeURIComponent(to[0])}?${params}` : `mailto:?bcc=${to.map(encodeURIComponent).join(",")}&${params}`;
}

/** A mailto: link carrying someone's new password, opened in your own email app. */
function passwordEmail(to: string, password: string) {
  const subject = "Your new JobPipe password";
  const body = `Hi,

Here's a new password for JobPipe: ${password}

Sign in at https://jobpipe.in with ${to} and this password.
`;
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Discount codes: make one for a partner or a special case, see how many are used, switch one off. */
function PromoCodes() {
  const codes = useQuery(api.payments.promoList);
  const create = useMutation(api.payments.createPromo);
  const setActive = useMutation(api.payments.setPromoActive);
  const [form, setForm] = useState({ code: "", percentOff: 100, month: false, pass: true, maxUses: 10, days: 30, note: "" });
  const [state, setState] = useState<ActionState>(null);
  const [now] = useState(() => Date.now());
  const plans = [...(form.month ? (["month"] as const) : []), ...(form.pass ? (["pass"] as const) : [])];
  return (
    <section className="space-y-6">
      <form
        className="card space-y-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setState(
            await attempt(async () => {
              const code = await create({ code: form.code, percentOff: form.percentOff, plans: [...plans], maxUses: form.maxUses, days: form.days || undefined, note: form.note });
              setForm({ ...form, code: "", note: "" });
              return `Made ${code}. Members type it on Plan & billing.`;
            }),
          );
        }}
      >
        <h2 className="font-medium">Make a code</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Code
            <input className="field uppercase" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="SAASPIRE" />
          </label>
          <label className="text-sm">
            Who it&apos;s for (only you see this)
            <input className="field" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="SaasPire batch 2" />
          </label>
          <label className="text-sm">
            % off (100 = free)
            <input className="field" type="number" min={1} max={100} value={form.percentOff} onChange={(e) => setForm({ ...form, percentOff: Number(e.target.value) })} />
          </label>
          <label className="text-sm">
            How many people can use it
            <input className="field" type="number" min={1} max={1000} value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: Number(e.target.value) })} />
          </label>
          <label className="text-sm">
            Works for how many days (0 = no end)
            <input className="field" type="number" min={0} value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })} />
          </label>
          <div className="text-sm">
            Works on
            <div className="mt-2 flex gap-4">
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={form.month} onChange={(e) => setForm({ ...form, month: e.target.checked })} /> 1 month
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={form.pass} onChange={(e) => setForm({ ...form, pass: e.target.checked })} /> 3 months
              </label>
            </div>
          </div>
        </div>
        <button className="btn btn-primary btn-sm" type="submit" disabled={!form.code.trim() || !plans.length}>
          Make code
        </button>
        <Feedback state={state} />
      </form>

      <div className="card divide-y divide-line">
        {codes === undefined ? (
          <p className="p-4 text-sm text-ink-2">Loading…</p>
        ) : codes.length === 0 ? (
          <p className="p-4 text-sm text-ink-2">No codes yet.</p>
        ) : (
          codes.map((c) => {
            const expired = !!c.expiresAt && c.expiresAt < now;
            return (
              <div key={c._id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                <div>
                  <span className="font-mono font-medium">{c.code}</span> · {c.percentOff}% off · {c.plans.map((x) => (x === "pass" ? "3 months" : "1 month")).join(", ")}
                  <div className="text-xs text-ink-3">
                    {c.uses} of {c.maxUses} used
                    {c.expiresAt ? ` · ${expired ? "ended" : "ends"} ${new Date(c.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}
                    {c.note ? ` · ${c.note}` : ""}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void setActive({ id: c._id, active: !c.active }).catch(() => {})}>
                  {c.active ? "Switch off" : "Switch on"}
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

type Usage = { accessId: Id<"access">; lastSeenAt?: number; setUp: boolean; jobs: number; scored: number; tailored: number; applied: number };
type SortKey = "name" | "signed" | "paid" | "seen" | "jobs" | "scored" | "tailored" | "applied";

/**
 * Everyone let in, one row each, so 100+ people fit on a screen (29 Nov: the old list read "like a script").
 * Click a heading to sort; the search box finds a name or email; each row's actions sit behind its "⋯".
 */
function PeopleTable({ rows, usage, inviter, actions }: { rows: Doc<"access">[]; usage: { usage: Usage[]; now: number } | null; inviter: (id: Id<"users">) => string; actions: (a: Doc<"access">) => React.ReactNode }) {
  const [q, setQ] = useState("");
  // 260+ people read like a log, so the table opens on the first 25 (4 Dec); search and sort still cover everyone.
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; up: boolean }>({ key: "signed", up: false });
  const now = usage?.now ?? 0;
  const usageOf = (a: Doc<"access">) => usage?.usage.find((u) => u.accessId === a._id);
  const day = 86_400_000;
  const value = (a: Doc<"access">, k: SortKey): string | number => {
    const u = usageOf(a);
    if (k === "name") return (a.name || a.email || "").toLowerCase();
    if (k === "signed") return a._creationTime;
    if (k === "paid") return a.paidUntil ?? 0;
    if (k === "seen") return u?.lastSeenAt ?? 0;
    return u ? u[k] : -1;
  };
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = rows
    .filter((a) => words.every((w) => `${a.name ?? ""} ${a.email ?? ""} ${a.partner?.name ?? ""}`.toLowerCase().includes(w)))
    .sort((x, y) => {
      const a = value(x, sort.key);
      const b = value(y, sort.key);
      return (a < b ? -1 : a > b ? 1 : 0) * (sort.up ? 1 : -1);
    });
  const head = (k: SortKey, label: string, right = false) => (
    <th className={`whitespace-nowrap px-2 py-2 font-medium ${right ? "text-right" : "text-left"}`}>
      <button type="button" className="hover:text-ink" onClick={() => setSort({ key: k, up: sort.key === k ? !sort.up : k === "name" })}>
        {label}
        {sort.key === k ? (sort.up ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );
  const date = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return (
    <>
      <input className="field mb-2 w-full py-1.5 text-sm sm:w-72" placeholder="Find a name or email" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-xs text-ink-3">
            <tr>
              {head("name", "Person")}
              {head("signed", "Signed up")}
              {head("paid", "Paid until")}
              {head("seen", "Last on")}
              {head("jobs", "Jobs", true)}
              {head("scored", "Scored", true)}
              {head("tailored", "CVs", true)}
              {head("applied", "Applied", true)}
              <th />
            </tr>
          </thead>
          <tbody>
            {(all || words.length ? shown : shown.slice(0, 25)).map((a) => {
              const u = usageOf(a);
              const days = u?.lastSeenAt ? Math.floor((now - u.lastSeenAt) / day) : null;
              const quiet = !!u && (days === null || days > 3);
              const paid = (a.paidUntil ?? 0) > now;
              const n = (x?: number) => (u ? (u.setUp ? x : "–") : "…");
              return (
                <tr key={a._id} className="border-b border-line align-middle">
                  <td className="max-w-[16rem] px-2 py-1.5">
                    <div className="truncate font-medium" title={a.email}>
                      {a.name || a.email || "No email"}
                    </div>
                    <div className="truncate text-xs text-ink-3">
                      {[a.name && a.email, a.partner?.name, a.invitedBy && `invited by ${inviter(a.invitedBy)}`, a.welcomedAt ? "" : "no welcome email"].filter(Boolean).join(" · ")}
                      {a.sharePostUrl && (
                        <>
                          {" · "}
                          <a className="underline" href={a.sharePostUrl} target="_blank" rel="noreferrer" title="Their post about JobPipe (gave free days)">
                            Post
                          </a>
                        </>
                      )}
                      {a.linkedin && (
                        <>
                          {" · "}
                          <a className="underline" href={a.linkedin.startsWith("http") ? a.linkedin : `https://${a.linkedin}`} target="_blank" rel="noreferrer">
                            LinkedIn
                          </a>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-2 text-ink-2">{date(a._creationTime)}</td>
                  <td className={`whitespace-nowrap px-2 ${paid ? "" : "text-ink-3"}`}>{a.paidUntil ? date(a.paidUntil) : "Not paid"}</td>
                  <td className={`whitespace-nowrap px-2 ${quiet ? "text-red-500" : "text-ink-2"}`}>
                    {!u ? "…" : days === null ? "Never" : days === 0 ? "Today" : `${days}d ago`}
                  </td>
                  <td className="px-2 text-right tabular-nums">{n(u?.jobs)}</td>
                  <td className="px-2 text-right tabular-nums">{n(u?.scored)}</td>
                  <td className="px-2 text-right tabular-nums">{n(u?.tailored)}</td>
                  <td className="px-2 text-right tabular-nums">{n(u?.applied)}</td>
                  <td className="px-1 text-right">
                    <details className="relative">
                      <summary className="cursor-pointer list-none rounded px-2 py-1 text-ink-3 hover:bg-line hover:text-ink" aria-label={`Actions for ${a.email}`}>
                        ⋯
                      </summary>
                      <div className="card absolute right-0 z-10 mt-1 flex w-48 flex-col items-stretch gap-1 p-2">{actions(a)}</div>
                    </details>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!all && !words.length && shown.length > 25 && (
        <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setAll(true)}>
          Show all {shown.length}
        </button>
      )}
      <p className="mt-2 text-xs text-ink-3">
        {shown.length} of {rows.length} · red means quiet 3+ days or never opened · &quot;–&quot; means setup not finished
      </p>
    </>
  );
}
