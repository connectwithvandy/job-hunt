"use client";

import { useAction, useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { CUSTOM_COLORS, PRESET_TRACKS } from "../../convex/lib/defaults";
import { errorMessage } from "@/lib/errors";
import { uploadFile } from "@/lib/upload";
import { LocationPicker } from "./forms";
import type { WorkMode } from "../../convex/lib/defaults";
import { Spinner } from "./ui";
import { rolesFromCv } from "@/lib/rolesFromCv";
import { Logo } from "@/components/Sidebar";

type Me = NonNullable<FunctionReturnType<typeof api.users.me>>;
const MAX_ROLES = 8;
type Choice = { key: string; name: string; color: string; titles: string[]; pitch: string };

/** The role they picked on the waitlist, as the preset it matches. */
const WAITLIST_ROLE: Record<string, string> = {
  "Account Executive": "account-executive",
  "SDR / BDR": "sdr",
  "Sales leadership": "sales-leadership",
  "Customer Success": "customer-success",
  "GTM strategy / AI GTM": "gtm-strategy",
  "GTM Engineering": "gtm-engineering",
};

const fileClass =
  "mt-2 block w-full text-sm text-ink-2 file:mr-3 file:rounded-full file:border-0 file:bg-soft file:px-4 file:py-2 file:text-sm file:font-medium file:text-ink hover:file:bg-line";

export function Onboarding({ me }: { me: Me }) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(me.resume ? 2 : 1);
  // Starts with the role they named on the waitlist already ticked.
  const [chosen, setChosen] = useState<Choice[]>(() => PRESET_TRACKS.filter((p) => p.key === WAITLIST_ROLE[me.waitlist.role]));
  const [location, setLocation] = useState(me.location || "India");
  const [modes, setModes] = useState<WorkMode[]>(me.workModes);
  // Application answers typed on step 4, kept here so Back and Next don't lose them.
  const [answers, setAnswers] = useState<{ question: string; answer: string }[] | null>(null);

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 md:py-20">
      <p className="inline-flex">
        <Logo />
      </p>
      <ol className="mt-8 flex gap-2" aria-label="Progress">
        {[1, 2, 3, 4].map((n) => (
          <li key={n} className={`h-1 flex-1 rounded-full ${n <= step ? "bg-accent" : "bg-line"}`} />
        ))}
      </ol>
      {step === 1 && <StepCv me={me} onDone={() => setStep(2)} />}
      {step === 2 && <StepRoles me={me} chosen={chosen} setChosen={setChosen} onBack={() => setStep(1)} onDone={() => setStep(3)} />}
      {step === 3 && <StepWhere location={location} modes={modes} onChange={(p, m) => (setLocation(p), setModes(m))} onBack={() => setStep(2)} onDone={() => setStep(4)} />}
      {step === 4 && <StepAnswers me={me} location={location} modes={modes} chosen={chosen} rows={answers} setRows={setAnswers} onBack={() => setStep(3)} />}
    </div>
  );
}

