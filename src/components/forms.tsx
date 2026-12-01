"use client";

import { ConvexError } from "convex/values";
import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { ALL_MODES, CITY_CHOICES, LOCATION_CHOICES, PRESET_TRACKS, WORK_MODES, type WorkMode } from "../../convex/lib/defaults";
import { liveBookmarklet } from "@/lib/autofill";
import { parseConnectionsCsv } from "@/lib/connections";
import { myOwnMessages, parseMessagesCsv } from "@/lib/linkedinMessages";
import { errorMessage } from "@/lib/errors";
import { checkLinkedInFile, fileSize } from "@/lib/linkedinFile";
import { uploadFile } from "@/lib/upload";
import { timeAgo } from "./bits";
import type { Resume } from "./ResumeDoc";
import { type ActionState, ActionButton, attempt, Feedback, Spinner } from "./ui";

const fileClass =
  "block w-full max-w-full text-sm text-ink-2 file:mr-3 file:rounded-full file:border-0 file:bg-soft file:px-4 file:py-2 file:text-sm file:font-medium file:text-ink hover:file:bg-line";

/**
 * The file LinkedIn sends is a zip. Taking it as it is saves an unzip step, which is hard on a phone:
 * 2 of 84 people had loaded their connections by 18 Nov, and the ones who asked got stuck on this part.
 */
async function csvFrom(file: File, name: string): Promise<string> {
  if (!/\.zip$/i.test(file.name) && file.type !== "application/zip" && file.type !== "application/x-zip-compressed") return await file.text();
  const { unzipSync, strFromU8 } = await import("fflate");
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.name.split("/").pop()?.toLowerCase() === name.toLowerCase() });
  const found = Object.values(files)[0];
  if (!found) throw new ConvexError(`That zip has no ${name} in it. On LinkedIn's page, make sure ${name === "Connections.csv" ? "Connections" : "Messages"} is ticked, then request the file again.`);
  return strFromU8(found);
}

/**
 * Safari on a Mac unzips downloads by itself, so people end up with a folder, not the zip (1 Dec: the owner
 * picked the folder and nothing happened). These find the CSV we need inside a chosen or dropped folder.
 */
const csvNameFor = (kind: "connections" | "chats") => (kind === "connections" ? "connections.csv" : "messages.csv");

function csvInList(files: FileList | File[] | null | undefined, kind: "connections" | "chats"): File | null {
  const want = csvNameFor(kind);
  return Array.from(files ?? []).find((f) => f.name.toLowerCase() === want) ?? null;
}

async function csvInDroppedFolder(entry: FileSystemEntry, kind: "connections" | "chats"): Promise<File | null> {
  if (entry.isFile) {
    if (entry.name.toLowerCase() !== csvNameFor(kind)) return null;
    return new Promise((res) => (entry as FileSystemFileEntry).file(res, () => res(null)));
  }
  if (!entry.isDirectory) return null;
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const children: FileSystemEntry[] = [];
  // readEntries hands back at most ~100 at a time, so keep asking until it returns none.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((res) => reader.readEntries(res, () => res([])));
    if (!batch.length) break;
    children.push(...batch);
  }
  for (const child of children) {
    const found = await csvInDroppedFolder(child, kind);
    if (found) return found;
  }
  return null;
}

/**
 * The big "Choose the LinkedIn file" box: click or drop. The real file input stays (hidden visually, still
 * reachable by keyboard and screen readers), and the file is checked here before anything uploads.
 */
function LinkedInFilePicker({ kind, file, onFile, disabled }: { kind: "connections" | "chats"; file: File | null; onFile: (f: File | null) => void; disabled?: boolean }) {
  const [over, setOver] = useState(false);
  const [folderMsg, setFolderMsg] = useState("");
  const id = `linkedin-file-${kind}`;
  const csvLabel = kind === "connections" ? "Connections.csv" : "messages.csv";
  const fromFolder = (found: File | null) => {
    if (found) {
      setFolderMsg("");
      onFile(found);
    } else {
      onFile(null);
      setFolderMsg(`That folder has no ${csvLabel} in it. On LinkedIn's page, make sure ${kind === "connections" ? "Connections" : "Messages"} is ticked, then request the file again.`);
    }
  };
  const check = file ? checkLinkedInFile(file, kind) : null;
  return (
    <div className="w-full">
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (disabled) return;
          const entry = e.dataTransfer.items?.[0]?.webkitGetAsEntry?.();
          if (entry?.isDirectory) {
            void csvInDroppedFolder(entry, kind).then(fromFolder);
            return;
          }
          setFolderMsg("");
          onFile(e.dataTransfer.files?.[0] ?? null);
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm transition-colors ${
          over ? "border-accent bg-accent/10" : check?.ok ? "border-good bg-soft" : "border-line bg-soft hover:border-ink-3"
        }`}
      >
        <span className="btn btn-sm">{file ? "Choose a different file" : "Choose the LinkedIn file"}</span>
        {file ? (
          <span className="min-w-0 break-all text-ink">
            {file.name} <span className="text-ink-3">· {fileSize(file.size)}</span>
          </span>
        ) : (
          <span className="text-ink-3">or drop it here. It&apos;s called something like Basic_LinkedInDataExport_….zip</span>
        )}
      </label>
      <input
        id={id}
        type="file"
        accept=".zip,.csv,text/csv,application/zip"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          setFolderMsg("");
          onFile(e.currentTarget.files?.[0] ?? null);
        }}
      />
      <p className="mt-2 text-xs text-ink-3">
        Got a folder instead of a zip? Your Mac unzipped it.{" "}
        <label htmlFor={`${id}-folder`} className={`underline ${disabled ? "" : "cursor-pointer"}`}>
          Choose the folder
        </label>{" "}
        or drop it on the box.
      </p>
      <input
        id={`${id}-folder`}
        type="file"
        className="sr-only"
        disabled={disabled}
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
        onChange={(e) => fromFolder(csvInList(e.currentTarget.files, kind))}
      />
      {folderMsg && (
        <p className="mt-2 text-sm text-bad" role="status">
          {folderMsg}
        </p>
      )}
      {check && !check.ok && (
        <p className="mt-2 text-sm text-bad" role="status">
          {check.message}
        </p>
      )}
    </div>
  );
}

/** "I've requested it": remembered in this browser so the next visit says what's happening instead of starting over. */
export function RequestedNote({ storageKey, what }: { storageKey: string; what: string }) {
  const [at, setAt] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const v = localStorage.getItem(storageKey);
      // The setup guide stores "1"; this page stores the time.
      return v ? (v === "1" ? 0 : Number(v)) : null;
    } catch {
      return null;
    }
  });
  const save = (v: number | null) => {
    setAt(v);
    try {
      if (v === null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, String(v));
    } catch {}
  };
  if (at === null) {
    return (
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => save(Date.now())}>
        I&apos;ve requested my {what}
      </button>
    );
  }
  return (
    <p className="rounded-lg bg-soft px-3 py-2 text-sm text-ink-2">
      Waiting for LinkedIn&apos;s email{at ? ` (requested ${timeAgo(at)})` : ""}. It usually takes 10 to 30 minutes. Check spam if it takes over an
      hour.{" "}
      <button type="button" className="underline" onClick={() => save(null)}>
        Not yet requested
      </button>
    </p>
  );
}

/** One LinkedIn upload: pick the file, check it, then load it in batches with progress. */
function LinkedInUpload({ kind, button, load }: { kind: "connections" | "chats"; button: string; load: (file: File, progress: (s: string) => void) => Promise<string> }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [state, setState] = useState<ActionState>(null);
  const ok = !!file && checkLinkedInFile(file, kind).ok;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        // The button stays off until a good file is chosen, so this only guards against a stray Enter key.
        if (!file || !ok) return;
        setState(await attempt(() => load(file, setBusy)));
        setBusy("");
      }}
    >
      <LinkedInFilePicker
        kind={kind}
        file={file}
        disabled={!!busy}
        onFile={(f) => {
          setFile(f);
          setState(null);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={!ok || !!busy}>
          {busy && <Spinner />}
          {busy || button}
        </button>
        {!file && !busy && <span className="text-xs text-ink-3">Choose the file first.</span>}
        <Feedback state={busy ? null : state} />
      </div>
    </form>
  );
}

export function ImportConnections() {
  const clear = useMutation(api.contacts.clearBatch);
  const importBatch = useMutation(api.contacts.importBatch);
  return (
    <LinkedInUpload
      kind="connections"
      button="Load connections"
      load={async (file, setBusy) => {
        const rows = parseConnectionsCsv(await csvFrom(file, "Connections.csv"));
        if (!rows.length) throw new ConvexError("No connections found in that file. Make sure Connections was ticked on LinkedIn's page, then request it again.");
        setBusy("Replacing your old list…");
        while (await clear()) {
          // keep deleting until the old list is gone
        }
        for (let i = 0; i < rows.length; i += 400) {
          setBusy(`Loading ${Math.min(i + 400, rows.length).toLocaleString()} of ${rows.length.toLocaleString()}…`);
          try {
            await importBatch({ rows: rows.slice(i, i + 400) });
          } catch (err) {
            // The old list is already gone, so say how far it got rather than leave a silent half list.
            throw new Error(`Only ${i.toLocaleString()} of ${rows.length.toLocaleString()} connections loaded: ${errorMessage(err)} Load the file again to finish.`);
          }
        }
        // LinkedIn's export stopped including current companies and titles (Dec 2026, seen by a member on 22 Nov),
        // so "who you know at this company" can't be worked out from the file alone. Say so instead of a silent 0.
        if (!rows.some((r) => r.company))
          return `Loaded ${rows.length.toLocaleString()} connections, but LinkedIn's download no longer includes where they work, so JobPipe can't yet show who you know at each company. Your names are saved; we're working on another way to match them.`;
        return `Loaded ${rows.length.toLocaleString()} connections.`;
      }}
    />
  );
}

