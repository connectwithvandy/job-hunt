"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useAction, useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ALL_MODES, CITY_CHOICES, CUSTOM_COLORS, PRESET_TRACKS, type WorkMode } from "../../convex/lib/defaults";
import { salesTitle } from "../../convex/lib/salesRoles";
import { errorMessage } from "@/lib/errors";
import { rolesFromCv } from "@/lib/rolesFromCv";
import { uploadFile } from "@/lib/upload";
import { Logo } from "@/components/Sidebar";
import { Spinner } from "./ui";
import { Waitlist } from "./Waitlist";

type Me = NonNullable<FunctionReturnType<typeof api.users.me>>;
type Access = NonNullable<FunctionReturnType<typeof api.access.status>>;
type CvRole = { role: string; company?: string; start: string; end: string };
type Screen = "upload" | "reading" | "details" | "questions" | "noCv" | "noCvQuestions" | "notSales" | "waiting";

const MAX_ROLES = 8;
const NOTICE = ["30 days", "Immediate", "60 days", "90 days"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const chipClass = (on: boolean) =>
  `rounded-full border px-4 py-1.5 text-sm ${on ? "border-ink bg-ink font-medium text-paper" : "border-line bg-card text-ink-2 hover:text-ink"}`;

/** "Mar 2021", "03/2021" or "2021" as a month count; null when there's no year. */
function toMonth(s: string): number | null {
  const year = s.match(/\d{4}/);
  if (!year) return null;
  const lower = s.toLowerCase();
  const named = MONTHS.findIndex((m) => lower.includes(m));
  const numbered = s.match(/\b(\d{1,2})[/.-]\d{4}/);
  const month = named >= 0 ? named : numbered ? Math.min(11, Math.max(0, Number(numbered[1]) - 1)) : 0;
  return Number(year[0]) * 12 + month;
}

/** Years in sales or GTM roles, from the CV's dates. Shown for them to check, never used to judge them. */
function yearsInSales(roles: CvRole[]): string {
  const now = new Date().getFullYear() * 12 + new Date().getMonth();
  let months = 0;
  for (const r of roles) {
    if (!salesTitle(r.role)) continue;
    const start = toMonth(r.start);
    const end = !r.end.trim() || /present|current|now|date/i.test(r.end) ? now : toMonth(r.end);
    if (start !== null && end !== null && end >= start) months += end - start + 1;
  }
  return months ? String(Math.max(1, Math.round(months / 12))) : "";
}

/** The CV's city as one of the quick picks when it is one ("Bangalore, India" is Bengaluru), else as written. */
function cityFrom(location: string): string {
  const l = location.toLowerCase();
  if (!l.trim()) return "";
  if (/bengaluru|bangalore/.test(l)) return "Bengaluru";
  if (/mumbai|bombay|navi mumbai|thane/.test(l)) return "Mumbai";
  if (/delhi|gurgaon|gurugram|noida|ncr/.test(l)) return "Delhi NCR";
  if (/remote/.test(l)) return "";
  return CITY_CHOICES.find((c) => l.includes(c.toLowerCase())) ?? location.split(",")[0].trim();
}

const presetName = (key: string) => PRESET_TRACKS.find((p) => p.key === key)?.name ?? "";

/** Typed roles as search tracks: one that matches a preset uses it, anything else becomes its own track. */
function toTracks(roles: string[]) {
  const out: { key: string; name: string; color: string; titles: string[]; pitch: string; status: "active" }[] = [];
  let custom = 0;
  for (const role of roles) {
    const name = role.trim();
    if (!name) continue;
    const lower = name.toLowerCase();
    const preset =
      PRESET_TRACKS.find((p) => p.name.toLowerCase() === lower || p.titles.some((t) => t.toLowerCase() === lower)) ??
      PRESET_TRACKS.find((p) => p.key === rolesFromCv([name], PRESET_TRACKS)[0]);
    if (preset) {
      if (!out.some((t) => t.key === preset.key))
        out.push({ key: preset.key, name: preset.name, color: preset.color, titles: [...preset.titles], pitch: preset.pitch, status: "active" });
    } else if (!out.some((t) => t.name.toLowerCase() === lower)) {
      const slug = lower.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "track";
      out.push({
        key: `${slug}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        color: CUSTOM_COLORS[custom++ % CUSTOM_COLORS.length],
        titles: [name],
        pitch: "",
        status: "active",
      });
    }
  }
  return out.slice(0, MAX_ROLES);
}

/** The picked places as the one saved line the search reads, plus the work types. */
function placeFrom(picked: string[]): { location: string; workModes: WorkMode[] } {
  const cities = picked.filter((p) => p !== "Remote");
  const remote = picked.includes("Remote");
  if (!cities.length) return remote ? { location: "Remote", workModes: ["remote"] } : { location: "India", workModes: ALL_MODES };
  return { location: cities.join(", "), workModes: remote ? ALL_MODES : ["onsite", "hybrid"] };
}

/** Details as the CV gave them: from a fresh read, or from the saved CV when they come back mid-way. */
type Found = { name: string; email: string; phone: string; location: string; linkedin: string; roles: CvRole[] };

function foundFromMe(me: Me): Found | null {
  const r = me.resume;
  if (!r) return null;
  return { name: r.name, email: r.contact.email || me.email, phone: r.contact.phone, location: r.contact.location, linkedin: r.contact.linkedin, roles: r.experience };
}

/**
 * CV-first sign-up (1 Dec 2026). The CV fills in the details and decides whether they get in: a sales or GTM role
 * lets them straight in, anything else waits for the owner. No CV: name, LinkedIn and the roles they want.
 * One component from signing in to the first jobs, so nothing typed is lost when they're let in mid-way.
 */
export function Signup({ me, access }: { me: Me | null; access: Access }) {
  const { signOut } = useAuthActions();
  const join = useMutation(api.access.join);
  const [screen, setScreen] = useState<Screen>(() => {
    if (!access.approved) return access.answered ? "waiting" : "upload";
    if (me?.resume) return "details";
    return me?.waitlist.role ? "noCvQuestions" : "upload";
  });
  const [found, setFound] = useState<Found | null>(() => (me ? foundFromMe(me) : null));
  const [noCvRoles, setNoCvRoles] = useState<string[]>(() => (me?.waitlist.role ? me.waitlist.role.split(",").map((r) => r.trim()).filter(Boolean) : []));
  const [mainRole, setMainRole] = useState("");
  const [years, setYears] = useState("");
  const [part, setPart] = useState(0);
  const [notSalesWhy, setNotSalesWhy] = useState<{ kind: "cv" | "typed"; text: string; name: string }>({ kind: "cv", text: "", name: "" });

  useEffect(() => {
    if (access.onWaitlist) return;
    // The invite code saved when they arrived by a friend's link (SignIn keeps it).
    let ref: string | undefined;
    let source: string | undefined;
    try {
      ref = localStorage.getItem("jobpipeRef") ?? undefined;
      source = localStorage.getItem("jobpipeSource") ?? undefined;
    } catch {}
    void join({ ...(ref && { ref }), ...(source && { source }) });
  }, [access.onWaitlist, join]);

  if (screen === "waiting") return <Waitlist email={access.email} onWaitlist answered rejected={access.rejected} />;

  const cvRoles = found?.roles ?? [];
  const presetKeys = rolesFromCv(cvRoles.map((r) => r.role), PRESET_TRACKS);
  const suggested = presetName(presetKeys[0] ?? "") || cvRoles[0]?.role || "";

  // One question a screen (17 Dec 2026): CV, roles, where, how soon. Without a CV: roles typed first, then where, how soon.
  const steps: Record<Screen, [number, number]> = {
    upload: [1, 4],
    reading: [1, 4],
    details: [1, 4],
    questions: [2 + part, 4],
    notSales: [2, notSalesWhy.kind === "cv" ? 4 : 3],
    noCv: [1, 3],
    noCvQuestions: [2 + part, 3],
    waiting: [1, 1],
  };
  const [at, of] = steps[screen];

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 md:py-20">
      <div className="flex items-center justify-between gap-4">
        <Logo />
        <button type="button" className="text-sm text-ink-3 hover:text-ink" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
      <div className="mt-8 flex gap-1.5" aria-label={`Step ${at} of ${of}`}>
        {Array.from({ length: of }, (_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i < at ? "bg-accent" : "bg-line"}`} />
        ))}
      </div>
      <div className="mt-10">
        {(screen === "upload" || screen === "reading") && (
          <StepUpload
            reading={screen === "reading"}
            onReading={() => setScreen("reading")}
            onBack={() => setScreen("upload")}
            onNoCv={() => setScreen("noCv")}
            onRead={(read) => {
              setFound(read);
              if (read.letIn || access.approved) {
                setScreen("details");
                setMainRole("");
                setPart(0);
              } else {
                const latest = read.roles[0]?.role;
                setNotSalesWhy({ kind: "cv", text: latest ? `Your CV shows ${latest} roles` : "Your CV doesn’t show a sales role", name: read.name.split(" ")[0] });
                setScreen("notSales");
              }
            }}
          />
        )}
        {screen === "details" && found && (
          <StepDetails
            found={found}
            fallbackEmail={me?.email ?? access.email}
            years={years || yearsInSales(cvRoles)}
            setYears={setYears}
            onDone={() => {
              setPart(0);
              setScreen("questions");
            }}
          />
        )}
        {screen === "questions" && (
          <StepQuestions
            me={me}
            mainRole={mainRole || suggested}
            setMainRole={setMainRole}
            roles={[]}
            otherRoles={presetKeys.map(presetName).filter((n) => n && n !== (mainRole || suggested))}
            withRoles
            part={part}
            setPart={setPart}
            startPlaces={[cityFrom(found?.location ?? ""), "Remote"].filter(Boolean)}
            years={years || yearsInSales(cvRoles)}
            onBack={() => setScreen("details")}
          />
        )}
        {screen === "noCv" && (
          <StepNoCv
            startName={me?.waitlist.name || ""}
            roles={noCvRoles}
            setRoles={setNoCvRoles}
            onBack={() => setScreen("upload")}
            onIn={() => {
              setPart(0);
              setScreen("noCvQuestions");
            }}
            onNotSales={(name, role) => {
              setNotSalesWhy({ kind: "typed", text: role, name: name.split(" ")[0] });
              setScreen("notSales");
            }}
          />
        )}
        {screen === "noCvQuestions" && (
          <StepQuestions
            me={me}
            mainRole=""
            setMainRole={() => {}}
            roles={noCvRoles}
            otherRoles={[]}
            withRoles={false}
            part={part}
            setPart={setPart}
            startPlaces={[]}
            years=""
            onBack={() => setScreen("noCv")}
          />
        )}
        {screen === "notSales" && <StepNotSales why={notSalesWhy} total={notSalesWhy.kind === "cv" ? 3 : 2} />}
      </div>
    </div>
  );
}