function StepCv({ me, onDone }: { me: Me; onDone: () => void }) {
  const generateUploadUrl = useMutation(api.users.generateUploadUrl);
  const setPhoto = useMutation(api.users.setPhoto);
  const readCv = useAction(api.agent.readCv);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  // What it's doing while the CV is read (27 Nov walk: 35 seconds of a lone spinner).
  const [reading, setReading] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!reading || !busy) return;
    const t = setInterval(() => setTick((n) => n + 1), 6000);
    return () => clearInterval(t);
  }, [reading, busy]);

  return (
    <form
      className="mt-10"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const cvs = (form.getAll("cv") as File[]).filter((f) => f.size);
        const photo = form.get("photo") as File | null;
        if (!cvs.length && !me.resume) return setError("Choose your CV file first.");
        if (cvs.length > 5) return setError("Pick up to 5 CVs for now. You can add more later on the CVs page.");
        setError("");
        try {
          if (photo?.size) {
            setBusy("Uploading your photo…");
            await setPhoto({ storageId: (await uploadFile(await generateUploadUrl(), photo)) as Id<"_storage"> });
          }
          const read = async (cv: File, replaceId?: Id<"resumes">) =>
            readCv({
              storageId: (await uploadFile(await generateUploadUrl(), cv)) as Id<"_storage">,
              fileName: cv.name,
              replaceId,
              label: cv.name.replace(/\.[^.]+$/, ""),
            });
          if (cvs.length) {
            setBusy(cvs.length > 1 ? `Reading your ${cvs.length} CVs… a minute or two` : "Reading your CV… about a minute");
            setReading(Date.now());
            // The first file becomes the main CV; the rest are added beside it.
            await read(cvs[0], me.defaultResumeId ?? undefined);
            const results = await Promise.allSettled(cvs.slice(1).map((cv) => read(cv)));
            const failed = cvs.slice(1).filter((_, i) => results[i].status === "rejected");
            if (failed.length) {
              const first = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
              throw new Error(`Couldn't read ${failed.map((f) => f.name).join(", ")}: ${errorMessage(first.reason)} The others are saved.`);
            }
          }
          onDone();
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setBusy("");
        }
      }}
    >
      <h1 className="display text-4xl md:text-5xl">First, your CV.</h1>
      <p className="mt-3 text-ink-2">
        PDF or Word. JobPipe reads it into a master CV with every role, bullet and number. Each job later gets a tailored copy, and nothing gets invented.
      </p>
      <div className="card mt-8 grid gap-6 p-6 sm:grid-cols-2">
        <label className="block">
          <span className="label">Your CVs</span>
          <input type="file" name="cv" multiple accept=".pdf,.docx,.txt,.md" className={fileClass} />
          <span className="mt-2 block text-xs text-ink-3">Have more than one version? Pick them all. The first becomes your main CV.</span>
          <span className="mt-2 block text-xs text-ink-3">
            No CV file to hand? On LinkedIn, open your profile, press More (or Resources), then Save to PDF, and choose that file here.
          </span>
        </label>
        <label className="block">
          <span className="label">Photo (optional)</span>
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className={fileClass} />
        </label>
      </div>
      {error && <p className="mt-4 text-sm text-bad">{error}</p>}
      {busy && reading > 0 && (
        <ol className="mt-6 space-y-1.5 text-sm" aria-live="polite">
          {READING_STEPS.map((line, i) => (
            <li key={line} className={i < Math.min(tick, READING_STEPS.length - 1) ? "text-ink-3" : i === Math.min(tick, READING_STEPS.length - 1) ? "text-ink" : "text-ink-3 opacity-40"}>
              {i < Math.min(tick, READING_STEPS.length - 1) ? "✓ " : "· "}
              {line}
            </li>
          ))}
        </ol>
      )}
      <div className="mt-8 flex items-center gap-4">
        <button className="btn btn-primary" disabled={!!busy}>
          {busy && <Spinner />}
          {busy || "Continue"}
        </button>
        {me.resume && !busy && (
          <button type="button" className="text-sm text-ink-3 hover:text-ink" onClick={onDone}>
            Keep the CV I already uploaded
          </button>
        )}
      </div>
    </form>
  );
}

const READING_STEPS = [
  "Reading every page of your CV",
  "Pulling out each role, company and date",
  "Keeping every number exactly as you wrote it",
  "Spotting the sales skills jobs ask for",
  "Building your master CV",
];

function slug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "track";
}

