"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { showCompany, showTitle } from "@/lib/tidy";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useSetStatus } from "./Celebrate";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { CLOSENESS_LABEL, type ContactWithChat } from "../../convex/lib/chats";
import { applyBoard, formLink, hiringPoster, isHiringPost } from "../../convex/lib/company";
import { STATUS_LABELS } from "../../convex/lib/defaults";
import { nextFollowUp, REFERRAL_FOLLOW_UP_AFTER } from "../../convex/lib/followups";
import { tidyMessage } from "../../convex/lib/messageText";
import { setApplying } from "@/lib/applying";
import { downloadDocx, downloadLetterDocx } from "@/lib/docx";
import { timeAgo } from "./bits";
import { errorMessage } from "@/lib/errors";
import { cleanSubject, meetingEnd, parseCalendarInvite } from "@/lib/calendarInvite";
import { interviewAhead, justInterviewed } from "@/lib/replies";
import { interviewerFirstName, thankYouNote } from "@/lib/thankYou";
import { ActionButton, type ActionState, attempt, CopyAndOpen, CopyButton, Feedback, LeftToday, noteOpened, SentCheck, Spinner } from "./ui";

type JobStatus = Doc<"jobs">["status"];
type Outreach = Doc<"jobs">["outreach"][number];
type OutreachStatus = Outreach["status"];

/**
 * Gets everything ready in one click: opens the form, downloads the tailored CV and copies the
 * cover letter, so applying is the autofill bookmark, attach, paste, Submit.
 */
type ApplyJob = Doc<"jobs"> & { pack?: { resume: Parameters<typeof downloadDocx>[0]; coverLetter: string }; description?: string };

/** `bar`: the phone's sticky bar, which has room for the main button only. */
export function ApplyButton({ job, full, bar }: { job: ApplyJob; full?: boolean; bar?: boolean }) {
  return isHiringPost(job.externalId) ? <HiringPostButtons job={job} full={full} bar={bar} /> : <ApplyFormButton job={job} full={full} />;
}

function ApplyFormButton({ job, full }: { job: ApplyJob; full?: boolean }) {
  const setStatus = useMutation(api.jobs.setStatus);
  const [done, setDone] = useState("");
  const link = formLink(job.sourceUrl || job.url);
  // A job only listed on a board opens there; say which, so the sign-in page isn't a surprise.
  const board = applyBoard(link);
  if (!link) return null;
  return (
    <div className="space-y-2">
      <button
        className={`btn btn-primary ${full ? "w-full [@media(pointer:coarse)]:min-h-12" : ""}`}
        onClick={async () => {
          // Open first, inside the click, or the browser blocks the new tab.
          window.open(link, "_blank", "noreferrer");
          // Coming back to this tab asks "Did you apply?" (the strip at the top of the job page shows it): people applied
          // on the company's site and never came back to press "I've applied" (23 Nov walk: 13 of 98 ever marked one).
          noteOpened(`apply:${job._id}`);
          // So the autofill bookmark on that form knows which job's answers and CV to use.
          setApplying(job._id);
          const ready: string[] = [];
          if (job.pack) {
            await downloadDocx(job.pack.resume, `${job.pack.resume.name} CV ${job.company}`);
            ready.push("CV downloaded");
            if (job.pack.coverLetter) {
              await navigator.clipboard.writeText(job.pack.coverLetter).then(() => ready.push("cover letter copied"), () => {});
            }
          }
          if (job.status === "new") await setStatus({ jobId: job._id, status: "applying" });
          setDone(
            ready.length
              ? `${ready.join(", ")}. On the form: click your JobPipe autofill bookmark. It fills your answers and attaches the CV; check it all, then press Submit.`
              : "The form is open in a new tab. Want a CV written for this job first? Press Tailor my CV (about 2 minutes), then press Apply again and it downloads too.",
          );
        }}
      >
        {board ? `Apply on ${board} ↗` : "Apply ↗"}
      </button>
      {done && <p className="text-[13px] text-ink-2" role="status">{done}</p>}
    </div>
  );
}

/**
 * A role shared in a LinkedIn post has no form: the way in is the person who posted it. So the lime button opens
 * their profile, with the post beside it (30 Nov, owner: Apply on a post landed people on a page with no form).
 */
function HiringPostButtons({ job, full, bar }: { job: Doc<"jobs"> & { description?: string }; full?: boolean; bar?: boolean }) {
  const setStatus = useMutation(api.jobs.setStatus);
  const { name, profile } = hiringPoster(job.description);
  const first = name?.split(" ")[0];
  const started = () => {
    // Coming back asks "Did you apply?", as for a form.
    noteOpened(`apply:${job._id}`);
    if (job.status === "new") void setStatus({ jobId: job._id, status: "applying" }).catch(() => {});
  };
  const wide = full ? "w-full [@media(pointer:coarse)]:min-h-12" : "";
  return (
    <div className="space-y-2">
      <a href={profile || job.url} target="_blank" rel="noreferrer" className={`btn btn-primary ${wide}`} onClick={started}>
        {first ? `Message ${first} ↗` : "Message the poster ↗"}
      </a>
      {profile && !bar && (
        <a href={job.url} target="_blank" rel="noreferrer" className={`btn btn-secondary ${wide}`} onClick={started}>
          See post ↗
        </a>
      )}
      {!bar && <p className="text-[13px] text-ink-2">
        Shared in a LinkedIn post{name ? ` by ${name}` : ""}. Comment on the post or message {first ?? "them"} with a short note and your CV.
      </p>}
    </div>
  );
}

export function StatusSelect({ jobId, status }: { jobId: Id<"jobs">; status: JobStatus }) {
  const setStatus = useSetStatus();
  return (
    <select className="field !w-auto !py-1.5 text-sm" value={status} onChange={(e) => void setStatus({ jobId, status: e.target.value as JobStatus })}>
      {Object.entries(STATUS_LABELS).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}

export function FindJobs({ tracks }: { tracks: Doc<"tracks">[] }) {
  const findJobs = useAction(api.agent.findJobs);
  const active = tracks.filter((t) => t.status === "active");
  const [trackKey, setTrackKey] = useState(active.length > 1 ? "all" : (active[0]?.key ?? ""));
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  return (
    <div className="card p-5">
      <div className="label mb-3">Find jobs</div>
      <div className="flex flex-wrap gap-2">
        <select className="field !w-auto" value={trackKey} onChange={(e) => setTrackKey(e.target.value)}>
          {active.length > 1 && <option value="all">All roles</option>}
          {active.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
            </option>
          ))}
        </select>
        <button
          className="btn btn-primary"
          disabled={busy || !trackKey}
          onClick={() =>
            start(async () =>
              setState(
                await attempt(async () => {
                  if (trackKey !== "all") {
                    const { added, trackName, failed } = await findJobs({ trackKey });
                    return (added ? `Found ${added} new ${added === 1 ? "job" : "jobs"} for ${trackName}. Score them to see which fit.` : "No new jobs since last time.") + boardsDown(failed);
                  }
                  const results = await Promise.allSettled(active.map((t) => findJobs({ trackKey: t.key })));
                  const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
                  if (failed.length === results.length) throw failed[0].reason;
                  const added = results.reduce((n, r) => n + (r.status === "fulfilled" ? r.value.added : 0), 0);
                  const down = results.flatMap((r) => (r.status === "fulfilled" ? r.value.failed : []));
                  const note = (failed.length ? ` ${failed.length} ${failed.length === 1 ? "role" : "roles"} didn't finish; try again.` : "") + boardsDown(down);
                  return (added ? `Found ${added} new ${added === 1 ? "job" : "jobs"} across your roles. Score them to see which fit.` : "No new jobs since last time.") + note;
                }),
              ),
            )
          }
        >
          {busy && <Spinner />}
          {busy ? "Searching…" : "Search"}
        </button>
      </div>
      <p className="mt-2 text-xs text-ink-3">Searches job boards and company careers pages for every title on the role, posted in the last 30 days, in the place you chose on the Roles page.</p>
      <div className="mt-1">
        <Feedback state={busy ? null : state} />
      </div>
    </div>
  );
}

/** A star that marks a job as a favourite. Favourites sort first, and ask a few questions before their first CV. */
export function FavoriteStar({ jobId, favorite, className = "" }: { jobId: Id<"jobs">; favorite: boolean; className?: string }) {
  const setFavorite = useMutation(api.jobs.setFavorite);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={favorite}
      aria-label={favorite ? "Saved. Remove from saved" : "Save"}
      title={favorite ? "Saved: click to remove" : "Save"}
      disabled={busy}
      className={`btn-icon text-lg leading-none ${favorite ? "text-ink" : ""} ${className}`}
      onClick={async () => {
        setBusy(true);
        try {
          await setFavorite({ jobId, favorite: !favorite });
        } finally {
          setBusy(false);
        }
      }}
    >
      {favorite ? "★" : "☆"}
    </button>
  );
}

type TailorQuestion = { question: string; why: string };

/** Writes the tailored CV, cover letter and hiring-manager note from the CV you pick. */
/** `anyway` is set when the app says to skip this job: the button then says so, and writes past the warning. */
/** For a favourite, the first write asks a few questions first; once a draft exists, you can ask for them to sharpen it. */
/**
 * While the CV and cover letter are written: the stage it's likely at and the seconds so far, never a fake "done".
 * Stages are a guide by time (the writing call gives no progress back); the bar stops short of full until it returns.
 */