export function ImportChats() {
  const clear = useMutation(api.contacts.clearChats);
  const importChats = useMutation(api.contacts.importChats);
  const setMyMessages = useMutation(api.users.setMyMessages);
  return (
    <LinkedInUpload
      kind="chats"
      button="Load chats"
      load={async (file, setBusy) => {
        const text = await csvFrom(file, "messages.csv");
        const rows = parseMessagesCsv(text);
        if (!rows.length) throw new ConvexError("No chats found in that file. Make sure Messages was ticked on LinkedIn's page, then request it again.");
        setBusy("Replacing your old chats…");
        while (await clear()) {
          // keep deleting until the old chats are gone
        }
        for (let i = 0; i < rows.length; i += 200) {
          setBusy(`Loading ${Math.min(i + 200, rows.length).toLocaleString()} of ${rows.length.toLocaleString()} people…`);
          try {
            await importChats({ rows: rows.slice(i, i + 200) });
          } catch (err) {
            throw new Error(`Only ${i.toLocaleString()} of ${rows.length.toLocaleString()} people loaded: ${errorMessage(err)} Load the file again to finish.`);
          }
        }
        // A few longer messages you wrote yourself, so letters and notes sound like you.
        await setMyMessages({ messages: myOwnMessages(text) });
        return `Loaded your chats with ${rows.length.toLocaleString()} people. Your messages will now sound like the ones you send.`;
      }}
    />
  );
}

export function UploadResume({ replace, onAdded }: { replace?: { _id: Id<"resumes">; label: string }; onAdded?: (id: Id<"resumes">) => void }) {
  const generateUploadUrl = useMutation(api.users.generateUploadUrl);
  const setPhoto = useMutation(api.users.setPhoto);
  const readCv = useAction(api.agent.readCv);
  const [busy, setBusy] = useState("");
  const [state, setState] = useState<ActionState>(null);
  return (
    <form
      className="card p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const cv = form.get("cv") as File | null;
        const photo = form.get("photo") as File | null;
        // A missing file is a hint, not a fault: shown without filing it under Admin → Errors.
        if (!cv?.size && !photo?.size) return setState({ error: "Choose your CV file first." });
        setState(
          await attempt(async () => {
            if (photo?.size) {
              setBusy("Uploading your photo…");
              await setPhoto({ storageId: (await uploadFile(await generateUploadUrl(), photo)) as Id<"_storage"> });
            }
            if (!cv?.size) return "Photo updated.";
            setBusy("Reading your CV… about a minute");
            const label = String(form.get("label") ?? "").trim() || undefined;
            const { roles, resumeId } = await readCv({ storageId: (await uploadFile(await generateUploadUrl(), cv)) as Id<"_storage">, fileName: cv.name, replaceId: replace?._id, label });
            onAdded?.(resumeId);
            return `Read your CV: ${roles} roles. Check it below and fix anything by hand.`;
          }),
        );
        setBusy("");
      }}
    >
      <h2 className="display mb-1 text-2xl">{replace ? `Replace "${replace.label}"` : "Add another CV"}</h2>
      <p className="mb-5 text-sm text-ink-2">
        PDF or Word. JobPipe reads it in, keeping every role, bullet and number.
        {replace ? " This replaces the CV below." : " Keep one per angle, like an SDR Leader CV and a GTM CV, and pick which role uses which."}
      </p>
      {!replace && (
        <label className="mb-4 block">
          <span className="label">Name it</span>
          <input name="label" className="field mt-1" placeholder="e.g. GTM Strategy CV" />
        </label>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">CV</span>
          <input type="file" name="cv" accept=".pdf,.docx,.txt,.md" className={`mt-2 block w-full ${fileClass}`} />
        </label>
        <label className="block">
          <span className="label">Photo (optional)</span>
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className={`mt-2 block w-full ${fileClass}`} />
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={!!busy}>
          {busy && <Spinner />}
          {busy || "Upload"}
        </button>
        <Feedback state={busy ? null : state} />
      </div>
    </form>
  );
}