function StepRoles({ me, chosen, setChosen, onBack, onDone }: { me: Me; chosen: Choice[]; setChosen: (c: Choice[]) => void; onBack: () => void; onDone: () => void }) {
  const latest = me.resume?.experience?.[0]?.role ?? "";
  const fits = rolesFromCv((me.resume?.experience ?? []).map((e) => e.role), PRESET_TRACKS);
  const fromSignUp = PRESET_TRACKS.find((p) => p.key === WAITLIST_ROLE[me.waitlist.role]);
  const [name, setName] = useState("");
  const [titles, setTitles] = useState("");
  const custom = chosen.filter((c) => !PRESET_TRACKS.some((p) => p.key === c.key));
  // The server keeps up to eight roles, so a ninth can't be picked.
  const full = chosen.length >= MAX_ROLES;
  const toggle = (c: Choice) => {
    if (chosen.some((x) => x.key === c.key)) setChosen(chosen.filter((x) => x.key !== c.key));
    else if (!full) setChosen([...chosen, c]);
  };

  return (
    <div className="mt-10">
      <h1 className="display text-4xl md:text-5xl">What are you going for?</h1>
      <p className="mt-3 text-ink-2">
        Pick every kind of role you&apos;d take. Each becomes a <span className="text-ink">role</span> with its own search and its own CV. You can change them anytime.
      </p>
      {/* 27 Nov walk: the role picked at sign-up came back here unexplained, and nothing linked the roles to the CV. */}
      {(fromSignUp || fits.length > 0) && (
        <p className="mt-3 text-sm text-ink-2">
          {fromSignUp && <>{fromSignUp.name} is ticked from your sign-up. </>}
          {fits.length > 0 && latest && <>Your CV says &quot;{latest}&quot;, so the roles marked <span className="text-accent">Fits your CV</span> will score best.</>}
        </p>
      )}
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {PRESET_TRACKS.map((t) => {
          const on = chosen.some((c) => c.key === t.key);
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => toggle(t)}
              className={`card relative overflow-hidden p-5 text-left transition-colors ${on ? "border-accent" : "hover:border-ink-3"}`}
              aria-pressed={on}
            >
              <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: t.color }} />
              <div className="flex items-center justify-between gap-2">
                <span className="display text-lg">
                  {t.name}
                  {fits.includes(t.key) && <span className="ml-2 align-middle text-xs font-normal text-accent">Fits your CV</span>}
                </span>
                <span className={`flex h-5 w-5 items-center justify-center rounded-full border text-xs ${on ? "border-accent bg-accent text-on-accent" : "border-line"}`}>{on ? "✓" : ""}</span>
              </div>
              <p className="mt-2 text-sm text-ink-2">{t.titles.slice(0, 3).join(", ")}</p>
            </button>
          );
        })}
        {custom.map((t) => (
          <button key={t.key} type="button" onClick={() => toggle(t)} className="card border-accent p-5 text-left" aria-pressed>
            <div className="flex items-center justify-between gap-2">
              <span className="display text-lg">{t.name}</span>
              <span className="text-xs text-ink-3">Remove</span>
            </div>
            <p className="mt-2 text-sm text-ink-2">{t.titles.join(", ")}</p>
          </button>
        ))}
      </div>

      <div className="card mt-6 p-5">
        <div className="label mb-3">Something else? Add your own</div>
        <div className="grid gap-3 sm:grid-cols-[1fr_1.5fr_auto]">
          <input className="field" placeholder="Name, e.g. Field Sales" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="field" placeholder="Job titles, comma separated" value={titles} onChange={(e) => setTitles(e.target.value)} />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!name.trim() || !titles.trim() || full}
            onClick={() => {
              const t = titles.split(",").map((s) => s.trim()).filter(Boolean);
              setChosen([...chosen, { key: `${slug(name)}-${Math.random().toString(36).slice(2, 8)}`, name: name.trim(), color: CUSTOM_COLORS[custom.length % CUSTOM_COLORS.length], titles: t, pitch: "" }]);
              setName("");
              setTitles("");
            }}
          >
            Add
          </button>
        </div>
      </div>

      <div className="mt-8 flex items-center gap-4">
        {full && <span className="text-sm text-ink-3">Eight is the most. Untick one to pick another.</span>}
        <button className="btn btn-primary" disabled={!chosen.length} onClick={onDone}>
          Continue with {chosen.length || "no"} {chosen.length === 1 ? "role" : "roles"}
        </button>
        <button type="button" className="text-sm text-ink-3 hover:text-ink" onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  );
}

function StepWhere({ location, modes, onChange, onBack, onDone }: { location: string; modes: WorkMode[]; onChange: (place: string, modes: WorkMode[]) => void; onBack: () => void; onDone: () => void }) {
  return (
    <div className="mt-10">
      <h1 className="display text-4xl md:text-5xl">Where should we search for jobs?</h1>
      <p className="mt-3 text-ink-2">Pick as many cities and work types as you like. Smaller cities list few sales roles, so adding a big city or two finds you far more jobs.</p>
      <div className="mt-8">
        <LocationPicker value={location} modes={modes} onChange={onChange} />
      </div>
      <div className="mt-8 flex items-center gap-4">
        <button className="btn btn-primary" onClick={onDone}>
          Next
        </button>
        <button type="button" className="text-sm text-ink-3 hover:text-ink" onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  );
}

const SETUP_QUESTIONS = [
  { question: "Notice period", placeholder: "e.g. 30 days, or serving notice till 15 Dec" },
  { question: "Current CTC (fixed + variable)", placeholder: "e.g. ₹18 L fixed + ₹6 L variable" },
  { question: "Expected CTC", placeholder: "e.g. ₹28–32 L" },
];