function WritingProgress({ letterOnly }: { letterOnly?: boolean }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const t = setInterval(() => setSecs(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const steps = letterOnly ? ["Reading the job", "Writing your cover letter"] : ["Reading the job", "Matching your experience", "Writing your CV and cover letter", "Checking every number against your CV"];
  const at = letterOnly ? (secs < 8 ? 0 : 1) : secs < 8 ? 0 : secs < 20 ? 1 : secs < 45 ? 2 : 3;
  // Climbs quickly then slows, and never reaches the end on its own.
  const pct = Math.round(92 * (1 - Math.exp(-secs / 30)));
  return (
    <div className="w-full rounded-lg bg-soft p-3 text-sm" role="status" aria-live="polite">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-medium">{steps[at]}…</span>
        <span className="text-xs text-ink-3 tabular-nums">{secs}s · usually under a minute</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-accent transition-[width] duration-1000" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-3">
        {steps.map((st, i) => (
          <li key={st} className={i < at ? "text-good" : i === at ? "text-ink" : ""}>
            {i < at ? "✓ " : ""}
            {st}
          </li>
        ))}
      </ol>
      {secs > 90 && <p className="mt-2 text-xs text-ink-2">Taking longer than usual. Keep this page open; it carries on.</p>}
    </div>
  );
}

export function TailorButton({
  jobId,
  resumes,
  defaultResumeId,
  redo,
  anyway,
  primary,
}: {
  jobId: Id<"jobs">;
  resumes: { _id: Id<"resumes">; label: string }[];
  defaultResumeId: Id<"resumes"> | null;
  redo: boolean;
  anyway?: boolean;
  /** The page's one lime button (the empty tailored-CV page). */
  primary?: boolean;
}) {
  const tailor = useAction(api.agent.tailor);
  const getQuestions = useAction(api.agent.tailorQuestions);
  const addFacts = useMutation(api.users.addFacts);
  const [resumeId, setResumeId] = useState(defaultResumeId ?? resumes[0]?._id);
  const [feedback, setFeedback] = useState("");
  // Null until asked for; then the questions shown, with your answers.
  const [questions, setQuestions] = useState<TailorQuestion[] | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  const [letterRun, setLetterRun] = useState(false);

  const write = async (letterOnly?: boolean) => {
    setLetterRun(!!letterOnly);
    await tailor({ jobId, resumeId, feedback: redo ? feedback : undefined, anyway, letterOnly });
    setFeedback("");
    setQuestions(null);
    setAnswers([]);
  };
  /** Fetches the questions; returns how many there are. */
  const ask = async () => {
    setAsking(true);
    try {
      const qs = await getQuestions({ jobId, resumeId });
      setQuestions(qs);
      setAnswers(qs.map(() => ""));
      return qs.length;
    } finally {
      setAsking(false);
    }
  };
  const run = (fn: () => Promise<string | void>) => start(async () => setState(await attempt(fn)));

  const picker = resumes.length > 1 && (
    <label className="flex min-w-0 max-w-full items-center gap-2 text-sm text-ink-2">
      From
      <select className="field !w-auto min-w-0 max-w-full truncate !py-1.5 text-sm" value={resumeId} onChange={(e) => setResumeId(e.target.value as Id<"resumes">)}>
        {resumes.map((r) => (
          <option key={r._id} value={r._id}>
            {r.label}
          </option>
        ))}
      </select>
    </label>
  );

  if (questions?.length) {
    return (
      <div className="w-full space-y-3">
        {picker}
        <p className="text-sm text-ink-2">A few questions first, about what this job asks for that your CV doesn&apos;t show yet. Answer only what&apos;s true, with a number if you have one; leave the rest blank. Your answers are kept for every job, and you can edit them on the CVs page.</p>
        {questions.map((q, i) => (
          <label key={i} className="block">
            <span className="text-sm font-medium">{q.question}</span>
            <textarea className="field mt-1 h-16 text-sm" value={answers[i] ?? ""} onChange={(e) => setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))} />
            <span className="mt-0.5 block text-xs text-ink-3">{q.why}</span>
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="btn btn-secondary btn-sm"
            disabled={busy || !resumeId}
            onClick={() =>
              run(async () => {
                const answered = questions.map((q, i) => ({ question: q.question, answer: (answers[i] ?? "").trim() })).filter((a) => a.answer);
                if (answered.length) await addFacts({ facts: answered });
                await write();
              })
            }
          >
            {busy && <Spinner />}
            {busy ? "Writing…" : redo ? "Rewrite it" : "Write it"}
          </button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => (redo ? setQuestions(null) : run(() => write()))}>
            {redo ? "Not now" : "Skip questions"}
          </button>
          <LeftToday kind="cvsLeft" label="tailored CVs" />
          <Feedback state={busy ? null : state} />
        </div>
        {busy && <WritingProgress letterOnly={letterRun} />}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {picker}
      {redo && (
        <label className="block w-full">
          <span className="label">What should change? (optional)</span>
          <textarea
            className="field mt-1 h-20 text-sm"
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="e.g. Lead with my enterprise deals, make the summary shorter, sound less formal in the cover letter"
          />
        </label>
      )}
      <button
        className={`btn btn-sm ${primary ? "btn-primary" : "btn-secondary"}`}
        disabled={busy || asking || !resumeId}
        onClick={() =>
          run(async () => {
            // A job's first CV starts with up to three questions on what the job needs and your CV doesn't show yet.
            // Every job since 27 Nov (was starred only; 2 of 138 had ever answered). None worth asking, or it fails: straight to writing.
            if (!redo && questions === null && (await ask().catch(() => 0))) return;
            await write();
          })
        }
      >
        {(busy || asking) && <Spinner />}
        {asking
          ? "Reading the job…"
          : busy
            ? "Writing…"
            : redo
              ? feedback.trim()
                ? "Rewrite with my changes"
                : "Write them again"
              : anyway
                ? "Write it anyway"
                : "Tailor my CV"}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy || asking || !resumeId} onClick={() => run(() => write(true))}>
        {redo ? "Rewrite just the cover letter" : "Just the cover letter"}
      </button>
      {redo && (
        <button
          type="button"
          className="text-sm text-ink-2 underline hover:text-ink"
          disabled={busy || asking}
          onClick={() => run(async () => ((await ask()) ? undefined : "Nothing to ask: your CV and answers already cover this job."))}
        >
          {asking ? "Reading the job…" : "Answer a few questions to sharpen it"}
        </button>
      )}
      <LeftToday kind="cvsLeft" label="tailored CVs" />
      <Feedback state={busy ? null : state} />
      {busy && !asking && <WritingProgress letterOnly={letterRun} />}
    </div>
  );
}

/**
 * The tailored CV or cover letter page before one is written: the button to write it right there, with what's left
 * today, instead of a dead end that only said "Back to the job" (27 Nov review). The page fills in when it's done.
 */
export function EmptyPack({ jobId, kind, job }: { jobId: Id<"jobs">; kind: "cv" | "letter"; job?: { title: string; company: string } }) {
  const me = useQuery(api.users.me);
  return (
    <div className="card mx-auto mt-6 max-w-xl p-6 sm:p-8">
      {job && <p className="row-meta mb-1">{showTitle(job.title)} · {showCompany(job.company)}</p>}
      <h1 className="h2">{kind === "cv" ? "No tailored CV for this job yet" : "No cover letter for this job yet"}</h1>
      <p className="mt-1 text-[15px] text-ink-2">
        {kind === "cv"
          ? "JobPipe rewrites your CV for this job in about 2 minutes, with a cover letter. It never invents facts."
          : "Write one with a tailored CV, or just the letter on its own. About 2 minutes."}
      </p>
      <div className="mt-5">
        {me ? <TailorButton jobId={jobId} resumes={me.resumes} defaultResumeId={me.defaultResumeId} redo={false} primary /> : <Spinner />}
      </div>
      <p className="mt-3 text-[13px] text-ink-3">A CV and its cover letter count as one.</p>
      <Link href={`/jobs/${jobId}`} className="btn-text -ml-1 mt-3 inline-flex min-h-11 items-center gap-1">
        <span aria-hidden>←</span> Back to the job
      </Link>
    </div>
  );
}

export function AddJob() {
  const addJob = useAction(api.agent.addJob);
  const tailor = useAction(api.agent.tailor);
  const router = useRouter();
  const [mode, setMode] = useState<"link" | "text">("text");
  const [busy, setBusy] = useState("");
  const [state, setState] = useState<ActionState>(null);
  return (
    <form
      className="card p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setBusy("Reading the job…");
        setState(
          await attempt(async () => {
            const id = await addJob({ link: String(form.get("link") ?? "") || undefined, text: String(form.get("text") ?? "") || undefined });
            let cvError = "";
            if (form.get("write")) {
              setBusy("Writing your CV and cover letter… about a minute");
              try {
                await tailor({ jobId: id });
              } catch (err) {
                // The job is saved; its page says why and has the button to try the writing again.
                cvError = errorMessage(err);
              }
            }
            router.push(`/jobs/${id}${cvError ? `?cvError=${encodeURIComponent(cvError)}` : ""}`);
          }),
        );
        setBusy("");
      }}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="label">Paste a job description or a LinkedIn hiring post</span>
        <button type="button" className="btn-text shrink-0 underline" onClick={() => setMode(mode === "link" ? "text" : "link")}>
          {mode === "link" ? "Paste the description instead" : "Use a link instead"}
        </button>
      </div>
      {mode === "link" ? (
        <input name="link" className="field" placeholder="LinkedIn or careers page link" />
      ) : (
        <textarea name="text" className="field h-28" placeholder="Paste the whole job description, or a LinkedIn post like &quot;We're hiring an SDR in Bengaluru…&quot; (the person who posted it is saved as the hiring contact)" />
      )}
      <label className="mt-3 flex items-center gap-2 text-sm text-ink-2">
        <input type="checkbox" name="write" defaultChecked />
        Also write my tailored CV, cover letter and a note to the hiring manager
      </label>
      <div className="mt-3 flex items-center gap-3">
        <button className="btn btn-primary" disabled={!!busy}>
          {busy && <Spinner />}
          {busy || "Add job"}
        </button>
        <Feedback state={busy ? null : state} />
      </div>
    </form>
  );
}