function Heading({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <>
      <h1 className="display text-4xl md:text-5xl">{title}</h1>
      {sub && <p className="mt-3 text-ink-2">{sub}</p>}
    </>
  );
}

function FieldLabel({ text, tag }: { text: string; tag?: string }) {
  return (
    <span className="label flex flex-wrap items-baseline gap-x-2">
      {text}
      {tag && <span className="text-xs font-normal normal-case tracking-normal text-ink-3">{tag}</span>}
    </span>
  );
}

type Read = Found & { letIn: boolean };

const READ_STEPS = ["Opening your file", "Finding your name and contact", "Reading your roles", "Counting your years in sales"];

/** Moving checklist while the CV is read, so the wait feels like progress. Each line ticks off every ~3 seconds; the last waits. */
function ReadingSteps() {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setAt((n) => Math.min(n + 1, READ_STEPS.length - 1)), 3000);
    return () => clearInterval(t);
  }, []);
  return (
    <>
      <ul className="mt-6 space-y-2.5">
        {READ_STEPS.slice(0, at + 1).map((step, i) => (
          <li key={step} className="read-step flex items-center gap-2.5 text-sm">
            {i < at ? <span className="w-4 text-center text-ink">✓</span> : <Spinner />}
            <span className={i < at ? "text-ink-3" : "text-ink"}>{step}{i === at ? "…" : ""}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-ink-3">About 15 seconds. Keep this page open.</p>
    </>
  );
}

function StepUpload({
  reading,
  onReading,
  onBack,
  onNoCv,
  onRead,
}: {
  reading: boolean;
  onReading: () => void;
  onBack: () => void;
  onNoCv: () => void;
  onRead: (read: Read) => void;
}) {
  const uploadUrl = useMutation(api.users.signupUploadUrl);
  const readCv = useAction(api.agent.readSignupCv);
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Read | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const start = async () => {
    if (!file) return setError("Choose your CV file first.");
    setError("");
    setResult(null);
    onReading();
    try {
      const storageId = (await uploadFile(await uploadUrl(), file)) as Id<"_storage">;
      const read = await readCv({ storageId, fileName: file.name });
      if (!read.letIn) return onRead(read);
      setResult(read);
    } catch (err) {
      setError(errorMessage(err));
      onBack();
    }
  };

  if (reading) {
    const latest = result?.roles[0];
    const facts = result && [
      result.name && "name",
      result.email && "email",
      result.phone && "phone",
      result.location && cityFrom(result.location),
      yearsInSales(result.roles) && `${yearsInSales(result.roles)} ${yearsInSales(result.roles) === "1" ? "year" : "years"} in sales`,
      latest && `latest role ${latest.role}${latest.company ? ` at ${latest.company}` : ""}`,
    ].filter(Boolean);
    return (
      <div>
        <Heading title={result ? "Read your CV" : "Reading your CV…"} sub={file?.name} />
        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-line">
          {result ? <div className="h-full w-full rounded-full bg-accent" /> : <div className="read-sweep h-full w-1/3 rounded-full bg-accent" />}
        </div>
        {!result && <ReadingSteps />}
        {result && (
          <>
            <p className="mt-6 text-ink-2">Found: {facts?.length ? `${facts.join(", ")}.` : "your work history."}</p>
            <button className="btn btn-primary mt-8" onClick={() => onRead(result)}>
              See my details
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div>
      <Heading title="Start with your CV" sub="We read it, fill in the rest, and match you to jobs much better." />
      <label
        className={`card mt-8 flex cursor-pointer flex-col items-center justify-center border-2 border-dashed px-6 py-12 text-center ${drag ? "border-ink" : "border-line"}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files[0];
          if (f) setFile(f);
        }}
      >
        <input ref={input} type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <span className="font-medium">{file ? file.name : "Drop your CV here"}</span>
        <span className="mt-1 text-sm text-ink-3">{file ? "Click to pick a different file" : "PDF or Word"}</span>
      </label>
      {error && <p className="mt-4 text-sm text-bad">{error}</p>}
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button className="btn btn-primary" onClick={() => (file ? void start() : input.current?.click())}>
          Read my CV
        </button>
        <button type="button" className="text-sm text-ink-3 underline-offset-4 hover:text-ink hover:underline" onClick={onNoCv}>
          No CV handy? Continue without it
        </button>
      </div>
    </div>
  );
}

function StepDetails({
  found,
  fallbackEmail,
  years,
  setYears,
  onDone,
}: {
  found: Found;
  fallbackEmail: string;
  years: string;
  setYears: (s: string) => void;
  onDone: () => void;
}) {
  const save = useMutation(api.users.saveDetails);
  const [first, ...rest] = found.name.trim().split(/\s+/);
  const [form, setForm] = useState({
    firstName: first ?? "",
    surname: rest.join(" "),
    email: found.email || fallbackEmail,
    phone: found.phone,
    city: cityFrom(found.location) || found.location,
    linkedin: found.linkedin,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const fromCv = "from your CV";
  const latest = found.roles[0]?.role ?? "";

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await save(form);
          onDone();
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Heading title="We filled this from your CV" sub="Check it, and change anything that's wrong." />
      <div className="card mt-8 space-y-5 p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <FieldLabel text="First name" tag={fromCv} />
            <input className="field mt-2" value={form.firstName} onChange={set("firstName")} required />
          </label>
          <label className="block">
            <FieldLabel text="Surname" tag={fromCv} />
            <input className="field mt-2" value={form.surname} onChange={set("surname")} />
          </label>
        </div>
        <label className="block">
          <FieldLabel text="Email" tag={fromCv} />
          <input className="field mt-2" type="email" value={form.email} onChange={set("email")} />
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <FieldLabel text="Phone" tag={fromCv} />
            <input className="field mt-2" type="tel" value={form.phone} onChange={set("phone")} />
          </label>
          <label className="block">
            <FieldLabel text="City" tag={fromCv} />
            <input className="field mt-2" value={form.city} onChange={set("city")} />
          </label>
        </div>
        <label className="block">
          <FieldLabel text="LinkedIn" tag={fromCv} />
          <input className="field mt-2" value={form.linkedin} onChange={set("linkedin")} placeholder="linkedin.com/in/…" />
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <FieldLabel text="Latest role" tag={fromCv} />
            <input className="field mt-2 text-ink-2" value={latest} readOnly />
          </label>
          <label className="block">
            <FieldLabel text="Years in sales" tag={fromCv} />
            <input className="field mt-2" inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value.replace(/[^\d.]/g, "").slice(0, 4))} />
          </label>
        </div>
      </div>
      {error && <p className="mt-4 text-sm text-bad">{error}</p>}
      <button className="btn btn-primary mt-8" disabled={busy}>
        {busy && <Spinner />}
        Looks right
      </button>
    </form>
  );
}

/** Chips that can be turned off, plus a "+ Type …" box that adds more. */
function Chips({
  items,
  on,
  toggle,
  add,
  addLabel,
  placeholder,
}: {
  items: string[];
  on: string[];
  toggle: (s: string) => void;
  add: (s: string) => void;
  addLabel: string;
  placeholder: string;
}) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const commit = () => {
    const t = text.trim();
    if (t) add(t);
    setText("");
    setTyping(false);
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {items.map((i) => (
        <button key={i} type="button" className={chipClass(on.includes(i))} aria-pressed={on.includes(i)} onClick={() => toggle(i)}>
          {i}
        </button>
      ))}
      {typing ? (
        <input
          autoFocus
          className="field w-56 py-1.5 text-sm"
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Escape") setTyping(false);
          }}
        />
      ) : (
        <button type="button" className={`${chipClass(false)} border-dashed`} onClick={() => setTyping(true)}>
          {addLabel}
        </button>
      )}
    </div>
  );
}

/** The sign-up questions, one a screen: roles (with a CV), where, how soon. `part` counts the screens. */
function StepQuestions({
  me,
  mainRole,
  setMainRole,
  roles,
  otherRoles,
  withRoles,
  part,
  setPart,
  startPlaces,
  years,
  onBack,
}: {
  me: Me | null;
  mainRole: string;
  setMainRole: (s: string) => void;
  roles: string[];
  otherRoles: string[];
  withRoles: boolean;
  part: number;
  setPart: (n: number) => void;
  startPlaces: string[];
  years: string;
  onBack: () => void;
}) {
  const saveAnswers = useMutation(api.users.saveAnswers);
  const complete = useMutation(api.users.completeOnboarding);
  const setAutopilot = useMutation(api.users.setAutopilot);
  const findJobs = useAction(api.agent.findJobs);
  const [roleItems, setRoleItems] = useState(otherRoles);
  const [rolesOn, setRolesOn] = useState(otherRoles);
  const [placeItems, setPlaceItems] = useState(() => [...new Set([...startPlaces.filter((p) => p !== "Remote"), ...CITY_CHOICES, "Remote"])]);
  const [placesOn, setPlacesOn] = useState(startPlaces);
  const [notice, setNotice] = useState(NOTICE[0]);
  const [pay, setPay] = useState("");
  const [morning, setMorning] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const flip = (list: string[], set: (l: string[]) => void, s: string) => set(list.includes(s) ? list.filter((x) => x !== s) : [...list, s]);
  const addTo = (items: string[], setItems: (l: string[]) => void, on: string[], setOn: (l: string[]) => void, s: string) => {
    const known = items.find((i) => i.toLowerCase() === s.toLowerCase()) ?? s;
    if (!items.includes(known)) setItems([...items, known]);
    if (!on.includes(known)) setOn([...on, known]);
  };

  const parts = withRoles ? (["roles", "where", "when"] as const) : (["where", "when"] as const);
  const now = parts[Math.min(part, parts.length - 1)];
  const back = () => (part > 0 ? setPart(part - 1) : onBack());
  const next = () => {
    if (now === "roles" && !toTracks([mainRole, ...rolesOn]).length) return setError("Type the role you'll apply for.");
    setError("");
    setPart(part + 1);
  };

  return (
    <div>
      {now === "roles" && (
        <>
          <Heading title="Which roles?" sub="Suggested from your CV. Change anything." />
          <div className="card mt-8 space-y-7 p-6">
            <label className="block">
              <span className="label">Role you&apos;ll apply for</span>
              <input className="field mt-2" value={mainRole} onChange={(e) => setMainRole(e.target.value)} placeholder="e.g. Account Executive" />
            </label>
            <div>
              <span className="label">Any other roles you&apos;d take?</span>
              <Chips
                items={roleItems}
                on={rolesOn}
                toggle={(s) => flip(rolesOn, setRolesOn, s)}
                add={(s) => addTo(roleItems, setRoleItems, rolesOn, setRolesOn, s)}
                addLabel="+ Type a role"
                placeholder="e.g. Partnerships"
              />
            </div>
          </div>
        </>
      )}
      {now === "where" && (
        <>
          <Heading title="Where do you want to work?" sub="Pick as many as you like." />
          <div className="card mt-8 p-6">
            <Chips
              items={placeItems}
              on={placesOn}
              toggle={(s) => flip(placesOn, setPlacesOn, s)}
              add={(s) => addTo(placeItems, setPlaceItems, placesOn, setPlacesOn, cityFrom(s) || s)}
              addLabel="+ City"
              placeholder="e.g. Kochi"
            />
            {/* Kept in place when hidden, so picking a city doesn't move the Next button up under the pointer (17 Dec 2026). */}
            <p className={`mt-3 text-xs text-ink-3 ${placesOn.length ? "invisible" : ""}`}>Nothing picked searches all of India.</p>
          </div>
        </>
      )}
      {now === "when" && (
        <>
          <Heading title="How soon can you start?" />
          <div className="card mt-8 space-y-7 p-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className="label">Notice period</span>
                <select className="field mt-2" value={notice} onChange={(e) => setNotice(e.target.value)}>
                  {NOTICE.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">Expected pay (lakhs a year, optional)</span>
                <input className="field mt-2" inputMode="decimal" value={pay} placeholder="e.g. 18" onChange={(e) => setPay(e.target.value.replace(/[^\d.]/g, "").slice(0, 6))} />
              </label>
            </div>
            <label className="flex items-start gap-3">
              <input type="checkbox" className="mt-1 accent-[var(--accent)]" checked={morning} onChange={(e) => setMorning(e.target.checked)} />
              <span>
                <span className="font-medium">Search for me every morning</span>
                <span className="mt-0.5 block text-sm text-ink-3">New jobs every morning, best guesses first. Turn it off any time on Today.</span>
              </span>
            </label>
          </div>
        </>
      )}
      {error && <p className="mt-4 text-sm text-bad">{error}</p>}
      <div className="mt-8 flex items-center gap-4">
        {now !== "when" ? (
          <button className="btn btn-primary" onClick={next}>
            Next
          </button>
        ) : (
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              const tracks = toTracks([...roles, mainRole, ...rolesOn]);
              if (!tracks.length) return setError("Add at least one role.");
              setBusy(true);
              setError("");
              try {
                const mine = [
                  { question: "Notice period", answer: notice },
                  { question: "Expected CTC", answer: pay ? `₹${pay} L` : "" },
                  { question: "Years in sales", answer: years },
                ].filter((a) => a.answer);
                const kept = (me?.answers ?? []).filter((a) => !mine.some((m) => m.question === a.question));
                await saveAnswers({ answers: [...kept, ...mine] });
                await complete({ tracks, ...placeFrom(placesOn) });
                if (morning) await setAutopilot({ on: true });
                // The first searches; guesses stream into Today as they land, and Today says so meanwhile.
                try {
                  sessionStorage.setItem("firstSearchAt", String(Date.now()));
                localStorage.setItem("signedUpAt", String(Date.now()));
                  sessionStorage.removeItem("firstSearchError");
                } catch {}
                for (const t of tracks)
                  void findJobs({ trackKey: t.key, guessOnly: true }).catch((err) => {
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
        )}
        <button type="button" className="text-sm text-ink-3 hover:text-ink" onClick={back}>
          Back
        </button>
      </div>
    </div>
  );
}

function StepNoCv({
  startName,
  roles,
  setRoles,
  onBack,
  onIn,
  onNotSales,
}: {
  startName: string;
  roles: string[];
  setRoles: (r: string[]) => void;
  onBack: () => void;
  onIn: () => void;
  onNotSales: (name: string, role: string) => void;
}) {
  const describe = useMutation(api.access.describeRoles);
  const [name, setName] = useState(startName);
  const [linkedin, setLinkedin] = useState("");
  const [typed, setTyped] = useState("");
  const [adding, setAdding] = useState(roles.length === 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const addTyped = () => {
    const t = typed.trim();
    if (t && !roles.some((r) => r.toLowerCase() === t.toLowerCase())) setRoles([...roles, t]);
    setTyped("");
  };

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const all = typed.trim() && !roles.some((r) => r.toLowerCase() === typed.trim().toLowerCase()) ? [...roles, typed.trim()] : roles;
        if (all !== roles) setRoles(all);
        setTyped("");
        setBusy(true);
        setError("");
        try {
          if (await describe({ name, linkedin, roles: all })) onIn();
          else onNotSales(name, all.join(", "));
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Heading title="No CV? No problem" sub="Tell us what you're after. Your matches get much sharper once you add your CV, any time." />
      <div className="card mt-8 space-y-5 p-6">
        <label className="block">
          <span className="label">Your name</span>
          <input className="field mt-2" value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="block">
          <FieldLabel text="LinkedIn" tag="optional" />
          <input className="field mt-2" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="linkedin.com/in/…" />
        </label>
        <div>
          <FieldLabel text="Roles you're after" tag="add one or more, type anything" />
          {(adding || !roles.length) && (
            <input
              className="field mt-2"
              value={typed}
              autoFocus={roles.length > 0}
              placeholder="e.g. Account Executive, RevOps, Partnerships"
              onChange={(e) => setTyped(e.target.value)}
              onBlur={() => {
                addTyped();
                if (roles.length || typed.trim()) setAdding(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addTyped();
                }
              }}
            />
          )}
          {roles.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {roles.map((r) => (
                <button key={r} type="button" className={chipClass(true)} onClick={() => setRoles(roles.filter((x) => x !== r))} aria-label={`Remove ${r}`}>
                  {r} &times;
                </button>
              ))}
              {!adding && (
                <button type="button" className={`${chipClass(false)} border-dashed`} onClick={() => setAdding(true)}>
                  + Add another
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {error && <p className="mt-4 text-sm text-bad">{error}</p>}
      <div className="mt-8 flex items-center gap-4">
        {/* No blur on press: the roles box would shrink and move this button before the click lands. Submit adds typed text. */}
        <button className="btn btn-primary" disabled={busy || (!roles.length && !typed.trim())} onMouseDown={(e) => e.preventDefault()}>
          {busy && <Spinner />}
          Continue
        </button>
        <button type="button" className="text-sm text-ink-3 hover:text-ink" onClick={onBack}>
          Back
        </button>
      </div>
    </form>
  );
}

function StepNotSales({ why }: { why: { kind: "cv" | "typed"; text: string; name: string }; total: number }) {
  const setNote = useMutation(api.access.setNote);
  const [note, setNoteText] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const line =
    why.kind === "cv" ? `${why.text}, and JobPipe is built for sales and GTM roles.` : `“${why.text}” isn’t a sales or GTM role, and JobPipe is built for those.`;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await setNote({ note });
          setSent(true);
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Heading title={why.name ? `Thanks, ${why.name}` : "Thanks"} sub={line} />
      {sent ? (
        <p className="mt-8 text-lg text-ink-2">Got it. We&apos;ll check and email you, usually within a day.</p>
      ) : (
        <>
          <label className="card mt-8 block p-6">
            <span className="label">Moving into sales? Tell us a bit (optional)</span>
            <textarea className="field mt-2 min-h-24" value={note} onChange={(e) => setNoteText(e.target.value)} placeholder="e.g. switching to Solutions Engineering" maxLength={500} />
          </label>
          {error && <p className="mt-4 text-sm text-bad">{error}</p>}
          <button className="btn btn-primary mt-8" disabled={busy}>
            {busy && <Spinner />}
            Send
          </button>
          <p className="mt-4 text-sm text-ink-3">We&apos;ll check and email you, usually within a day.</p>
        </>
      )}
    </form>
  );
}