function StepAnswers({
  modes,
  me,
  location,
  chosen,
  rows,
  setRows,
  onBack,
}: {
  me: Me;
  location: string;
  modes: WorkMode[];
  chosen: Choice[];
  rows: { question: string; answer: string }[] | null;
  setRows: (rows: { question: string; answer: string }[]) => void;
  onBack: () => void;
}) {
  const complete = useMutation(api.users.completeOnboarding);
  const saveAnswers = useMutation(api.users.saveAnswers);
  const findJobs = useAction(api.agent.findJobs);
  const setAutopilot = useMutation(api.users.setAutopilot);
  const [busy, setBusy] = useState(false);
  // Their choice; off unless they tick it. They can change it any time on Today.
  const [morning, setMorning] = useState(true);
  // What we already know (sign-up, waitlist, CV), so they don't type it again.
  const linkedin = me.waitlist.linkedin;
  const known = [
    { question: "Full name", answer: me.waitlist.name || me.resume?.name || "" },
    { question: "Email", answer: me.email },
    { question: "LinkedIn profile", answer: linkedin && !linkedin.startsWith("http") ? `https://${linkedin}` : linkedin },
  ].filter((r) => r.answer);
  // Only the three questions nearly every Indian sales form asks (19 Nov: 34 questions here was too many).
  // Name, email and LinkedIn are already known; the rest can be added later under Profile → CVs.
  const base = rows ?? (me.answers.length ? me.answers : known);
  const asked = SETUP_QUESTIONS.map((q) => ({ question: q.question, answer: base.find((b) => b.question === q.question)?.answer ?? "" }));
  const setAnswer = (question: string, answer: string) => {
    const rest = base.filter((b) => b.question !== question);
    setRows([...rest, { question, answer }]);
  };
  const filled = base.filter((r) => r.question.trim() && r.answer.trim());
  const [error, setError] = useState("");

  return (
    <div className="mt-10">
      <h1 className="display text-4xl md:text-5xl">What application forms ask.</h1>
      <p className="mt-3 text-ink-2">Almost every application form asks these. Answer once and JobPipe has them ready when you apply. Skip any; you can change them later.</p>
      <div className="card mt-8 space-y-4 p-5">
        {SETUP_QUESTIONS.map((q) => (
          <label key={q.question} className="block">
            <span className="label mb-1 block">{q.question}</span>
            <input className="field" placeholder={q.placeholder} value={asked.find((a) => a.question === q.question)?.answer ?? ""} onChange={(e) => setAnswer(q.question, e.target.value)} />
          </label>
        ))}
      </div>
      <label className="card mt-8 flex cursor-pointer items-start gap-3 p-5">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--accent)]" checked={morning} onChange={(e) => setMorning(e.target.checked)} />
        <span>
          <span className="font-medium">Search for me every morning</span>
          <span className="mt-1 block text-sm text-ink-2">
            At 8 every morning JobPipe searches all your roles, so you start the day with fresh jobs, best guesses first. Tick the ones you like and press Score for a full fit check. Turn it on or off any time on Today.
          </span>
        </span>
      </label>
      {error && <p className="mt-4 text-sm text-bad">{error}</p>}
      <div className="mt-8 flex items-center gap-4">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              if (rows && filled.length) await saveAnswers({ answers: filled });
              await complete({ tracks: chosen.map((c) => ({ ...c, status: "active" as const })), location, workModes: modes });
              if (morning) await setAutopilot({ on: true });
              // Start the first searches; results stream into the Jobs page as they land, and Today says so meanwhile.
              try {
                sessionStorage.setItem("firstSearchAt", String(Date.now()));
                sessionStorage.removeItem("firstSearchError");
              } catch {}
              // Today shows a failure instead of "finding your first jobs" forever.
              for (const c of chosen)
                void findJobs({ trackKey: c.key }).catch((err) => {
                  try {
                    sessionStorage.setItem("firstSearchError", errorMessage(err));
                  } catch {}
                });
            } catch (err) {
              setError(errorMessage(err));
              setBusy(false);
            }
          }}
        >
          {busy && <Spinner />}
          {busy ? "Setting up…" : "Find my first jobs"}
        </button>
        <button type="button" className="text-sm text-ink-3 hover:text-ink" onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  );
}