export function CoverLetter({ jobId, text, resume, company }: { jobId: Id<"jobs">; text: string; resume: Parameters<typeof downloadDocx>[0]; company: string }) {
  const save = useMutation(api.jobs.saveCoverLetter);
  const [value, setValue] = useState(text);
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  return (
    <div>
      <textarea className="field h-64 leading-relaxed" value={value} onChange={(e) => setValue(e.target.value)} />
      <div className="mt-2 flex items-center gap-2">
        <CopyButton text={value} label="Copy cover letter" />
        {value !== text ? (
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => start(async () => setState(await attempt(async () => (await save({ jobId, text: value }), "Saved."))))}>
            {busy ? "Saving…" : "Save edits"}
          </button>
        ) : (
          // Application forms usually want the letter as a file: Word right here, PDF from the letter's own page.
          <>
            <button className="btn btn-ghost btn-sm" onClick={() => void downloadLetterDocx(resume, text, `${resume.name} Cover Letter ${company}`)}>
              Download Word
            </button>
            <Link href={`/jobs/${jobId}/letter`} className="btn btn-ghost btn-sm">
              Save as PDF
            </Link>
          </>
        )}
        <Feedback state={busy ? null : state} />
      </div>
    </div>
  );
}

type HiringContact = NonNullable<Doc<"jobs">["hiringContacts"]>[number];

/** Swaps the "<first name>" placeholder for a real first name when there is one. */
export function personalise(text: string, name?: string) {
  const first = name?.trim().split(/\s+/)[0];
  return first ? text.replace(/<first name>|<name>/gi, first) : text;
}

/** A written message you can edit, save and copy. */
function SavedText({ jobId, field, text, rows, copyLabel }: { jobId: Id<"jobs">; field: "directNote" | "email"; text: string; rows: string; copyLabel: string }) {
  const save = useMutation(api.jobs.savePackText);
  const [value, setValue] = useState(text);
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  return (
    <div>
      <textarea className={`field ${rows} text-sm leading-relaxed`} value={value} onChange={(e) => setValue(e.target.value)} />
      <div className="mt-2 flex items-center gap-2">
        <CopyButton text={value} label={copyLabel} />
        {value !== text && (
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => start(async () => setState(await attempt(async () => (await save({ jobId, field, text: value }), "Saved."))))}>
            {busy ? "Saving…" : "Save edits"}
          </button>
        )}
        <Feedback state={busy ? null : state} />
      </div>
    </div>
  );
}

export function DirectNote({ jobId, text }: { jobId: Id<"jobs">; text: string }) {
  return <SavedText jobId={jobId} field="directNote" text={text} rows="h-32" copyLabel="Copy note" />;
}

type ReferralKind = "direct" | "intro";

function ReferralText({ jobId, kind, saved, draft }: { jobId: Id<"jobs">; kind: ReferralKind; saved?: string; draft: string }) {
  const save = useMutation(api.jobs.saveReferralNote);
  const start = saved ?? draft;
  const [value, setValue] = useState(start);
  const [busy, run] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  const store = (text: string, done: string) => run(async () => setState(await attempt(async () => (await save({ jobId, kind, text }), done))));
  return (
    <div>
      <textarea className="field h-56 text-sm leading-relaxed" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Referral note" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <CopyButton text={value} label="Copy note" />
        {value !== start && (
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => store(value, "Saved.")}>
            {busy ? "Saving…" : "Save edits"}
          </button>
        )}
        {saved !== undefined && (
          <button className="btn-text text-sm" disabled={busy} onClick={() => (setValue(draft), store("", "Back to the ready draft."))}>
            Start again
          </button>
        )}
        <Feedback state={busy ? null : state} />
      </div>
    </div>
  );
}

/** A ready referral ask, for a 1st connection or for a shared contact's intro. Change [name] and anything else first. */
export function ReferralNote({ jobId, saved, drafts }: { jobId: Id<"jobs">; saved?: { direct?: string; intro?: string }; drafts: Record<ReferralKind, string> }) {
  const [kind, setKind] = useState<ReferralKind>("direct");
  const tab = (k: ReferralKind, label: string) => (
    <button type="button" className={`rounded-full border px-3 py-1 text-sm ${kind === k ? "border-ink bg-ink text-paper" : "border-line text-ink-2 hover:text-ink"}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
      {label}
    </button>
  );
  return (
    <div className="mt-4">
      <p className="mb-2 text-sm font-medium">Your referral note</p>
      <div className="mb-2 flex flex-wrap gap-2">
        {tab("direct", "To someone who works there")}
        {tab("intro", "To a friend who knows someone there")}
      </div>
      <p className="mb-2 text-sm text-ink-3">Put their name in place of [name], change anything you like, then copy it into LinkedIn.</p>
      <ReferralText key={kind} jobId={jobId} kind={kind} saved={saved?.[kind]} draft={drafts[kind]} />
    </div>
  );
}

export function EmailDraft({ jobId, subject, body }: { jobId: Id<"jobs">; subject: string; body: string }) {
  const save = useMutation(api.jobs.savePackText);
  const [value, setValue] = useState(subject);
  return (
    <div className="space-y-2">
      <input
        className="field text-sm"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value !== subject && void save({ jobId, field: "emailSubject", text: value })}
        aria-label="Email subject"
      />
      <SavedText jobId={jobId} field="email" text={body} rows="h-56" copyLabel="Copy email" />
    </div>
  );
}

const blankContact = (): HiringContact => ({ id: crypto.randomUUID(), name: "", title: "", linkedinUrl: "", email: "", phone: "" });

/** The people you plan to contact at this company, with one-click LinkedIn, email and phone. */
/** Contacts live on a job, or on a company you're approaching before it posts a role. */
export type ContactOwner = { jobId: Id<"jobs"> } | { prospectId: Id<"prospects"> };

/** `only`: show just this one person (Messages' reading pane). Saves still write the whole list, so nobody else is lost. */
export function HiringContacts({ owner, contacts, note, emailSubject, email, only }: { owner: ContactOwner; contacts: HiringContact[]; note?: string; emailSubject?: string; email?: string; only?: string }) {
  const saveForJob = useMutation(api.jobs.saveHiringContacts);
  const saveForProspect = useMutation(api.prospects.saveContacts);
  const jobId = "jobId" in owner ? owner.jobId : null;
  const findEmail = useAction(api.emailFinder.find);
  const finder = useQuery(api.emailFinder.status);
  // Reading LinkedIn posts is on the owner's account only, for now.
  const isOwner = useQuery(api.users.me)?.isOwner ?? false;
  const [finding, setFinding] = useState("");
  // The person whose company website we need typed in, and the one the lookup couldn't use, if any.
  const [askSite, setAskSite] = useState<{ id: string; tried: string } | null>(null);
  const lookUp = async (c: HiringContact, domain?: string) => {
    if (!jobId) return;
    if (!finder?.on) return setState({ error: "Find email isn't switched on yet." });
    setFinding(c.id);
    setState(
      await attempt(async () => {
        const out = await findEmail({ jobId, contactId: c.id, domain });
        if (out.status === "needDomain") {
          setAskSite({ id: c.id, tried: out.tried });
          return;
        }
        setAskSite(null);
        if (out.status === "none") return `No email found for ${c.name} at ${out.domain}. Message them on LinkedIn instead.`;
        // Only checked emails come back (owner, 30 Nov: never a guess).
        return out.saved ? `Found ${out.email} (checked).` : `Found ${out.email} (checked). Not saved: they already have an email.`;
      }),
    );
    setFinding("");
  };
  const [editing, setEditing] = useState<HiringContact | null>(null);
  const [state, setState] = useState<ActionState>(null);
  const store = async (next: HiringContact[]) =>
    setState(await attempt(async () => void (await ("jobId" in owner ? saveForJob({ jobId: owner.jobId, contacts: next }) : saveForProspect({ prospectId: owner.prospectId, contacts: next })))));

  return (
    <div>
      {contacts.length > 0 && (
        <ul className="mb-3 space-y-2">
          {contacts.filter((c) => !only || c.id === only).map((c) => (
            <li key={c.id} className="rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-medium">{c.name}</span>
                  {c.title && <span className="text-sm text-ink-2"> · {c.title}</span>}
                </div>
                <div className="flex gap-3 text-xs text-ink-3">
                  <button className="hover:text-ink" onClick={() => setEditing(c)}>
                    Edit
                  </button>
                  <button className="hover:text-ink" onClick={() => window.confirm(`Remove ${c.name}?`) && void store(contacts.filter((x) => x.id !== c.id))}>
                    Remove
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {c.linkedinUrl && (
                  <a className="btn btn-ghost btn-sm" href={c.linkedinUrl} target="_blank" rel="noreferrer">
                    LinkedIn profile ↗
                  </a>
                )}
                {c.linkedinUrl && (c.note || note) && (
                  <CopyAndOpen
                    text={c.note ?? personalise(note!, c.name)}
                    url={c.linkedinUrl}
                    sent={c.sentAt ? undefined : { id: `hr:${c.id}`, who: c.name.split(" ")[0], onSent: () => store(contacts.map((x) => (x.id === c.id ? { ...x, sentAt: Date.now(), channel: "linkedin", asked: asks(c.note ?? note) } : x))) }}
                  />
                )}
                {c.email && (
                  <a
                    className="btn btn-ghost btn-sm"
                    href={`mailto:${c.email}?${new URLSearchParams({ subject: c.emailSubject ?? emailSubject ?? "", body: c.email2 ?? personalise(email ?? note ?? "", c.name) }).toString().replace(/\+/g, "%20")}`}
                    onClick={() => !c.sentAt && noteOpened(`hr-mail:${c.id}`)}
                  >
                    Email {c.email} ↗
                  </a>
                )}
                {c.email && !c.sentAt && (
                  <SentCheck
                    id={`hr-mail:${c.id}`}
                    who={c.name.split(" ")[0]}
                    onSent={() => store(contacts.map((x) => (x.id === c.id ? { ...x, sentAt: Date.now(), channel: "email", asked: asks(c.email2 ?? email ?? note) } : x)))}
                  />
                )}
                {c.email && c.emailLookup?.email === c.email && c.emailLookup.verified && (
                  <span className="self-center text-xs text-ink-3" title="The email service checked this mailbox exists">
                    checked
                  </span>
                )}
                {c.phone && <CopyButton text={c.phone} label={`Copy ${c.phone}`} />}
                {!c.email && jobId && finder && (finder.usedUp ? (
                  <span className="self-center text-xs text-ink-3">This month&apos;s free email lookups are used up</span>
                ) : (
                  <button className="btn btn-ghost btn-sm" disabled={!!finding} onClick={() => void lookUp(c)}>
                    {finding === c.id ? "Looking up…" : "Find email"}
                  </button>
                ))}
              </div>
              {askSite?.id === c.id && !c.email && (
                <form
                  className="mt-2 flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void lookUp(c, String(new FormData(e.currentTarget).get("site")));
                  }}
                >
                  <span className="text-xs text-ink-2">
                    {askSite.tried ? `We couldn't find a mail server at ${askSite.tried}. Add the company website:` : "Add the company website:"}
                  </span>
                  <input name="site" className="field text-sm" placeholder="acme.com" required autoFocus />
                  <button className="btn btn-ghost btn-sm" disabled={!!finding}>
                    {finding === c.id ? "Looking up…" : "Find email"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskSite(null)}>
                    Cancel
                  </button>
                </form>
              )}
              <SendTracking contact={c} note={note} email={email} save={(patch) => store(contacts.map((x) => (x.id === c.id ? { ...x, ...patch } : x)))} />
              {c.sentAt && (
                <FollowUpBox
                  thread={{ sentAt: c.sentAt, replied: !!c.repliedAt, followUps: c.followUps }}
                  channel={c.channel ?? "linkedin"}
                  url={c.channel === "email" ? (c.email ? `mailto:${c.email}` : "") : c.linkedinUrl}
                  write={{ ...("jobId" in owner ? { jobId: owner.jobId } : { prospectId: owner.prospectId }), contactId: c.id, kind: "hiring" }}
                  markSent={(index, text) => store(contacts.map((x) => (x.id === c.id ? { ...x, followUps: (x.followUps ?? []).map((f, i) => (i === index ? { ...f, text, sentAt: Date.now() } : f)) } : x)))}
                />
              )}
              {(isOwner || !!c.recentPosts?.length) && <RecentPosts owner={owner} contact={c} canRead={isOwner} />}
              <CommonGround owner={owner} contact={c} />
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <form
          className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const person: HiringContact = {
              ...editing,
              id: editing.id,
              name: String(f.get("name")).trim(),
              title: String(f.get("title")).trim(),
              linkedinUrl: String(f.get("linkedinUrl")).trim(),
              email: String(f.get("email")).trim(),
              phone: String(f.get("phone")).trim(),
            };
            const exists = contacts.some((c) => c.id === person.id);
            await store(exists ? contacts.map((c) => (c.id === person.id ? person : c)) : [...contacts, person]);
            setEditing(null);
          }}
        >
          <input name="name" className="field text-sm" placeholder="Name" defaultValue={editing.name} required />
          <input name="title" className="field text-sm" placeholder="Title, like Head of Sales" defaultValue={editing.title} />
          <input name="linkedinUrl" type="url" className="field text-sm" placeholder="LinkedIn profile link" defaultValue={editing.linkedinUrl} />
          <input name="email" type="email" className="field text-sm" placeholder="Email" defaultValue={editing.email} />
          <input name="phone" className="field text-sm" placeholder="Phone" defaultValue={editing.phone} />
          <div className="flex items-center gap-2">
            <button className="btn btn-secondary btn-sm">Save person</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        !only && (
          <button className="btn btn-ghost btn-sm" onClick={() => setEditing(blankContact())}>
            + Add a person
          </button>
        )
      )}
      <Feedback state={state} />
    </div>
  );
}