export function ResumeEditor({ resumeId, resume }: { resumeId: Id<"resumes">; resume: Resume }) {
  const save = useMutation(api.users.saveResume);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<ActionState>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const json = String(new FormData(e.currentTarget).get("json"));
        setBusy(true);
        setState(
          await attempt(async () => {
            let parsed: Resume;
            try {
              parsed = JSON.parse(json) as Resume;
            } catch (err) {
              throw new Error(`That isn't valid JSON: ${errorMessage(err)}`);
            }
            await save({ resumeId, resume: parsed });
            return "CV saved.";
          }),
        );
        setBusy(false);
      }}
    >
      <textarea name="json" defaultValue={JSON.stringify(resume, null, 2)} spellCheck={false} className="field h-[70vh] font-mono text-xs leading-relaxed" />
      <div className="mt-3 flex items-center gap-3">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save CV"}
        </button>
        <Feedback state={busy ? null : state} />
      </div>
    </form>
  );
}

type TrackInput = Pick<Doc<"tracks">, "key" | "name" | "color" | "status" | "titles" | "pitch" | "company" | "resumeId" | "pay">;

/** One role you want: its job titles to search, the CV it's pitched from, and whether it's searching. */
export function TrackForm({ track, resumes, isNew = false }: { track: TrackInput; resumes: { _id: Id<"resumes">; label: string }[]; isNew?: boolean }) {
  const save = useMutation(api.users.saveTrack);
  const [open, setOpen] = useState(!isNew);
  const [titles, setTitles] = useState(track.titles);
  const [draft, setDraft] = useState("");
  const similar = useAction(api.agent.similarTitles);
  const [ideas, setIdeas] = useState<{ title: string; why: string }[] | null>(null);
  const [thinking, setThinking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<ActionState>(null);
  // Save turns lime once something changed, like every other Profile page (28 Nov review).
  const [edited, setEdited] = useState(false);
  const dirty = isNew || edited || !!draft.trim() || titles.join("|") !== track.titles.join("|");
  const addTitle = () => {
    const t = draft.trim();
    if (t && !titles.some((x) => x.toLowerCase() === t.toLowerCase())) setTitles([...titles, t]);
    setDraft("");
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="card flex min-h-40 items-center justify-center border-dashed p-6 text-ink-2 hover:text-ink">
        + Add a role
      </button>
    );
  }
  return (
    <form
      className="card relative space-y-4 overflow-hidden p-6"
      onChange={() => setEdited(true)}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const all = draft.trim() ? [...titles, draft.trim()] : titles;
        setBusy(true);
        setState(
          await attempt(async () => {
            await save({
              key: track.key,
              name: String(f.get("name")).trim() || all[0] || "",
              color: track.color,
              status: f.get("active") ? "active" : "paused",
              titles: all,
              pitch: String(f.get("pitch") ?? "").trim(),
              company: String(f.get("company") ?? "").trim() || undefined,
              resumeId: (String(f.get("resumeId") ?? "") || undefined) as Id<"resumes"> | undefined,
            });
            setTitles(all);
            setDraft("");
            setEdited(false);
            return "Saved.";
          }),
        );
        setBusy(false);
      }}
    >
      <span className="absolute inset-x-0 top-0 h-1" style={{ background: track.color }} />
      {isNew && (
        <div>
          <span className="label">Start from a sales role</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRESET_TRACKS.map((p) => (
              <button
                key={p.key}
                type="button"
                className="rounded-full border border-dashed border-line px-3 py-1 text-sm text-ink-2 hover:border-accent hover:text-ink"
                onClick={(e) => {
                  const form = e.currentTarget.form!;
                  (form.elements.namedItem("name") as HTMLInputElement).value = p.name;
                  (form.elements.namedItem("pitch") as HTMLInputElement).value = p.pitch;
                  setTitles(p.titles);
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex items-center gap-3">
        <input name="name" defaultValue={track.name} className="field display !text-xl" placeholder="Role, like Head of Sales Development" />
        <label className="flex items-center gap-2 whitespace-nowrap text-sm">
          <input type="checkbox" name="active" defaultChecked={track.status === "active"} className="h-4 w-4" />
          Searching
        </label>
      </div>
      <div>
        <span className="label">Job titles to search</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {titles.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-full border border-line bg-soft px-3 py-1 text-sm">
              {t}
              <button type="button" aria-label={`Remove ${t}`} className="text-ink-3 hover:text-ink" onClick={() => setTitles(titles.filter((x) => x !== t))}>
                ×
              </button>
            </span>
          ))}
        </div>
        <input
          className="field mt-2"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              addTitle();
            }
          }}
          onBlur={addTitle}
          placeholder="Type a title and press Enter, like BDR Manager"
        />
        {!isNew && (
          <div className="mt-2">
            <button
              type="button"
              className="text-sm text-ink-3 underline hover:text-ink"
              disabled={thinking}
              onClick={async () => {
                setThinking(true);
                setState(await attempt(async () => void setIdeas(await similar({ trackKey: track.key }))));
                setThinking(false);
              }}
            >
              {thinking ? "Finding similar titles…" : "Suggest similar titles"}
            </button>
            {ideas && (
              <div className="mt-2 flex flex-wrap gap-2">
                {ideas
                  .filter((i) => !titles.includes(i.title))
                  .map((i) => (
                    <button
                      key={i.title}
                      type="button"
                      title={i.why}
                      className="rounded-full border border-dashed border-line px-3 py-1 text-sm text-ink-2 hover:border-accent hover:text-ink"
                      onClick={() => setTitles([...titles, i.title])}
                    >
                      + {i.title}
                    </button>
                  ))}
                <span className="w-full text-xs text-ink-3">Tap to add, then Save.</span>
                <ul className="w-full space-y-1 text-xs text-ink-3">
                  {ideas
                    .filter((i) => !titles.includes(i.title))
                    .map((i) => (
                      <li key={i.title}>
                        <span className="text-ink-2">{i.title}:</span> {i.why}
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
      {resumes.length > 0 && (
        <label className="block">
          <span className="label">Pitch from this CV</span>
          <select name="resumeId" defaultValue={track.resumeId ?? ""} className="field mt-1">
            <option value="">Your default CV</option>
            {resumes.map((r) => (
              <option key={r._id} value={r._id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <details>
        <summary className="cursor-pointer text-sm text-ink-2">More options</summary>
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="label">How you want to come across</span>
            <input name="pitch" defaultValue={track.pitch} className="field mt-1" placeholder="e.g. Builds SDR teams that hit pipeline targets" />
          </label>
          <label className="block">
            <span className="label">Only this company (for an internal move)</span>
            <input name="company" defaultValue={track.company ?? ""} className="field mt-1" placeholder="Leave empty to search everywhere" />
          </label>
        </div>
      </details>
      <div className="flex items-center gap-3">
        <button className={`btn btn-sm ${dirty ? "btn-primary" : "btn-secondary"}`} disabled={busy}>
          {busy ? "Saving…" : isNew ? "Add role" : "Save"}
        </button>
        {isNew && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
            Cancel
          </button>
        )}
        <Feedback state={busy ? null : state} />
      </div>
    </form>
  );
}

const WIDE = (v: string) => LOCATION_CHOICES.find((c) => c.value.toLowerCase() === v.trim().toLowerCase());

/** The cities in a saved place, like "Lucknow, Bengaluru". Empty when it's a wide choice such as "India". */
export function citiesOf(value: string) {
  if (WIDE(value) || /^remote$/i.test(value.trim())) return [];
  const parts = value.split(",").map((p) => p.trim()).filter(Boolean);
  // Old settings like "India, Pune" meant the whole country.
  return parts.some((p) => p.toLowerCase() === "india") ? [] : parts;
}

/** Plain words for what a place and work types will search, shown under the picker. */
function placeHint(cities: string[], wide: string, modes: WorkMode[]) {
  const kinds = modes.length === ALL_MODES.length ? "" : WORK_MODES.filter((m) => modes.includes(m.value)).map((m) => m.label.toLowerCase()).join(" or ");
  const only = (what: string) => (kinds ? `${kinds[0].toUpperCase()}${kinds.slice(1)} jobs ${what}` : `Jobs ${what}`);
  const remote = modes.includes("remote");
  if (cities.length) {
    const inCities = modes.some((m) => m !== "remote") ? `in ${cities.join(", ")}` : "";
    if (!inCities) return "Remote jobs open to people in India.";
    return `${only(inCities)}${remote ? ", plus remote jobs open to India." : "."}`;
  }
  if (wide === "Anywhere") return only("in any country.");
  if (wide === "United States") return `${only("in the US")}${remote ? ", plus remote jobs open to the US." : "."}`;
  if (wide === "United Arab Emirates") return `${only("in the UAE")}${remote ? ", plus remote jobs open to the Gulf." : "."}`;
  return `${only("anywhere in India")}${remote ? ", plus remote jobs open to India." : "."}`;
}

/**
 * Where to search and how the job is worked, the way job sites ask it: any number of cities (or one wider area),
 * then any of In office, Hybrid and Remote. The place is saved as one line, "Lucknow, Bengaluru" or "India",
 * which the search reads (convex/lib/sources.ts readPlace); work types are saved beside it.
 */
/** `noDefault`: nothing shows as picked until they choose (the Apply setup assumes no country, 26 Nov 2026). */
export function LocationPicker({ value, modes, onChange, noDefault }: { value: string; modes: WorkMode[]; onChange: (place: string, modes: WorkMode[]) => void; noDefault?: boolean }) {
  // "Remote" used to be a place of its own: it shows as anywhere in the world, remote only.
  const place = /^remote$/i.test(value.trim()) ? "Anywhere" : value;
  const cities = citiesOf(place);
  const wide = cities.length ? "" : (WIDE(place)?.value ?? (noDefault ? "" : "India"));
  const [typed, setTyped] = useState("");
  const [other, setOther] = useState(false);
  const has = (c: string) => cities.some((x) => x.toLowerCase() === c.toLowerCase());
  const setCities = (next: string[]) => onChange(next.length ? next.join(", ") : noDefault ? "" : "India", modes);
  const toggle = (c: string) => setCities(has(c) ? cities.filter((x) => x.toLowerCase() !== c.toLowerCase()) : [...cities, c]);
  const add = () => {
    const c = typed.trim().replace(/,+$/, "");
    if (c && !has(c)) setCities([...cities, c]);
    setTyped("");
    setOther(false);
  };
  // At least one work type stays on: none would find nothing.
  const toggleMode = (m: WorkMode) => {
    const next = modes.includes(m) ? modes.filter((x) => x !== m) : ALL_MODES.filter((x) => x === m || modes.includes(x));
    if (next.length) onChange(place, next);
  };
  const extra = cities.filter((c) => !CITY_CHOICES.some((x) => x.toLowerCase() === c.toLowerCase()));
  const chip = (on: boolean) => `rounded-full border px-4 py-1.5 text-sm ${on ? "border-ink bg-ink font-medium text-paper" : "border-line bg-card text-ink-2 hover:text-ink"}`;
  return (
    <div>
      <div className="label mb-2">Cities · pick all that apply</div>
      <div className="flex flex-wrap gap-2">
        {[...CITY_CHOICES, ...extra].map((c) => (
          <button key={c} type="button" onClick={() => toggle(c)} aria-pressed={has(c)} className={chip(has(c))}>
            {c}
            {has(c) && extra.includes(c) ? " ×" : ""}
          </button>
        ))}
        <button type="button" onClick={() => setOther(!other)} aria-pressed={other} className={chip(other)}>
          Other city
        </button>
      </div>
      {other && (
        <div className="mt-3 flex max-w-sm gap-2">
          <input
            autoFocus
            className="field"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                add();
              }
            }}
            placeholder="Type the city, like Lucknow"
          />
          <button type="button" className="btn btn-primary btn-sm" disabled={!typed.trim()} onClick={add}>
            Add
          </button>
        </div>
      )}
      <div className="label mt-4 mb-2">Or a wider area</div>
      <div className="flex flex-wrap gap-2">
        {LOCATION_CHOICES.map((c) => (
          <button key={c.value} type="button" onClick={() => onChange(c.value, modes)} aria-pressed={wide === c.value} className={chip(wide === c.value)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="label mt-5 mb-2">Work type · pick all that apply</div>
      <div className="flex flex-wrap gap-2">
        {WORK_MODES.map((m) => (
          <button key={m.value} type="button" onClick={() => toggleMode(m.value)} aria-pressed={modes.includes(m.value)} className={chip(modes.includes(m.value))}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-3">{!cities.length && !wide ? "Pick a city, a country or anywhere in the world." : placeHint(cities, wide, modes)}</p>
    </div>
  );
}

export function LocationForm({ location, workModes, markets }: { location: string; workModes: WorkMode[]; markets: string }) {
  const save = useMutation(api.users.setLocation);
  const saveMarkets = useMutation(api.users.setMarkets);
  const [value, setValue] = useState(location);
  const [modes, setModes] = useState(workModes);
  const [pref, setPref] = useState(markets);
  const [state, setState] = useState<ActionState>(null);
  return (
    <form
      className="card p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setState(await attempt(async () => (await Promise.all([save({ location: value, workModes: modes }), saveMarkets({ markets: pref })]), "Saved.")));
      }}
    >
      <span className="label mb-3 block">Where to search for jobs</span>
      <LocationPicker value={value} modes={modes} onChange={(p, m) => (setValue(p), setModes(m))} />
      <label className="mt-4 block">
        <span className="label">Markets and time zones you prefer</span>
        <input className="field mt-1" value={pref} onChange={(e) => setPref(e.target.value)} placeholder="e.g. APAC and EMEA first, North America second" />
        <span className="mt-1 block text-xs text-ink-3">Fit scores rank jobs covering your preferred markets higher.</span>
      </label>
      <div className="mt-4 flex items-center gap-3">
        <button className="btn btn-primary btn-sm">Save</button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

const FIRST_ASKED = ["Phone", "Notice period", "Expected CTC", "Current CTC (fixed + variable)", "Current location"];

const STARTER_QUESTIONS = [
  // Contact
  "Full name",
  "Email",
  "Phone",
  "Current location",
  "LinkedIn profile",
  // Current job
  "Current company",
  "Current job title",
  "Total years of experience",
  "Years managing teams",
  "Largest team managed",
  "Notice period",
  "Can you buy out or shorten your notice?",
  "Earliest start date",
  // Pay
  "Current CTC (fixed + variable)",
  "Expected CTC",
  "Current quota and attainment",
  "Largest deal closed",
  // Experience
  "Industries you've sold into",
  "Markets covered",
  "Sales tools and CRMs you use",
  "Biggest professional achievement",
  // Eligibility and preferences
  "Work authorization",
  "Need visa sponsorship?",
  "Willing to relocate?",
  "Preferred work mode",
  "Comfortable working US or EMEA hours?",
  "Willing to travel?",
  // Motivation
  "Why are you looking to move?",
  "What are you looking for in your next role?",
  "Reason for any career gap",
  "How did you hear about us?",
  // Education
  "Highest degree",
  "University",
  "Graduation year",
];

/** Answers that only depend on where you'll work, filled in from your Roles page. */
function presetAnswers(location: string): Record<string, string> {
  const city = location.trim();
  if (!city || /^(remote|anywhere|india)$/i.test(city)) return {};
  return { "Willing to relocate?": `No. ${city} or remote only.`, "Preferred work mode": `Remote, or hybrid in ${city}` };
}

/** Your standard answers for application forms, written once and copied in one click. */
export function AnswersForm({
  answers,
  location,
  onChange,
  firstFew,
}: {
  answers: { question: string; answer: string }[];
  location: string;
  /** Hears every edit, so onboarding can save answers typed but not yet saved. */
  onChange?: (rows: { question: string; answer: string }[]) => void;
  /** Show only this many rows at first (more if more are filled in); the rest open on a click. Onboarding uses it. */
  firstFew?: number;
}) {
  const save = useMutation(api.users.saveAnswers);
  const draft = useAction(api.agent.draftAnswers);
  const [drafting, setDrafting] = useState(false);
  const [rows, setRowsState] = useState(() => {
    const have = new Set(answers.map((a) => a.question));
    // With only a few showing, the ones nearly every form asks come first.
    const order = firstFew ? [...FIRST_ASKED, ...STARTER_QUESTIONS.filter((q) => !FIRST_ASKED.includes(q))] : STARTER_QUESTIONS;
    return [...answers, ...order.filter((q) => !have.has(q)).map((q) => ({ question: q, answer: presetAnswers(location)[q] ?? "" }))];
  });
  const setRows = (next: { question: string; answer: string }[]) => {
    setRowsState(next);
    onChange?.(next);
  };
  // The starting rows (pre-filled answers included) count as typed, even if never touched.
  useEffect(() => {
    onChange?.(rows);
    // Once, on mount: later changes go through setRows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<ActionState>(null);
  const set = (i: number, k: "question" | "answer", val: string) => (setRows(rows.map((r, j) => (j === i ? { ...r, [k]: val } : r))), setDirty(true));
  // Save turns lime only when there's something unsaved: one primary per screen otherwise.
  const [dirty, setDirty] = useState(false);
  const [all, setAll] = useState(!firstFew);
  const showing = all ? rows.length : Math.max(firstFew ?? 0, rows.filter((r) => r.answer.trim()).length);
  return (
    <div className={firstFew ? "" : "card p-6"}>
      {!firstFew && (
        <>
          <h2 className="h2 mb-1">Application answers</h2>
          <p className="mb-4 text-sm text-ink-2">The questions every form asks. Write them once; each job&apos;s Apply step and the chat use them.</p>
        </>
      )}
      <div className="space-y-4">
        {rows.slice(0, showing).map((r, i) => (
          <div key={i}>
            {/* The question reads as a label you can still edit; ✕ sits at the end of its line. */}
            <div className="flex items-center gap-2">
              <input
                className="min-w-0 flex-1 rounded-md bg-transparent py-1 text-[13px] font-semibold [@media(pointer:coarse)]:min-h-11 text-ink-2 outline-none placeholder:text-ink-3 focus-visible:bg-soft"
                value={r.question}
                onChange={(e) => set(i, "question", e.target.value)}
                placeholder="Question"
                aria-label="Question"
              />
              <button type="button" aria-label={`Remove ${r.question || "this question"}`} className="btn-icon" onClick={() => (setRows(rows.filter((_, j) => j !== i)), setDirty(true))}>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <textarea
              className="field mt-1 resize-none [field-sizing:content]"
              rows={r.answer.length > 80 ? 3 : 1}
              value={r.answer}
              onChange={(e) => set(i, "answer", e.target.value)}
              placeholder="Your answer"
              aria-label={r.question ? `Answer: ${r.question}` : "Answer"}
            />
          </div>
        ))}
      </div>
      {rows.length > showing && (
        <button type="button" className="btn-text mt-2 -ml-1" onClick={() => setAll(true)}>
          Show {rows.length - showing} more questions
        </button>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={`btn btn-sm ${dirty ? "btn-primary" : "btn-secondary"}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setState(await attempt(async () => (await save({ answers: rows.filter((r) => r.question.trim() && r.answer.trim()) }), setDirty(false), "Saved.")));
            setBusy(false);
          }}
        >
          {busy ? "Saving…" : "Save answers"}
        </button>
        <span className="basis-full sm:hidden" aria-hidden />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => (setAll(true), setRows([...rows, { question: "", answer: "" }]))}>
          Add a question
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={drafting}
          onClick={async () => {
            setDrafting(true);
            setState(
              await attempt(async () => {
                const empty = rows.filter((r) => r.question.trim() && !r.answer.trim()).map((r) => r.question);
                const drafts = await draft({ questions: empty });
                const byQ = new Map(drafts.map((d) => [d.question, d.answer]));
                setRows(rows.map((r) => (!r.answer.trim() && byQ.get(r.question) ? { ...r, answer: byQ.get(r.question)! } : r)));
                setDirty(true);
                return `Filled ${drafts.length} from your CV. Check them, then save.`;
              }),
            );
            setDrafting(false);
          }}
        >
          {drafting ? "Reading your CV…" : "Fill from my CV"}
        </button>
        <Feedback state={busy ? null : state} />
      </div>
    </div>
  );
}

/** What you told the AI that your CV doesn't say, from the questions before tailoring. Every tailored CV and letter uses it. */
export function FactsForm({ facts }: { facts: { question: string; answer: string; at: number }[] }) {
  const save = useMutation(api.users.setFacts);
  const [rows, setRows] = useState<{ question: string; answer: string; at?: number }[]>(() => facts);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<ActionState>(null);
  const set = (i: number, k: "question" | "answer", val: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <div className="card p-6">
      <h2 className="display mb-1 text-2xl">What the AI knows beyond your CV</h2>
      <p className="mb-4 text-sm text-ink-2">
        Your answers to the questions asked before writing a CV, like how many managers you&apos;ve led. Every tailored CV and cover letter can use them as facts, numbers included, so keep them true.
      </p>
      {rows.length === 0 && <p className="mb-3 text-sm text-ink-3">Nothing yet. Write a CV for a job to be asked a few questions about what it needs, or add one here.</p>}
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[14rem_1fr_auto]">
            <input className="field text-sm" value={r.question} onChange={(e) => set(i, "question", e.target.value)} placeholder="Question or topic" />
            <textarea className="field min-h-[42px] text-sm" rows={r.answer.length > 80 ? 3 : 1} value={r.answer} onChange={(e) => set(i, "answer", e.target.value)} placeholder="Your answer" />
            <button type="button" aria-label="Remove" className="text-ink-3 hover:text-ink" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-ghost btn-sm" disabled={rows.length >= 40} onClick={() => setRows([...rows, { question: "", answer: "" }])}>
          + Add a fact
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setState(await attempt(async () => (await save({ facts: rows.filter((r) => r.answer.trim()) }), "Saved.")));
            setBusy(false);
          }}
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <Feedback state={busy ? null : state} />
      </div>
    </div>
  );
}

/**
 * The draggable autofill bookmark. It carries nothing: on a form it opens a small JobPipe window that
 * sends that job's answers, CV and cover letter, so it never needs re-dragging after answers change.
 */
export function AutofillLink({ answers }: { answers: { question: string; answer: string }[] }) {
  const ref = useRef<HTMLAnchorElement>(null);
  // React refuses javascript: links in JSX, so the address is set on the element directly.
  useEffect(() => {
    ref.current?.setAttribute("href", liveBookmarklet(window.location.origin));
  }, []);
  return (
    <div id="autofill" className="card scroll-mt-24 p-6">
      <h2 className="display mb-1 text-2xl">Autofill application forms</h2>
      <p className="mb-2 text-sm text-warn md:hidden">Set this up on your computer: phone browsers can&apos;t drag bookmarks.</p>
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-ink-2">
        <li>Show your browser&apos;s bookmarks bar (Cmd+Shift+B in Chrome).</li>
        <li>Drag the button below onto it. If you have an older JobPipe bookmark, delete it.</li>
        <li>On a job in JobPipe, click Apply. On the form that opens, click the bookmark: it fills your answers and attaches your tailored CV. Check everything, then press Submit yourself.</li>
      </ol>
      <a ref={ref} className="btn btn-primary inline-flex cursor-grab" onClick={(e) => e.preventDefault()} draggable>
        JobPipe autofill
      </a>
      <p className="mt-3 text-xs text-ink-3">
        It fills your name, email, phone and links from your CV{answers.length ? `, your ${answers.length} saved answers` : ""} and each job&apos;s own form answers, read fresh every time. JobPipe never presses Submit for you.
      </p>
    </div>
  );
}

/** A few things you wrote yourself, so cover letters and messages sound like you. */
export function WritingSampleForm({ sample, rules, posts, myMessagesCount }: { sample: string; rules: string; posts: string; myMessagesCount: number }) {
  const save = useMutation(api.users.setWritingSample);
  const [value, setValue] = useState(sample);
  const [myRules, setMyRules] = useState(rules);
  const [myPosts, setMyPosts] = useState(posts);
  const [state, setState] = useState<ActionState>(null);
  return (
    <form
      className="card p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setState(await attempt(async () => (await save({ sample: value, rules: myRules, posts: myPosts }), "Saved. New CVs, letters and messages will use it.")));
      }}
    >
      <span className="label block">How you write</span>
      <p className="mt-1 text-sm text-ink-2">
        Paste two or three things you wrote yourself: an email to a client, a LinkedIn post, a message to a colleague. Cover letters, referral notes and
        emails will copy your style. Only your style is used; facts still come from your CV.
      </p>
      <textarea className="field mt-3 h-40 text-sm" value={value} maxLength={4000} onChange={(e) => setValue(e.target.value)} placeholder="Hi Priya, thanks for the time today..." />
      <label className="mt-4 block">
        <span className="label">Your LinkedIn posts</span>
        <span className="mt-1 block text-sm text-ink-2">
          Paste three or four posts you wrote. Notes and emails pick up your personality from them: your energy, your humour, the way you make a point.
          {myMessagesCount > 0
            ? ` They also use ${myMessagesCount} messages you sent on LinkedIn, from your chats file.`
            : " Loading your LinkedIn chats (Profile → LinkedIn & Gmail) adds the messages you send too."}
        </span>
        <textarea
          className="field mt-2 h-40 text-sm"
          value={myPosts}
          maxLength={6000}
          onChange={(e) => setMyPosts(e.target.value)}
          placeholder="Hiring an SDR is easy. Keeping one past month three is the real job..."
        />
      </label>
      <label className="mt-4 block">
        <span className="label">Your rules</span>
        <span className="mt-1 block text-sm text-ink-2">Anything every tailored CV, letter and message should or shouldn&apos;t do, one per line.</span>
        <textarea
          className="field mt-2 h-24 text-sm"
          value={myRules}
          maxLength={1500}
          onChange={(e) => setMyRules(e.target.value)}
          placeholder={"Never call me an Account Executive\nNever mention my notice period\nOne ask only, a 15-minute call"}
        />
      </label>
      <div className="mt-3 flex items-center gap-3">
        <button className="btn btn-primary btn-sm">Save</button>
        <span className="text-xs text-ink-3">{value.length} / 4000</span>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** The Gmail script, with this person's private code and the app's address baked in. */
function gmailScript(token: string, endpoint: string) {
  return `// JobPipe: reads recruiting emails from the last 2 days and moves your jobs along.
// Only emails mentioning applications, interviews, offers or rejections are sent.
// Once a day after 9:00 (India time) it also emails you a short summary from JobPipe.
// It also reads your calendar from yesterday to three weeks ahead. JobPipe keeps only meetings
// with a company you're applying to, and drops the rest. Set CALENDAR to false to leave it out.
const TOKEN = "${token}";
const ENDPOINT = "${endpoint}";
const DAILY_SUMMARY = true;
const CALENDAR = true;

// First in the file, so Google's Run button runs it. Run it once: it checks every hour from then on.
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("sync").timeBased().everyHours(1).create();
  sync();
}

function calendarEvents() {
  const now = Date.now();
  return CalendarApp.getDefaultCalendar().getEvents(new Date(now - 86400000), new Date(now + 21 * 86400000)).slice(0, 200).map(function (e) {
    const notes = e.getDescription() || "";
    const link = (notes.match(/https:\\/\\/(meet\\.google\\.com|[\\w.-]*zoom\\.us|teams\\.microsoft\\.com)\\/[^\\s"<]+/) || [""])[0];
    return {
      // A repeating meeting shares one id, so its start time tells the meetings apart.
      id: e.getId() + "@" + e.getStartTime().getTime(),
      title: e.getTitle(),
      start: e.getStartTime().toISOString(),
      end: e.getEndTime().toISOString(),
      description: notes.slice(0, 1000),
      guests: e.getGuestList().map(function (g) { return g.getEmail(); }),
      link: link || e.getLocation() || "",
    };
  });
}

function sync() {
  const query = 'newer_than:2d -in:sent -category:promotions -category:social ' +
    '(application OR applying OR interview OR offer OR unfortunately OR candidacy OR recruiter OR "next steps")';
  // LinkedIn emails you when someone messages you; recruiters often write there first.
  const linkedIn = 'newer_than:2d from:(messages-noreply@linkedin.com OR inmail-hit-reply@linkedin.com OR hit-reply@linkedin.com)';
  const messages = [];
  GmailApp.search(query, 0, 50).concat(GmailApp.search(linkedIn, 0, 30)).forEach(function (thread) {
    thread.getMessages().forEach(function (m) {
      messages.push({ id: m.getId(), from: m.getFrom(), subject: m.getSubject(), snippet: m.getPlainBody().slice(0, 1500), date: m.getDate().toISOString() });
    });
  });
  const body = { token: TOKEN, messages: messages, digest: DAILY_SUMMARY };
  if (CALENDAR) body.events = calendarEvents();
  const res = UrlFetchApp.fetch(ENDPOINT, { method: "post", contentType: "application/json", payload: JSON.stringify(body), muteHttpExceptions: true });
  let reply = {};
  try { reply = JSON.parse(res.getContentText()); } catch (e) {}
  if (reply.digest) GmailApp.sendEmail(Session.getEffectiveUser().getEmail(), reply.digest.subject, reply.digest.text);
}

`;
}

/** One button to Google's permission page; after that JobPipe reads recruiting emails and meetings every hour. */
function ConnectGmail({ connected, email, inboxAt, onScript }: { connected: boolean; email: string; inboxAt: number | null; onScript: () => void }) {
  const start = useMutation(api.google.start);
  const disconnect = useAction(api.google.disconnect);
  const [busy, setBusy] = useState(false);
  // Google sends people back with ?gmail=connected, or why it didn't work: cancelled, missing (the Gmail box
  // wasn't ticked) or error.
  const [failed] = useState(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("gmail") : null));
  if (connected) {
    return (
      <div className="space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-good">
            Gmail connected{email ? ` (${email})` : ""}
            {inboxAt ? `, last checked ${timeAgo(inboxAt)}` : ", first check within the hour"}
          </span>
          <button
            className="btn btn-ghost btn-sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await disconnect({}).catch(() => {});
              setBusy(false);
            }}
          >
            Disconnect
          </button>
        </div>
        <p className="text-ink-3">Replies and interview invites show up in Messages and move the job on your tracker by themselves.</p>
      </div>
    );
  }
  const why =
    failed === "missing"
      ? "Gmail wasn't ticked on Google's permission page, so there's nothing to read. Try again and tick the Gmail box before Continue."
      : failed === "cancelled"
        ? "Google's page was closed or \"Back to safety\" was pressed, so nothing connected. Try again and follow the steps below."
        : failed === "error"
          ? "That didn't connect. Most often the Gmail box on Google's last page wasn't ticked. Try again and tick it before Continue."
          : null;
  return (
    <div className="card space-y-3 p-5 text-sm">
      <div>
        <div className="font-medium">Get recruiter replies here automatically</div>
        <p className="text-ink-2">Replies and interview invites move your jobs along by themselves, checked every hour.</p>
      </div>
      {why && (
        <p className="rounded-lg bg-soft px-3 py-2 text-bad" role="status">
          {why}
        </p>
      )}
      {/* Google's "hasn't verified this app ... (unsafe)" page stopped nearly everyone (18 Nov: ~21 tried, 2 connected),
          so the steps come before the click, not after. */}
      <div className="rounded border border-line bg-soft p-4 text-ink-2">
        <p className="font-medium text-ink">Google will show a warning on the way. Here&apos;s each screen:</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Choose your Gmail account.</li>
          <li>
            Google says <b>&quot;Google hasn&apos;t verified this app&quot;</b>. That&apos;s expected: JobPipe is new, and Google&apos;s review of apps
            that read email takes months.
          </li>
          <li>
            Click <b>Advanced</b>, then <b>Go to JobPipe (unsafe)</b> (it may say jobpipe.in). Don&apos;t press &quot;Back to safety&quot;.
          </li>
          <li>
            On the last page, tick the <b>Gmail</b> box (and Calendar if you like) and press <b>Continue</b>. Without the Gmail tick nothing connects.
          </li>
          <li>You come straight back here. The first check runs within the hour.</li>
        </ol>
        <p className="mt-2">It&apos;s read only: JobPipe can&apos;t send, delete or change anything, and you can disconnect anytime.</p>
      </div>
      <button
        className="btn btn-primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          window.location.href = await start({});
        }}
      >
        {busy ? "Opening Google…" : why ? "Try again" : "Connect Gmail"}
      </button>
      <details className="text-ink-2">
        <summary className="cursor-pointer underline">What does it read? Is it safe?</summary>
        <div className="mt-2 space-y-1">
          <p>
            JobPipe only reads. It looks at recruiting emails and LinkedIn message alerts from the last two days, and your calendar for the next three weeks,
            keeping only meetings with companies you&apos;re applying to. It can&apos;t send, delete or change anything.
          </p>
          <p>
            Disconnect here anytime, or at{" "}
            <a className="underline" href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">
              myaccount.google.com/permissions
            </a>
            .
          </p>
        </div>
      </details>
      <button type="button" className="text-ink-3 underline" onClick={onScript}>
        Use a Google Script instead
      </button>
    </div>
  );
}

/** Sets up the Gmail script that moves jobs along when recruiters write back. */
export function GmailSync() {
  const getToken = useMutation(api.inbox.token);
  const me = useQuery(api.users.me);
  const [script, setScript] = useState("");
  const [copied, setCopied] = useState(false);
  const endpoint = (process.env.NEXT_PUBLIC_CONVEX_URL ?? "").replace(".convex.cloud", ".convex.site") + "/inbox";
  // The script checks in every hour, so more than three hours of quiet means it stopped.
  const [now] = useState(() => Date.now());
  const inboxAt = me?.inboxAt ?? null;
  const live = inboxAt !== null && now - inboxAt < 3 * 3_600_000;
  const google = useQuery(api.google.status);
  // With Connect Gmail set up, that's the way in; the script stays for whoever already uses it.
  if (google?.available && !script) {
    return <ConnectGmail connected={google.connected} email={google.email} inboxAt={inboxAt} onScript={async () => setScript(gmailScript((await getToken()) ?? "", endpoint))} />;
  }
  if (!script) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className={`text-sm ${live ? "text-good" : "text-ink-2"}`}>
          {live ? `Gmail connected, last checked ${timeAgo(inboxAt)}` : inboxAt ? `Gmail stopped checking ${timeAgo(inboxAt)}. Run setup in the script again.` : "Gmail isn't connected yet."}
        </span>
        <button className="btn btn-ghost btn-sm" onClick={async () => setScript(gmailScript((await getToken()) ?? "", endpoint))}>
          {inboxAt ? "Show the Gmail script" : "Track replies and get a morning email"}
        </button>
      </div>
    );
  }
  return (
    <div className="card space-y-4 p-5 text-sm">
      <div>
        <div className="font-medium">Get recruiter replies here automatically</div>
        <p className="text-ink-2">Two minutes, once. It runs inside your own Gmail.</p>
      </div>
      <ol className="space-y-3">
        <li className="flex flex-wrap items-center gap-3">
          <span className="text-ink-3">1.</span>
          <button
            className="btn btn-primary btn-sm"
            onClick={async () => {
              await navigator.clipboard.writeText(script);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy the code"}
          </button>
        </li>
        <li className="flex flex-wrap items-center gap-3">
          <span className="text-ink-3">2.</span>
          <a className="btn btn-ghost btn-sm" href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer">
            Open Google Script
          </a>
          <span className="text-ink-2">Select everything there, paste, and press Save.</span>
        </li>
        <li className="flex flex-wrap items-baseline gap-3">
          <span className="text-ink-3">3.</span>
          <span className="text-ink-2">
            Press <b>Run</b>. Google asks for permission: click <b>Advanced</b>, then <b>Go to Untitled project</b>, then <b>Allow</b>.
          </span>
        </li>
      </ol>
      <p className="text-ink-2">Done. This page will say &quot;Gmail connected&quot; within a minute.</p>
      <details className="text-ink-2">
        <summary className="cursor-pointer underline">What does it read? Is it safe?</summary>
        <div className="mt-2 space-y-1">
          <p>
            Google warns because the code is yours, not an app Google has reviewed. It runs in your own account and sends JobPipe only recruiting emails
            from the last two days, plus your calendar for the next three weeks, where JobPipe keeps only meetings with companies you&apos;re applying to.
          </p>
          <p>Replies and interview invites move your jobs along, and each morning after 9:00 you get a short summary email from yourself.</p>
          <p>
            Turn it off anytime at{" "}
            <a className="underline" href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">
              myaccount.google.com/permissions
            </a>{" "}
            or by deleting the script.
          </p>
        </div>
      </details>
      <details className="text-ink-2">
        <summary className="cursor-pointer underline">See the code</summary>
        <p className="mt-2">Keep it private: it lets the script update your jobs.</p>
        <textarea readOnly className="field mt-2 h-40 font-mono text-xs" value={script} />
      </details>
    </div>
  );
}

/**
 * One line per role on what the company sells, like "Identity and device management platform for IT teams".
 * Recruiters often don't know a past employer, and tailoring can only say "security" or "fintech" when the CV does.
 * JobPipe can suggest lines, but nothing reaches the CV until you save it here: your CV, your call.
 */
export function CompanyLinesForm({ resumeId, resume }: { resumeId: Id<"resumes">; resume: Resume }) {
  const suggest = useAction(api.agent.suggestCompanyLines);
  const save = useMutation(api.users.setCompanyLines);
  const roles = resume.experience.filter((e) => e.company.trim());
  const [lines, setLines] = useState<Record<string, string>>(() => Object.fromEntries(roles.map((e) => [e.id, e.about ?? ""])));
  // Which lines are JobPipe's suggestions you haven't saved yet, so they're marked "check this".
  const [suggested, setSuggested] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"" | "suggest" | "save">("");
  const [state, setState] = useState<ActionState>(null);
  if (!roles.length) return null;
  const missing = roles.filter((e) => !lines[e.id]?.trim());
  const changed = roles.some((e) => (lines[e.id] ?? "").trim() !== (e.about ?? ""));

  return (
    <div className="card p-6">
      <h2 className="display mb-1 text-2xl">What your companies sell</h2>
      <p className="mb-4 text-sm text-ink-2">
        One short line per company, like &quot;Identity and device management platform for IT teams&quot;. Recruiters may not know your past employers, and a tailored CV can only say you&apos;ve worked in, say, security when your CV says so. Only lines you save here are used.
      </p>
      <div className="space-y-3">
        {roles.map((e) => (
          <label key={e.id} className="block">
            <span className="label">
              {e.company}
              {suggested.has(e.id) && <span className="ml-2 font-normal text-warn">Suggested: check it&apos;s right</span>}
            </span>
            <input
              className="field mt-1 text-sm"
              maxLength={140}
              value={lines[e.id] ?? ""}
              placeholder="What it sells, and to whom"
              onChange={(ev) => {
                setLines({ ...lines, [e.id]: ev.target.value });
                setSuggested(new Set([...suggested].filter((id) => id !== e.id)));
              }}
            />
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {missing.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={!!busy}
            onClick={async () => {
              setBusy("suggest");
              setState(
                await attempt(async () => {
                  const out = await suggest({ resumeId });
                  const fill = out.filter((l) => l.line && !lines[l.id]?.trim());
                  setLines({ ...lines, ...Object.fromEntries(fill.map((l) => [l.id, l.line])) });
                  setSuggested(new Set([...suggested, ...fill.map((l) => l.id)]));
                  return fill.length ? "Suggested. Check each line, change anything that's off, then save." : "No suggestions we're sure of. Type them in.";
                }),
              );
              setBusy("");
            }}
          >
            {busy === "suggest" ? "Suggesting…" : "Suggest lines for me"}
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!!busy || !changed}
          onClick={async () => {
            setBusy("save");
            setState(
              await attempt(async () => {
                await save({ resumeId, lines: roles.map((e) => ({ id: e.id, about: (lines[e.id] ?? "").trim() })) });
                setSuggested(new Set());
                return "Saved. New tailored CVs can use these lines.";
              }),
            );
            setBusy("");
          }}
        >
          {busy === "save" ? "Saving…" : "Save these lines"}
        </button>
        <Feedback state={busy ? null : state} />
      </div>
    </div>
  );
}
