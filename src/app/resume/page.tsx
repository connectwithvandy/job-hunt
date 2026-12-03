"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PageHead } from "@/components/bits";
import { AnswersForm, AutofillLink, CompanyLinesForm, FactsForm, ResumeEditor, UploadResume, WritingSampleForm } from "@/components/forms";
import { MasterEditor } from "@/components/ResumeFields";
import { Loading } from "@/components/Loading";
import { CvLayoutPick, ResumeDoc } from "@/components/ResumeDoc";
import { FitWidth } from "@/components/FitWidth";
import { downloadDocx } from "@/lib/docx";
import { attempt, DownloadMenu, type ActionState, Feedback } from "@/components/ui";
import { usePageTitle } from "@/lib/usePageTitle";

export default function Cvs() {
  usePageTitle("CVs");
  const me = useQuery(api.users.me);
  const all = useQuery(api.users.resumes);
  const [picked, setPicked] = useState<Id<"resumes"> | "new" | null>(null);
  const setDefault = useMutation(api.users.setDefaultResume);
  const rename = useMutation(api.users.renameResume);
  const remove = useMutation(api.users.deleteResume);
  const findLogos = useAction(api.agent.findLogos);
  const [state, setState] = useState<ActionState>(null);
  // One column by default: hiring software mixes up two-column PDFs (members said so, 22 Nov). The design stays a pick.
  const [plain, setPlain] = useState(true);
  if (!me || !all) return <Loading />;

  const current = picked === "new" ? null : (all.find((r) => r._id === picked) ?? all.find((r) => r._id === me.defaultResumeId) ?? all[0]);
  const usedBy = current ? me.tracks.filter((t) => (t.resumeId ?? me.defaultResumeId) === current._id).map((t) => t.name) : [];

  return (
    <div>
      <PageHead title="CVs" sub="Your master CVs. Each job gets a tailored copy that rewrites your experience for that role, using only facts from these. So every real number and win belongs here.">
        {current && <CvLayoutPick plain={plain} onChange={setPlain} />}
        {current && <DownloadMenu primary onWord={() => void downloadDocx(current.resume, current.label)} />}
      </PageHead>

      <div className="no-print mb-6 flex flex-wrap items-center gap-2">
        {me.resumes.map((r) => (
          <button
            key={r._id}
            onClick={() => setPicked(r._id)}
            className={`rounded-full border px-3 py-1 text-sm ${current?._id === r._id ? "border-ink bg-ink font-medium text-paper" : "border-line bg-card text-ink-2 hover:text-ink"}`}
          >
            {cvName(r)}
            {r._id === me.defaultResumeId ? " · default" : ""}
          </button>
        ))}
        <button onClick={() => setPicked("new")} className={`rounded-full border border-dashed px-3 py-1 text-sm ${picked === "new" ? "border-accent text-accent" : "border-line text-ink-2 hover:text-ink"}`}>
          + Add a CV
        </button>
      </div>

      {picked === "new" || !current ? (
        <div className="no-print max-w-3xl">
          <UploadResume onAdded={setPicked} first={!me.resumes.length} />
        </div>
      ) : (
        <>
          <div className="no-print card mb-6 flex max-w-4xl flex-wrap items-center gap-3 p-4 text-sm">
            <span className="text-ink-2">{usedBy.length ? `Used by: ${usedBy.join(", ")}` : "No role uses this CV yet. Pick it on the Roles page."}</span>
            <span className="flex-1" />
            {current.resume.experience.some((e) => !e.domain) && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={async () => setState(await attempt(async () => `Found ${(await findLogos({})).found} logos across your CVs.`))}
              >
                Add company logos
              </button>
            )}
            {current._id !== me.defaultResumeId && (
              <button className="btn btn-ghost btn-sm" onClick={async () => setState(await attempt(async () => (await setDefault({ resumeId: current._id }), "Now your default CV.")))}>
                Make default
              </button>
            )}
            <button
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                const label = window.prompt("Name this CV", current.label);
                if (label) setState(await attempt(async () => (await rename({ resumeId: current._id, label }), "Renamed.")));
              }}
            >
              Rename
            </button>
            {me.resumes.length > 1 && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={async () => {
                  if (!window.confirm(`Delete the CV "${current.label}"? Roles using it will switch to your default CV.`)) return;
                  setState(await attempt(async () => (await remove({ resumeId: current._id }), "Deleted.")));
                  setPicked(null);
                }}
              >
                Delete
              </button>
            )}
            <Feedback state={state} />
          </div>
          <FitWidth>
            <ResumeDoc r={current.resume} photoUrl={me.photoUrl} plain={plain} />
          </FitWidth>
          <div className="no-print mt-8 grid max-w-4xl gap-6">
            <UploadResume replace={current} />
            <CompanyLinesForm key={current._id + current.resume.experience.map((e) => e.about ?? "").join("|")} resumeId={current._id} resume={current.resume} />
            <FactsForm key={me.facts.map((f) => f.at).join()} facts={me.facts} />
            <AnswersForm answers={me.answers} location={me.location} />
            <AutofillLink answers={me.answers} />
            <WritingSampleForm sample={me.writingSample} rules={me.writingRules} posts={me.linkedinPosts} myMessagesCount={me.myMessagesCount} />
            <details className="card p-6">
              <summary className="cursor-pointer font-medium">Fix something by hand</summary>
              <p className="mt-2 mb-4 text-sm text-ink-2">Change any line of this CV, then save. Tailored CVs for new jobs use the saved version.</p>
              <MasterEditor key={current._id + JSON.stringify(current.resume).length} resumeId={current._id} resume={current.resume} />
              <details className="mt-6">
                <summary className="cursor-pointer text-xs text-ink-3">Advanced: edit as raw data</summary>
                <div className="mt-3">
                  <ResumeEditor key={current._id + JSON.stringify(current.resume).length} resumeId={current._id} resume={current.resume} />
                </div>
              </details>
            </details>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * A CV's name for people: an uploaded file's name ("sample-cv", "Kavya_Resume_2026.pdf") reads as the CV's headline
 * role instead (28 Nov review). A name the member typed with Rename stays as written.
 */
function cvName(r: { label: string; resume?: { headline?: string } }) {
  if (/\s/.test(r.label.trim()) && !/\.(pdf|docx?)$/i.test(r.label)) return r.label;
  const role = r.resume?.headline?.split(/[,|·–-]/)[0]?.trim();
  return role ? `${role} CV` : "Your CV";
}