/** Whether you've messaged this person yet, how, and whether they wrote back. */
/** Their latest LinkedIn posts, so a message can open with something they actually said. */
function RecentPosts({ owner, contact: c, canRead }: { owner: ContactOwner; contact: HiringContact; canRead: boolean }) {
  const read = useAction(api.agent.readRecentPosts);
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  const posts = c.recentPosts ?? [];
  return (
    <div className="mt-2 text-sm">
      {posts.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-ink-2">Their latest posts ({posts.length}). Personalise below uses them.</summary>
          <ul className="mt-2 space-y-2">
            {posts.map((p) => (
              <li key={p.url + p.text.slice(0, 20)} className="rounded-lg bg-soft p-2 text-xs text-ink-2">
                {p.at && <span className="text-ink-3">{new Date(p.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · </span>}
                <span className="line-clamp-4 whitespace-pre-line">{p.text}</span>
                {p.url && (
                  <a className="underline" href={p.url} target="_blank" rel="noreferrer">
                    Open
                  </a>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {canRead && c.linkedinUrl && (
        <button
          className="btn btn-ghost btn-sm mt-1"
          disabled={busy}
          onClick={() =>
            start(async () =>
              setState(
                await attempt(async () => {
                  const n = await read({ ...("jobId" in owner ? { jobId: owner.jobId } : { prospectId: owner.prospectId }), contactId: c.id });
                  return n ? `Read ${n} ${n === 1 ? "post" : "posts"}.` : "No public posts found.";
                }),
              ),
            )
          }
        >
          {busy && <Spinner />}
          {busy ? "Reading their posts…" : posts.length ? "Read their posts again" : "Read their recent posts"}
        </button>
      )}
      <Feedback state={busy ? null : state} />
    </div>
  );
}

/** Whether a message asks for something (a call, a chat) or just puts you on their radar, for comparing which gets more replies. */
const asks = (text?: string) => !!text && /\?/.test(text);

function SendTracking({ contact: c, save, note, email }: { contact: HiringContact; save: (patch: Partial<HiringContact>) => Promise<void>; note?: string; email?: string }) {
  if (c.repliedAt) {
    return (
      <p className="mt-2 text-xs text-good">
        Replied {new Date(c.repliedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.{" "}
        <button className="text-ink-3 underline hover:text-ink" onClick={() => void save({ repliedAt: undefined })}>
          Undo
        </button>
      </p>
    );
  }
  if (c.sentAt) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-3">
        <span>
          Sent by {c.channel === "email" ? "email" : "LinkedIn"} {new Date(c.sentAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.
        </span>
        <button className="btn btn-ghost btn-sm" onClick={() => void save({ repliedAt: Date.now() })}>
          They replied
        </button>
        <button className="underline hover:text-ink" onClick={() => void save({ sentAt: undefined, channel: undefined, asked: undefined, followUps: undefined })}>
          Not sent
        </button>
      </div>
    );
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-3">
      <span>Sent it?</span>
      <button className="btn btn-ghost btn-sm" onClick={() => void save({ sentAt: Date.now(), channel: "linkedin", asked: asks(c.note ?? note) })}>
        Sent on LinkedIn
      </button>
      {c.email && (
        <button className="btn btn-ghost btn-sm" onClick={() => void save({ sentAt: Date.now(), channel: "email", asked: asks(c.email2 ?? email ?? note) })}>
          Sent by email
        </button>
      )}
    </div>
  );
}

type FollowUp = NonNullable<HiringContact["followUps"]>[number];

/** The next follow-up to a message with no reply: when it's due, written on request, then copied and marked sent. */
export function FollowUpBox({
  thread,
  channel,
  url,
  write,
  markSent,
  name = "",
  autoWrite = false,
}: {
  thread: { sentAt?: number; replied: boolean; followUps?: FollowUp[] };
  channel: "linkedin" | "email";
  url: string;
  write: { jobId?: Id<"jobs">; prospectId?: Id<"prospects">; contactId: string; kind: "hiring" | "referral" };
  markSent: (index: number, text: string) => Promise<void>;
  /** Their name, so LinkedIn's "To" box can be named in the hint. */
  name?: string;
  /** Write the follow-up as soon as this shows, when it's due and none is written (Today's "Follow up" row). */
  autoWrite?: boolean;
}) {
  const run = useAction(api.agent.followUp);
  const [now] = useState(() => Date.now());
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  const next = nextFollowUp(thread, write.kind === "referral" ? REFERRAL_FOLLOW_UP_AFTER : undefined);
  const index = (thread.followUps ?? []).filter((f) => f.sentAt).length;
  const draft = thread.followUps?.[index];
  const [text, setText] = useState(draft?.text ?? "");
  // A new draft from the server replaces what's in the box.
  const [shown, setShown] = useState(draft?.writtenAt);
  if (draft && draft.writtenAt !== shown) {
    setShown(draft.writtenAt);
    setText(draft.text);
  }
  const sentOnes = (thread.followUps ?? []).filter((f) => f.sentAt);
  const writeIt = () => start(async () => setState(await attempt(async () => void (await run(write)))));
  // Today's row writes it on opening, once: a failed write shows its message and waits for a click.
  const autoTried = useRef(false);
  // The AI can take 10-20 seconds: say so, or the box looks stuck (13 Nov test).
  const [autoWriting, setAutoWriting] = useState(false);
  const dueNow = !!next && next.dueAt <= now;
  useEffect(() => {
    if (!autoWrite || !dueNow || draft || autoTried.current) return;
    autoTried.current = true;
    setAutoWriting(true);
    start(async () => {
      setState(await attempt(async () => void (await run(write))));
      setAutoWriting(false);
    });
    // writeIt is rebuilt each render; the guard keeps this to one try.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoWrite, dueNow, draft]);
  if (!next) {
    return sentOnes.length && !thread.replied ? <p className="mt-2 text-xs text-ink-3">Both follow-ups sent. Leave this one now: silence is an answer too.</p> : null;
  }
  const days = Math.ceil((next.dueAt - now) / 86_400_000);
  const when = days <= 0 ? "due now" : `due in ${days} ${days === 1 ? "day" : "days"}`;
  return (
    <div className={`mt-3 rounded-lg border p-3 ${days <= 0 ? "border-accent" : "border-line"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-medium">
          Follow-up {next.n} <span className="text-xs font-normal text-ink-3">· {when}</span>
        </span>
        <button className={`btn btn-sm btn-ghost`} disabled={busy} onClick={writeIt}>
          {busy && <Spinner />}
          {busy ? "Writing…" : draft ? "Write another" : `Write follow-up ${next.n}`}
        </button>
      </div>
      {!draft && autoWriting && (
        <p className="mt-2 flex items-center gap-2 text-sm text-ink-2">
          <Spinner /> Writing your follow-up to {name.split(" ")[0] || "them"}… about 15 seconds.
        </p>
      )}
      {!draft && !autoWriting && <p className="mt-1 text-xs text-ink-3">{next.n === 1 ? "A new reason to reply, not a nudge." : "The last one: short, kind, with an easy out."}</p>}
      {draft && (
        <div className="mt-2">
          {draft.subject && <p className="mb-1 text-xs text-ink-3">Subject: {draft.subject}</p>}
          <textarea className="field h-48 text-sm leading-7" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {url ? (
              <CopyAndOpen
                text={text}
                url={url}
                label={channel === "email" ? "Copy & open email" : write.kind === "referral" && name ? `Copy & open ${name.split(" ")[0]}'s profile` : "Copy & open LinkedIn"}
                compose={channel !== "email" && write.kind === "referral" ? name.split(" ")[0] || "their name" : undefined}
                sent={{ id: `fu:${write.kind}:${write.contactId}:${index}`, who: name.split(" ")[0] || undefined, onSent: () => markSent(index, text) }}
              />
            ) : (
              <CopyButton text={text} />
            )}
            <button className="btn btn-ghost btn-sm" onClick={() => start(async () => setState(await attempt(async () => void (await markSent(index, text)))))}>
              Mark sent
            </button>
          </div>
        </div>
      )}
      <Feedback state={busy ? null : state} />
    </div>
  );
}

/** A referral ask's next follow-up, written and ready to copy: for Today's "Follow up" rows. */
export function ReferralFollowUp({ jobId, o }: { jobId: Id<"jobs">; o: Outreach }) {
  const sendFollowUp = useMutation(api.jobs.sendOutreachFollowUp);
  return (
    <FollowUpBox
      thread={{ sentAt: o.sentAt, replied: false, followUps: o.followUps }}
      channel="linkedin"
      url={o.url}
      write={{ jobId, contactId: o.contactId, kind: "referral" }}
      name={o.name}
      autoWrite
      markSent={async (index, text) => void (await sendFollowUp({ jobId, contactId: o.contactId, index, text }))}
    />
  );
}

/** How well you know someone, from your loaded LinkedIn chats. */
function ChatLine({ p }: { p: Pick<ContactWithChat, "chat" | "closeness"> }) {
  if (!p.chat) return null;
  const last = new Date(p.chat.lastAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  return (
    <div className="text-xs text-ink-3">
      {CLOSENESS_LABEL[p.closeness]} · {p.chat.messages} {p.chat.messages === 1 ? "message" : "messages"}, last {last}
    </div>
  );
}

export function PeoplePicker({ jobId, people, best }: { jobId: Id<"jobs">; people: ContactWithChat[]; best: number }) {
  const draft = useAction(api.agent.draftNotes);
  const markLeft = useMutation(api.contacts.markLeft);
  const skip = useMutation(api.jobs.skipContact);
  const [picked, setPicked] = useState<Id<"contacts">[]>(people.slice(0, best).map((p) => p._id));
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  // Only people still in the list: someone drafted, skipped or marked as gone drops out of it.
  const ticked = picked.filter((id) => people.some((p) => p._id === id));
  // The best few show first; a big company can mean fifty names.
  const [all, setAll] = useState(false);
  const shown = all ? people : people.slice(0, 8);
  return (
    <div>
      <ul className="divide-y divide-line">
        {shown.map((p, i) => (
          <li key={p._id} className="flex items-center gap-3 py-2.5">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#c6ff3d]"
              checked={picked.includes(p._id)}
              onChange={(e) => setPicked(e.target.checked ? [...picked, p._id] : picked.filter((x) => x !== p._id))}
              aria-label={`Ask ${p.firstName}`}
            />
            <div className="min-w-0 flex-1">
              <a href={p.linkedinUrl} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                {p.firstName} {p.lastName}
              </a>
              <div className="truncate text-xs text-ink-2">{p.position}</div>
              <ChatLine p={p} />
              <div className="flex gap-3 text-xs text-ink-3">
                <button
                  className="underline hover:text-ink-2"
                  onClick={() => {
                    setPicked(picked.filter((x) => x !== p._id));
                    void skip({ jobId, contactId: p._id }).catch((e) => setState({ error: errorMessage(e) }));
                  }}
                >
                  Skip
                </button>
                <button
                  className="underline hover:text-ink-2"
                  onClick={() => {
                    setPicked(picked.filter((x) => x !== p._id));
                    void markLeft({ contactId: p._id }).catch((e) => setState({ error: errorMessage(e) }));
                  }}
                >
                  Not at {p.company} anymore
                </button>
              </div>
            </div>
            {i < best && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-on-accent">Best to ask</span>}
          </li>
        ))}
      </ul>
      {people.length > shown.length && (
        <button className="mt-2 text-sm text-ink-3 underline hover:text-ink" onClick={() => setAll(true)}>
          Show all {people.length}
        </button>
      )}
      <div className="mt-3 flex items-center gap-3">
        <button
          className="btn btn-secondary btn-sm"
          disabled={busy || !ticked.length}
          onClick={() =>
            start(async () =>
              setState(
                await attempt(async () => {
                  const { drafted } = await draft({ jobId, contactIds: ticked });
                  return `Drafted ${drafted} ${drafted === 1 ? "note" : "notes"}.`;
                }),
              ),
            )
          }
        >
          {busy && <Spinner />}
          {busy ? "Writing notes…" : !ticked.length ? "Tick someone to ask" : `Draft ${ticked.length} referral ${ticked.length === 1 ? "note" : "notes"}`}
        </button>
        <Feedback state={busy ? null : state} />
      </div>
    </div>
  );
}

const OUTREACH_FLOW: { status: OutreachStatus; label: string }[] = [
  { status: "sent", label: "Mark sent" },
  { status: "replied", label: "Replied" },
  { status: "referred", label: "Referred me" },
];

export function OutreachCard({ jobId, o, cvName }: { jobId: Id<"jobs">; o: Outreach; cvName: string }) {
  const setOutreach = useMutation(api.jobs.setOutreach);
  const sendFollowUp = useMutation(api.jobs.sendOutreachFollowUp);
  const [message, setMessage] = useState(() => tidyMessage(o.message));
  const [saved, setSaved] = useState("");
  const sentLabel = o.sentAt ? ` ${new Date(o.sentAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "";
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="font-medium">{o.name}</div>
          <div className="text-xs text-ink-2">{o.position}</div>
        </div>
        <span className="text-xs text-ink-3">
          {o.status === "draft" ? "Not sent yet" : o.status === "referred" ? "Referred you" : o.status === "replied" ? "Replied" : `Sent${sentLabel}`}
        </span>
      </div>
      <textarea
        className="field h-80 text-sm leading-7"
        value={message}
        onChange={(e) => {
          setMessage(e.target.value);
          setSaved("");
        }}
      />
      {cvName && <p className="mt-1 text-xs text-ink-3">Attach {cvName} in LinkedIn before you send.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <CopyAndOpen
          text={message}
          url={o.url}
          label={`Copy note & open ${o.name.split(" ")[0]}'s profile`}
          compose={o.name.split(" ")[0]}
          sent={o.status === "draft" ? { id: `ref:${jobId}:${o.contactId}`, who: o.name.split(" ")[0], onSent: () => setOutreach({ jobId, contactId: o.contactId, status: "sent", message }) } : undefined}
        />
        {message !== tidyMessage(o.message) && (
          <button
            className="btn btn-ghost btn-sm"
            onClick={async () => {
              await setOutreach({ jobId, contactId: o.contactId, status: o.status, message });
              setSaved("Edits saved.");
            }}
          >
            Save edits
          </button>
        )}
        {/* Only the steps that can come next: not sent yet → Mark sent; sent → Replied or Referred me (19 Nov). */}
        {OUTREACH_FLOW.filter((s) => (o.status === "draft" ? s.status === "sent" : o.status === "sent" ? s.status !== "sent" : o.status === "replied" ? s.status === "referred" : false)).map((s) => (
          <button
            key={s.status}
            className={`btn btn-sm ${o.status === s.status ? "btn-secondary !border-ink !bg-ink !text-paper" : "btn-ghost"}`}
            onClick={async () => {
              await setOutreach({ jobId, contactId: o.contactId, status: s.status, message });
              setSaved(s.status === "sent" ? "Marked sent. Follow-up 1 is due in 2 days." : s.status === "referred" ? "Marked: referred you." : "Marked replied.");
            }}
          >
            {s.label}
          </button>
        ))}
        {saved && <span className="text-xs text-good">{saved}</span>}
      </div>
      {o.status === "sent" && (
        <FollowUpBox
          thread={{ sentAt: o.sentAt, replied: false, followUps: o.followUps }}
          channel="linkedin"
          url={o.url}
          write={{ jobId, contactId: o.contactId, kind: "referral" }}
          name={o.name}
          markSent={async (index, text) => void (await sendFollowUp({ jobId, contactId: o.contactId, index, text }))}
        />
      )}
    </div>
  );
}

/** What the web says about the company, gathered on request. */
export function CompanyResearch({ jobId, company, research }: { jobId: Id<"jobs">; company: string; research?: Doc<"jobs">["research"] }) {
  const run = useAction(api.agent.research);
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  const go = () => start(async () => setState(await attempt(async () => void (await run({ jobId })))));
  return (
    <div className="card p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">About {company}</h2>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={go}>
          {busy && <Spinner />}
          {busy ? "Searching the web…" : research ? "Refresh" : "Look them up"}
        </button>
      </div>
      {!research ? (
        <p className="text-sm text-ink-2">Size, funding, recent news and their India presence, from a quick web search. Worth reading before you message anyone there.</p>
      ) : (
        <dl className="space-y-3 text-sm">
          <p className="leading-relaxed">{research.summary}</p>
          {(
            [
              ["Size", research.size],
              ["Funding", research.funding],
              ["India", research.india],
              ["Why they're hiring", research.hiringSignals],
            ] as const
          ).map(([k, val]) => (
            <div key={k}>
              <dt className="label">{k}</dt>
              <dd className="mt-0.5 text-ink-2">{val}</dd>
            </div>
          ))}
          {research.news.length > 0 && (
            <div>
              <dt className="label">Recent news</dt>
              <dd>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-2">
                  {research.news.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
          {research.sources.length > 0 && (
            <p className="text-xs text-ink-3">
              Sources:{" "}
              {research.sources.slice(0, 5).map((u, i) => (
                <a key={u} className="underline hover:text-ink" href={u} target="_blank" rel="noreferrer">
                  {i ? ", " : ""}
                  {hostOf(u)}
                </a>
              ))}
              {` · checked ${new Date(research.createdAt).toLocaleDateString("en-IN")}`}
            </p>
          )}
        </dl>
      )}
      <Feedback state={busy ? null : state} />
    </div>
  );
}

/** Likely questions, stories to tell, questions to ask, and a 90-day plan. */
export function InterviewPrep({ jobId, prep, answers }: { jobId: Id<"jobs">; prep?: Doc<"jobs">["prep"]; answers?: Doc<"jobDetails">["interviewAnswers"] }) {
  const run = useAction(api.agent.prep);
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  const go = () => start(async () => setState(await attempt(async () => void (await run({ jobId })))));
  return (
    <div id="prepare" className="card scroll-mt-24 p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Interview prep</h2>
        <button className={`btn btn-sm btn-secondary`} disabled={busy} onClick={go}>
          {busy && <Spinner />}
          {busy ? "Preparing… about a minute" : prep ? "Redo" : "Prepare me"}
        </button>
      </div>
      {!prep ? (
        <p className="text-sm text-ink-2">Likely questions with answer outlines from your CV, four examples to have ready, sharp questions to ask them, and a first-90-days plan.</p>
      ) : (
        <div className="space-y-5 text-sm">
          {prep.focus && (
            <div>
              <div className="font-medium">What this interview will test</div>
              <p className="mt-1 whitespace-pre-line text-ink-2">{prep.focus}</p>
            </div>
          )}
          <details open>
            <summary className="cursor-pointer font-medium">Likely questions</summary>
            <ol className="mt-2 space-y-3">
              {prep.questions.map((q) => (
                <li key={q.question}>
                  <div className="font-medium">{q.question}</div>
                  <div className="text-xs text-ink-3">{q.why}</div>
                  <p className="mt-1 text-ink-2">{q.answer}</p>
                </li>
              ))}
            </ol>
          </details>
          <details>
            <summary className="cursor-pointer font-medium">Proof of work to have ready</summary>
            <ul className="mt-2 space-y-3">
              {prep.stories.map((st) => (
                <li key={st.title}>
                  <div className="font-medium">{st.title}</div>
                  {st.angle && <p className="text-xs text-accent">For this job: {st.angle}</p>}
                  <p className="text-ink-2">
                    <span className="text-ink-3">Situation: </span>
                    {st.situation}
                  </p>
                  <p className="text-ink-2">
                    <span className="text-ink-3">What you did: </span>
                    {st.action}
                  </p>
                  <p className="text-ink-2">
                    <span className="text-ink-3">Result: </span>
                    {st.result}
                  </p>
                  {st.reflection && (
                    <p className="text-ink-2">
                      <span className="text-ink-3">What you learned: </span>
                      {st.reflection}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-3">
              New examples are saved to your <a className="underline" href="/stories">proof of work</a>, so the next interview reuses the ones you already know.
            </p>
          </details>
          <details>
            <summary className="cursor-pointer font-medium">Questions to ask them</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
              {prep.askThem.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </details>
          {prep.exercise && (
            <details>
              <summary className="cursor-pointer font-medium">The exercise to practise</summary>
              <p className="mt-2 whitespace-pre-line text-ink-2">{prep.exercise}</p>
            </details>
          )}
          <details>
            <summary className="cursor-pointer font-medium">Your first 90 days</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
              {prep.first90Days.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </details>
        </div>
      )}
      <Feedback state={busy ? null : state} />
      <div className="mt-5 rounded-lg border border-line p-4 text-sm">
        <div className="font-medium">Practise out loud</div>
        <p className="mt-1 text-ink-2">
          A mock interview for this job, one question at a time: a score, what worked, what was missing, and a stronger answer from your real numbers. Or a practice sales call where it plays the buyer.
        </p>
        <Link href={`/chat?job=${jobId}`} className="btn btn-secondary btn-sm mt-3">
          Practise in chat
        </Link>
      </div>
      <AskInterview jobId={jobId} answers={answers ?? []} />
    </div>
  );
}

/**
 * The candidate's own interview question ("Tell me about a deal you lost", "Why should we hire you?"), answered
 * out loud-style from their CV for this job. Saved with the job, newest first.
 */
function AskInterview({ jobId, answers }: { jobId: Id<"jobs">; answers: NonNullable<Doc<"jobDetails">["interviewAnswers"]> }) {
  const ask = useAction(api.applyForm.answerInterview);
  const [question, setQuestion] = useState("");
  return (
    <div className="mt-6 space-y-3 border-t border-line pt-5">
      <div className="label">Ask your own interview question</div>
      <p className="text-sm text-ink-2">
        Type a question you expect or were asked, like &quot;Tell me about a deal you lost&quot; or &quot;Why are you leaving?&quot;. You get an answer to say out loud, built from your real
        numbers.
      </p>
      <textarea className="field text-sm" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Type the interview question" />
      <ActionButton
        size="sm"
        pending="Writing your answer…"
        run={async () => {
          if (question.trim().length < 5) return "Type the question first.";
          await ask({ jobId, question });
          setQuestion("");
          return "Answer added below.";
        }}
      >
        Answer it
      </ActionButton>
      {answers.length > 0 && (
        <ul className="space-y-3">
          {[...answers].reverse().map((a) => (
            <li key={a.question} className="rounded-lg border border-line p-3 text-sm">
              <div className="font-medium">{a.question}</div>
              <p className="mt-1 whitespace-pre-line text-ink-2">{a.answer}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A short phone script for this job: opener, likely questions, voicemail and a LinkedIn voice note. */
export function CallScript({ jobId, script }: { jobId: Id<"jobs">; script?: Doc<"jobDetails">["callScript"] }) {
  const run = useAction(api.agent.callScriptFor);
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  const go = () => start(async () => setState(await attempt(async () => void (await run({ jobId })))));
  return (
    <div className="card p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Call script</h2>
        <button className={`btn btn-sm btn-secondary`} disabled={busy} onClick={go}>
          {busy && <Spinner />}
          {busy ? "Writing… about 20 seconds" : script ? "Redo" : "Write my call script"}
        </button>
      </div>
      {!script ? (
        <p className="text-sm text-ink-2">
          For a call to HR or the hiring manager, from your CV: what to say in the first 30 seconds, three questions they&apos;ll likely ask with short answers, a voicemail, and a LinkedIn voice note for when there&apos;s no number.
        </p>
      ) : (
        <div className="space-y-5 text-sm">
          <div>
            <div className="label">Your first 30 seconds</div>
            <p className="mt-1 whitespace-pre-line">{script.opener}</p>
          </div>
          <details open>
            <summary className="cursor-pointer font-medium">They&apos;ll likely ask</summary>
            <ol className="mt-2 space-y-3">
              {script.questions.map((q) => (
                <li key={q.question}>
                  <div className="font-medium">{q.question}</div>
                  <p className="text-ink-2">{q.answer}</p>
                </li>
              ))}
            </ol>
          </details>
          <div>
            <div className="label">If it goes to voicemail</div>
            <p className="mt-1">{script.voicemail}</p>
          </div>
          <div>
            <div className="label">No number? LinkedIn voice note</div>
            <p className="mt-1">{script.voiceNote}</p>
          </div>
          <details>
            <summary className="cursor-pointer font-medium">Tips for this call</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
              {script.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </details>
        </div>
      )}
      <Feedback state={busy ? null : state} />
    </div>
  );
}

/** Paste their profile (and optionally search the web) to find shared ground and get messages written for this one person. */
function CommonGround({ owner, contact }: { owner: ContactOwner; contact: HiringContact }) {
  const forJob = useAction(api.agent.personalise);
  const forProspect = useAction(api.agent.personaliseProspect);
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState("");
  const [web, setWeb] = useState(false);
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  const first = contact.name.split(/\s+/)[0];
  const go = () =>
    start(async () =>
      setState(
        await attempt(async () => {
          const args = { contactId: contact.id, profileText: profile.trim() || undefined, searchWeb: web };
          await ("jobId" in owner ? forJob({ jobId: owner.jobId, ...args }) : forProspect({ prospectId: owner.prospectId, ...args }));
          setProfile("");
          setOpen(false);
        }),
      ),
    );

  return (
    <div className="mt-3 border-t border-line pt-3 text-sm">
      {contact.commonGround && (
        <div className="mb-3">
          <div className="label mb-1">What you have in common</div>
          {contact.commonGround.length ? (
            <ul className="list-disc space-y-1 pl-5">
              {contact.commonGround.map((g) => (
                <li key={g.point}>
                  {g.point} <span className="text-ink-3">· {g.use}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-2">Nothing clear in common, so the messages lead with your strongest proof point instead.</p>
          )}
          {contact.note && (
            <details className="mt-2">
              <summary className="cursor-pointer text-ink-2">Note and email written for {first}</summary>
              <p className="mt-2 whitespace-pre-wrap rounded-lg bg-soft p-3">{contact.note}</p>
              {contact.email2 && (
                <p className="mt-2 whitespace-pre-wrap rounded-lg bg-soft p-3">
                  <span className="font-medium">{contact.emailSubject}</span>
                  {"\n\n"}
                  {contact.email2}
                </p>
              )}
              <p className="mt-1 text-xs text-ink-3">The LinkedIn and email buttons above now use these.</p>
            </details>
          )}
        </div>
      )}
      {!open ? (
        <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>
          {contact.commonGround ? "Personalise again" : `Personalise for ${first}`}
        </button>
      ) : (
        <div className="space-y-2">
          <textarea
            className="field h-28 text-sm"
            value={profile}
            onChange={(e) => setProfile(e.target.value)}
            placeholder={`Open ${first}'s LinkedIn profile, copy the About and Experience sections, and paste them here`}
          />
          <label className="flex items-center gap-2 text-ink-2">
            <input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} />
            Also search the web for {first}&apos;s talks, posts and articles
          </label>
          <div className="flex items-center gap-2">
            <button className="btn btn-secondary btn-sm" disabled={busy || (!profile.trim() && !web && !contact.profileText)} onClick={go}>
              {busy && <Spinner />}
              {busy ? "Finding common ground…" : "Find common ground"}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <Feedback state={busy ? null : state} />
    </div>
  );
}

/** A source link's site name; the AI sometimes returns text that isn't a link, which shouldn't break the page. */
function hostOf(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u.slice(0, 40);
  }
}

/** A plain note when a job board didn't answer. Which one, and any used-up quota, is for the owner's morning email. */
function boardsDown(failed: string[]) {
  return failed.some((f) => !/used up/.test(f)) ? " Some job boards didn't answer, so there may be more; try again later." : "";
}

/** Emails that want an answer: an invite, questions, an offer or a no. Confirmations don't. */
export const needsAnswer = (e: Pick<Doc<"jobEmails">, "stage" | "repliedAt">) => e.stage !== "applied" && !e.repliedAt;

/** "Priya Nair <priya@axis.com>" as its address, or "" for no-reply senders, who can't be answered. */
function replyTo(from: string) {
  const address = (from.match(/<([^>]+)>/)?.[1] ?? from).trim();
  return /@/.test(address) && !/(no-?reply|do-?not-?reply|notifications?@|mailer-daemon)/i.test(address) ? address : "";
}

/** Gmail in the account the email came to, opening one email or a new one with the reply typed in. */
function gmailLink(account: string, path: string) {
  return `https://mail.google.com/mail/?authuser=${encodeURIComponent(account)}${path}`;
}

/** The emails from this company, newest first, with a drafted reply you can send from Gmail in two clicks. */
/** `meetingEndAt` is when the job's interview ends (saved from its calendar invite): after it, invites stop asking for a reply. */
/** With `job`, a next-step box sits on top: the interview ahead, or "how did it go" once it has happened. */
export function JobEmails({
  emails,
  company,
  account,
  meetingEndAt,
  job,
  myName = "",
}: {
  emails: Doc<"jobEmails">[];
  company: string;
  account: string;
  meetingEndAt?: number;
  job?: Doc<"jobs">;
  myName?: string;
}) {
  useEffect(() => {
    if (window.location.hash === "#emails") document.getElementById("emails")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  return (
    <div id="emails" className="scroll-mt-6 space-y-4">
      {job && <NextStep job={job} emails={emails} account={account} myName={myName} />}
      <div className="card p-6">
        <h2 className="mb-4 text-lg font-semibold">Emails from {company}</h2>
        <ul className="divide-y divide-line text-sm">
          {emails.map((m, i) => (
            <EmailItem key={m._id} m={m} account={account} meetingEndAt={meetingEndAt} startOpen={i === 0} />
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * What to do next about this job's interview (19 Nov: Messages said "say how it went" but offered no way to).
 * Before it: when, Join and Prepare. After it: how it went, as buttons that move the job, and a thank-you note.
 */
function NextStep({ job, emails, account, myName }: { job: Doc<"jobs">; emails: Doc<"jobEmails">[]; account: string; myName: string }) {
  const setStatus = useSetStatus();
  // "Still waiting" changes nothing worth confetti, so it skips the celebration.
  const setQuietly = useMutation(api.jobs.setStatus);
  const [now] = useState(() => Date.now());
  const [busy, start] = useTransition();
  // The newest calendar invite says when and where; the newest interview email names who to thank.
  const invite = emails.map((e) => ({ e, meeting: parseCalendarInvite(e.subject, e.snippet) })).find((x) => x.meeting);
  const person = emails.find((e) => e.stage === "interview" && interviewerFirstName(e.from)) ?? invite?.e;
  if (interviewAhead(job, now)) {
    const when = invite?.meeting?.when || (job.meetingEndAt ? new Date(job.meetingEndAt).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
    return (
      <div className="card flex flex-wrap items-center gap-3 border-accent p-5 ring-1 ring-accent">
        <div className="min-w-0">
          <div className="text-xs text-ink-3">Your interview</div>
          <div className="font-medium">{when || "Coming up"}</div>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Link href={`/jobs/${job._id}#prepare`} className="btn btn-ghost btn-sm">
            Prepare
          </Link>
          {invite?.meeting?.join && (
            <a className="btn btn-primary btn-sm" href={invite.meeting.join} target="_blank" rel="noreferrer">
              Join ↗
            </a>
          )}
        </div>
      </div>
    );
  }
  if (!justInterviewed(job, now)) return null;
  const note = thankYouNote({ interviewer: person ? interviewerFirstName(person.from) : "", company: job.company, role: job.title, myName });
  const to = person ? replyTo(person.from) : "";
  const answer = (status: JobStatus) => start(async () => void (await setStatus({ jobId: job._id, status })));
  return (
    <div className="card space-y-4 border-accent p-5 ring-1 ring-accent">
      <div>
        <h2 className="text-lg font-semibold">How did the {job.company} interview go?</h2>
        <p className="text-sm text-ink-2">Pick one so your tracker stays right.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => answer("interview")}>
          Next round
        </button>
        <button className="btn btn-sm" disabled={busy} onClick={() => answer("offer")}>
          Got an offer
        </button>
        <button className="btn btn-sm" disabled={busy} onClick={() => answer("rejected")}>
          Didn&apos;t go ahead
        </button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => start(async () => void (await setQuietly({ jobId: job._id, status: job.status })))}>
          Still waiting
        </button>
      </div>
      <div className="rounded-xl border border-line p-4">
        <div className="mb-2 text-sm font-medium">Thank-you note</div>
        <p className="mb-2 text-xs text-ink-3">Send within a day. Add one thing you talked about, so it&apos;s yours.</p>
        <pre className="whitespace-pre-wrap font-sans text-sm text-ink-2">{note.body}</pre>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            className="btn btn-primary btn-sm"
            href={gmailLink(account, `&view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(note.subject)}&body=${encodeURIComponent(note.body)}`)}
            target="_blank"
            rel="noreferrer"
          >
            Open in Gmail ↗
          </a>
          <CopyButton text={note.body} />
        </div>
        {!to && <p className="mt-2 text-xs text-ink-3">Add the interviewer&apos;s email in Gmail&apos;s &quot;To&quot;.</p>}
      </div>
    </div>
  );
}

function EmailItem({ m, account, meetingEndAt, startOpen = true }: { m: Doc<"jobEmails">; account: string; meetingEndAt?: number; startOpen?: boolean }) {
  const draft = useAction(api.agent.draftEmailReply);
  const edit = useMutation(api.inbox.editReply);
  const markReplied = useMutation(api.inbox.markReplied);
  const [times, setTimes] = useState("");
  const [subject, setSubject] = useState(m.reply?.subject ?? "");
  const [text, setText] = useState(m.reply?.text ?? "");
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  const [now] = useState(() => Date.now());
  // A fresh draft replaces what's on screen; your own edits stay until then.
  const [draftAt, setDraftAt] = useState(m.reply?.at);
  if (m.reply && m.reply.at !== draftAt) {
    setDraftAt(m.reply.at);
    setSubject(m.reply.subject);
    setText(m.reply.text);
  }
  const to = replyTo(m.from);
  const gaps = text.match(/\[[^\]]+\]/g) ?? [];
  const invite = m.stage === "interview" || m.stage === "screening";
  // Google Calendar's invite email is mostly boilerplate and tracking links: show the meeting itself instead.
  const meeting = parseCalendarInvite(m.subject, m.snippet);
  // An invite for a meeting that has already happened needs no reply (19 Nov: Rippling's 16 Nov invite still offered one).
  const end = m.stage === "interview" ? (meetingEnd(m.subject) ?? (meetingEndAt && meetingEndAt >= m.at ? meetingEndAt : null)) : null;
  const over = end !== null && end < now;
  const waiting = needsAnswer(m) && !over;
  // A calendar card for a meeting that's over says so instead of offering Join.
  const calEnd = meeting ? meetingEnd(m.subject) : null;
  const ended = over || (calEnd !== null && calEnd < now);
  // Only the newest email (or one still waiting on you) starts open; older ones fold to a line.
  const [open, setOpen] = useState(startOpen || waiting);
  if (!open)
    return (
      <li className="min-w-0">
        <button type="button" className="flex w-full items-baseline justify-between gap-3 py-3 text-left hover:bg-soft" onClick={() => setOpen(true)}>
          <span className="min-w-0 truncate">
            <span className="font-medium">{meeting ? meeting.title : cleanSubject(m.subject)}</span>
            <span className="text-ink-3"> · {m.from.replace(/<[^>]*>/, "").trim() || m.from}</span>
          </span>
          <span className="shrink-0 text-xs text-ink-3">{timeAgo(m.at)}</span>
        </button>
      </li>
    );
  return (
    <li className="min-w-0 py-4">
      <div className="flex justify-between gap-3">
        <span className="min-w-0 break-words font-medium">{meeting ? meeting.title : cleanSubject(m.subject)}</span>
        <span className="shrink-0 text-xs text-ink-3">{timeAgo(m.at)}</span>
      </div>
      <div className="break-all text-xs text-ink-3">{m.from}</div>
      {meeting ? (
        <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-line px-4 py-3">
          <div className="min-w-0">
            <div className="text-xs text-ink-3">Calendar invite</div>
            {meeting.when && <div className="font-medium">{meeting.when}</div>}
          </div>
          {ended ? (
            <span className="ml-auto rounded-full bg-soft px-3 py-1 text-xs text-ink-3">Ended</span>
          ) : (
            meeting.join && (
              <a className="btn btn-primary btn-sm ml-auto" href={meeting.join} target="_blank" rel="noreferrer">
                Join ↗
              </a>
            )
          )}
        </div>
      ) : (
        <p className="mt-1 whitespace-pre-line text-ink-2 [overflow-wrap:anywhere]">{m.snippet}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {m.messageId && (
          <a className="btn btn-ghost btn-sm" href={gmailLink(account, `#all/${m.messageId}`)} target="_blank" rel="noreferrer">
            Open in Gmail ↗
          </a>
        )}
        {m.repliedAt ? (
          <>
            <span className="text-xs text-good">{m.repliedAt === m.at ? "Automatic note, no answer needed" : `Answered ${timeAgo(m.repliedAt)}`}</span>
            <button className="text-xs text-ink-3 underline" onClick={() => void markReplied({ emailId: m._id, replied: false })}>
              Undo
            </button>
          </>
        ) : over ? (
          <span className="text-xs text-ink-3">The interview has happened, so no reply is needed.</span>
        ) : (
          waiting && (
            <button className="text-xs text-ink-3 underline" onClick={() => void markReplied({ emailId: m._id, replied: true })}>
              Already answered
            </button>
          )
        )}
      </div>
      {waiting && (
        <div className="mt-4 rounded-xl border border-line p-4">
          {invite && (
            <label className="mb-3 block">
              <span className="text-xs text-ink-2">Times that work for you (optional), so the reply can offer them</span>
              <input className="field mt-1 text-sm" value={times} onChange={(e) => setTimes(e.target.value)} placeholder="Tue or Wed after 3pm IST, Thu morning" />
            </label>
          )}
          {m.reply && (
            <>
              <input className="field mb-2 text-sm" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject" />
              <textarea className="field h-44 text-sm leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} aria-label="Reply" />
              {gaps.length > 0 && <p className="mt-1 text-xs text-warn">Fill in {gaps.join(", ")} before you send.</p>}
              {!to && <p className="mt-1 text-xs text-ink-3">This came from a no-reply address: add the recruiter&apos;s email in Gmail&apos;s &quot;To&quot;.</p>}
            </>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {m.reply && (
              <a
                className="btn btn-primary btn-sm"
                href={gmailLink(account, `&view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`)}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  if (subject !== m.reply?.subject || text !== m.reply?.text) void edit({ emailId: m._id, subject, text });
                }}
              >
                Open in Gmail, ready to send ↗
              </a>
            )}
            <button
              className={`btn btn-sm ${m.reply ? "btn-ghost" : "btn-primary"}`}
              disabled={busy}
              onClick={() => start(async () => setState(await attempt(async () => void (await draft({ emailId: m._id, times: times || undefined })))))}
            >
              {busy && <Spinner />}
              {busy ? "Writing…" : m.reply ? "Write it again" : "Draft my reply"}
            </button>
            {m.reply && (
              <button className="btn btn-ghost btn-sm" onClick={() => void markReplied({ emailId: m._id, replied: true })}>
                I sent it
              </button>
            )}
            <Feedback state={busy ? null : state} />
          </div>
        </div>
      )}
    </li>
  );
}

type ApplyForm = NonNullable<Doc<"jobDetails">["applyForm"]>;

/**
 * The application form's own questions with drafted answers, read from Greenhouse, Lever or Ashby.
 * The candidate fixes or fills each one here; the autofill bookmark then puts them in the form.
 */
export function ApplyQuestions({ jobId, form }: { jobId: Id<"jobs">; form?: ApplyForm }) {
  const readForm = useAction(api.applyForm.readForm);
  const read = async () => {
    const r = await readForm({ jobId });
    if (!r.questions) return "This form only asks the standard things (name, email, CV), which the bookmark fills.";
    return r.needsYou ? `Drafted ${r.questions} answers. ${r.needsYou} need your answer: they're marked below.` : `Drafted ${r.questions} answers. Check them below.`;
  };
  if (!form || (form.source === "pasted" && !form.questions.length)) {
    return (
      <div className="mb-4 space-y-3">
        <p className="text-sm text-ink-2">Read the form&apos;s own questions (like &quot;Why us?&quot; or visa and notice questions) and draft answers from your CV, before you open it.</p>
        <ActionButton variant="ghost" pending="Reading the form…" run={read}>
          Read the form&apos;s questions
        </ActionButton>
        <PasteQuestion jobId={jobId} />
      </div>
    );
  }
  if (!form.questions.length) return <PasteQuestion jobId={jobId} />;
  const open = form.questions.filter((q) => q.needsYou).length;
  return (
    <div className="mb-4">
      <div className="mb-2 flex flex-wrap items-baseline gap-2">
        <div className="label">This form&apos;s questions</div>
        <span className={`text-xs ${open ? "text-warn" : "text-ink-3"}`}>{open ? `${open} need your answer` : "All drafted. Check them before you apply."}</span>
      </div>
      <ul className="space-y-3">
        {form.questions.map((q, i) => (
          <AnswerRow key={`${i}-${q.question}-${q.answer}`} jobId={jobId} index={i} q={q} />
        ))}
      </ul>
      <div className="mt-2">
        <ActionButton size="sm" variant="ghost" pending="Reading the form…" run={read}>
          {form.source === "pasted" ? "Read the form's questions" : "Read again and redraft"}
        </ActionButton>
      </div>
      <div className="mt-4">
        <PasteQuestion jobId={jobId} />
      </div>
    </div>
  );
}

/**
 * Any question from any application form ("Why Freshworks?", "Tell us about a deal you lost"), pasted in and
 * answered from the CV, the job and the company notes. The answer joins the list above, ready to edit and autofill.
 */
function PasteQuestion({ jobId }: { jobId: Id<"jobs"> }) {
  const answer = useAction(api.applyForm.answerQuestion);
  const [question, setQuestion] = useState("");
  const [words, setWords] = useState(120);
  return (
    <div className="space-y-2 rounded-lg border border-line p-3">
      <div className="label">Got a question on the form?</div>
      <p className="text-sm text-ink-2">Paste it here, like &quot;Why do you want to work at this company?&quot;. JobPipe answers from your CV and this job, and never makes up facts.</p>
      <textarea className="field text-sm" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Paste the question from the application form" />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-sm text-ink-2">
          About
          <select className="field w-auto py-1 text-sm" value={words} onChange={(e) => setWords(Number(e.target.value))}>
            {[30, 60, 120, 200, 300].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          words
        </label>
        <ActionButton
          size="sm"
          pending="Writing the answer…"
          run={async () => {
            if (question.trim().length < 5) return "Paste the question first.";
            const r = await answer({ jobId, question, words });
            setQuestion("");
            return r.needsYou ? "Added below. This one needs your own answer: JobPipe won't guess it." : "Answer added below. Check it, then copy it into the form.";
          }}
        >
          Answer it
        </ActionButton>
      </div>
    </div>
  );
}

function AnswerRow({ jobId, index, q }: { jobId: Id<"jobs">; index: number; q: ApplyForm["questions"][number] }) {
  const edit = useMutation(api.applyAnswers.edit);
  const [value, setValue] = useState(q.answer);
  const [state, setState] = useState<ActionState>(null);
  const save = async (answer: string) => {
    if (answer === q.answer) return;
    setState(await attempt(async () => void (await edit({ jobId, index, answer }))));
  };
  return (
    <li className={`rounded-lg border p-3 ${q.needsYou ? "border-warn" : "border-line"}`}>
      <div className="mb-1 text-sm font-medium">
        {q.question}
        {q.required && <span className="text-ink-3"> (required)</span>}
      </div>
      {q.options ? (
        <select className="field text-sm" value={value} onChange={(e) => (setValue(e.target.value), void save(e.target.value))}>
          <option value="">Pick one…</option>
          {q.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : (
        <textarea className="field text-sm" rows={q.long ? 5 : 1} value={value} onChange={(e) => setValue(e.target.value)} onBlur={() => void save(value)} placeholder={q.needsYou ? "Your answer" : ""} />
      )}
      {q.needsYou && <p className="mt-1 text-xs text-warn">{value.trim() ? "Check this one carefully." : "JobPipe won't guess this one. Answer it yourself."}</p>}
      <Feedback state={state} />
    </li>
  );
}

/**
 * What the job asks for that the tailored CV couldn't prove, as questions you can answer in a line. Answers are
 * saved as your facts (CVs page) and the CV is written again with them. Uses no AI until you choose to rewrite.
 */
export function GapAnswers({ jobId, gaps }: { jobId: Id<"jobs">; gaps: string[] }) {
  const tailor = useAction(api.agent.tailor);
  const addFacts = useMutation(api.users.addFacts);
  const [answers, setAnswers] = useState<string[]>(() => gaps.map(() => ""));
  const [busy, start] = useTransition();
  const [state, setState] = useState<ActionState>(null);
  if (!gaps.length) return null;
  const answered = gaps.map((g, i) => ({ question: `Have you done this: ${g}?`, answer: (answers[i] ?? "").trim() })).filter((a) => a.answer);
  return (
    <div className="card p-4">
      <div className="label mb-1">Done any of these? Tell us and we&apos;ll add it</div>
      <p className="mb-3 text-xs text-ink-3">Only what&apos;s true, in a line or two, with a number if you have one (how many people, which region, how often). Leave the rest blank.</p>
      <div className="space-y-3">
        {gaps.map((g, i) => (
          <label key={g} className="block">
            <span className="text-sm font-medium">{g}</span>
            <textarea className="field mt-1 h-14 text-sm" value={answers[i] ?? ""} onChange={(e) => setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))} placeholder="e.g. Yes: ran the weekly forecast call for 8 AEs in APAC for 2 years" />
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={busy || !answered.length}
          onClick={() =>
            start(async () =>
              setState(
                await attempt(async () => {
                  await addFacts({ facts: answered });
                  await tailor({ jobId });
                  setAnswers(gaps.map(() => ""));
                  return "Rewritten with your answers.";
                }),
              ),
            )
          }
        >
          {busy && <Spinner />}
          {busy ? "Writing…" : "Add my answers and rewrite the CV"}
        </button>
        <LeftToday kind="cvsLeft" label="tailored CVs" />
        <Feedback state={busy ? null : state} />
      </div>
      {busy && <WritingProgress />}
    </div>
  );
}
