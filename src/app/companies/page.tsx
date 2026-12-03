"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { careersPage } from "../../../convex/lib/careerBoards";
import { linkedInPeopleSearch } from "../../../convex/lib/company";
import { PageHead, ScorePill } from "@/components/bits";
import { HiringContacts } from "@/components/job-client";
import { Loading } from "@/components/Loading";
import { ActionButton, LeftToday } from "@/components/ui";
import { usePageTitle } from "@/lib/usePageTitle";

type Status = Doc<"prospects">["status"];
const STATUSES: { value: Status; label: string }[] = [
  { value: "new", label: "To look at" },
  { value: "approaching", label: "Reaching out" },
  { value: "talking", label: "Talking" },
  { value: "skip", label: "Not for me" },
];
const PEOPLE = ["Founder", "CEO", "Head of Sales", "VP Sales", "CRO", "Head of Growth"];

export default function CompaniesPage() {
  usePageTitle("Dream companies");
  return (
    <Suspense fallback={<Loading />}>
      <Companies />
    </Suspense>
  );
}

function Companies() {
  const rows = useQuery(api.prospects.list);
  // ?open=<id> comes from Reach out on the Today page: show that company with its outreach open.
  const params = useSearchParams();
  const openId = params.get("open");
  // Today's "All funded companies" link opens the Startups tab.
  const tabParam = params.get("tab") === "startups" ? "startups" : null;
  const findYc = useAction(api.agent.findYcCompanies);
  const findFunded = useAction(api.agent.findFunded);
  const findVcs = useAction(api.agent.findFromVcs);
  const [vcs, setVcs] = useState("Accel, Peak XV, Lightspeed, Elevation Capital, Z47, Blume Ventures, Nexus Venture Partners, Bessemer, a16z, Sequoia");
  const setStatus = useMutation(api.prospects.setStatus);
  const setDream = useMutation(api.prospects.setDream);
  const addDream = useMutation(api.prospects.addDream);
  const addCareerDreams = useMutation(api.prospects.addCareerDreams);
  const suggest = useAction(api.agent.suggestDreams);
  const checkRoles = useAction(api.agent.checkOpenRoles);
  const [pickedTab, setTab] = useState<"dream" | "startups" | null>(null);
  const [scope, setScope] = useState<"india_remote" | "profile">("india_remote");
  const [pickedShow, setShow] = useState<Status | null>(null);
  const [minFit, setMinFit] = useState(0);
  const [picks, setPicks] = useState("");
  const [newName, setNewName] = useState("");
  const target = rows?.find((r) => r._id === openId);
  // Until you pick a tab or filter yourself, follow the company the link points at.
  const tab = pickedTab ?? tabParam ?? (target && !target.dream ? "startups" : "dream");
  const show = pickedShow ?? target?.status ?? "new";
  useEffect(() => {
    if (target) document.getElementById(`company-${target._id}`)?.scrollIntoView({ block: "center" });
  }, [target]);
  if (!rows) return <Loading />;

  const inTab = rows.filter((r) => (tab === "dream" ? r.dream : !r.dream));
  const count = (s: Status) => inTab.filter((r) => r.status === s).length;
  const visible = inTab
    .filter((r) => r.status === show && (r.fit?.score ?? 0) >= minFit)
    .sort((a, b) => (b.openRoles ?? 0) - (a.openRoles ?? 0) || (b.fit?.score ?? -1) - (a.fit?.score ?? -1));
  const dreamCount = rows.filter((r) => r.dream && r.status !== "skip").length;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHead
        title="Dream companies"
        sub="Companies you'd love to work for. Their sales openings land in your Jobs list every morning. Startups that just raised money are here too, worth approaching before they post a role."
      />
      <div className="mb-5 flex gap-2">
        {(
          [
            ["dream", `Dream list · ${dreamCount}`],
            ["startups", `Startups · ${rows.filter((r) => !r.dream).length}`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-full border px-4 py-1.5 text-sm ${tab === k ? "border-ink bg-ink font-medium text-paper" : "border-line bg-card text-ink-2 hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "dream" ? (
        <div className="card mb-6 space-y-3 p-5">
          <p className="text-sm text-ink-2">
            Up to 50 companies you&apos;d love to work for. They&apos;re checked for sales and GTM openings in India or remote, which land in your Jobs list, and re-checked every morning while your morning search is on.
          </p>
          <label className="block">
            <span className="label">Companies to add</span>
            <input className="field mt-1" value={picks} onChange={(e) => setPicks(e.target.value)} placeholder="Company names, separated by commas" />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <ActionButton
              run={async () => {
                const { added } = await suggest({ mustInclude: picks.split(",") });
                return `Added ${added}. Checked them for open roles too.`;
              }}
              pending="Researching companies… 2 to 3 minutes"
            >
              {dreamCount ? "Fill my list to 20" : "Build my Dream 20"}
            </ActionButton>
            <ActionButton
              run={async () => {
                const { added } = await addCareerDreams({});
                const { roles } = await checkRoles({});
                return `Added ${added} AI and software companies we read the careers pages of. ${roles} sales and GTM ${roles === 1 ? "opening" : "openings"} in India or remote, added to Jobs.`;
              }}
              pending="Adding companies and checking their roles…"
              variant="ghost"
            >
              Add top AI companies (ElevenLabs, Emergent, Cursor…)
            </ActionButton>
            {dreamCount > 0 && (
              <ActionButton
                run={async () => {
                  const { companies, roles } = await checkRoles({});
                  return `Checked ${companies} companies: ${roles} sales and GTM ${roles === 1 ? "opening" : "openings"} in India or remote, added to Jobs.`;
                }}
                pending="Checking open roles…"
                variant="ghost"
              >
                Check for open roles
              </ActionButton>
            )}
          </div>
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              await addDream({ name: newName });
              setNewName("");
            }}
          >
            <input className="field" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Add one company by name" />
            <button className="btn btn-ghost btn-sm">Add</button>
          </form>
        </div>
      ) : (
        <div className="card mb-6 space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <ActionButton
              run={async () => {
                const { added } = await findYc({ scope });
                return added ? `Added ${added} YC companies, scored for fit.` : "No new YC companies match right now.";
              }}
              pending="Searching YC… about a minute"
            >
              Find YC companies
            </ActionButton>
            <ActionButton
              run={async () => {
                const { added } = await findFunded({ scope });
                return added ? `Added ${added} recently funded companies.` : "No new funding news found. Try again in a few days.";
              }}
              pending="Searching funding news… 1 to 2 minutes"
              variant="ghost"
            >
              Find recently funded
            </ActionButton>
            <ActionButton
              run={async () => {
                const { added } = await findVcs({ vcs: vcs.split(",") });
                return added ? `Added ${added} companies from those VCs' portfolios.` : "No new portfolio companies found.";
              }}
              pending="Searching VC portfolios… 2 to 3 minutes"
              variant="ghost"
            >
              Find from top VCs
            </ActionButton>
            <select className="field !w-auto !py-1.5 text-sm" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} aria-label="Where">
              <option value="india_remote">India or remote only</option>
              <option value="profile">Where my Roles page says</option>
            </select>
          </div>
          <label className="block">
            <span className="label">VC firms to search</span>
            <input className="field mt-1 text-sm" value={vcs} onChange={(e) => setVcs(e.target.value)} />
          </label>
          <p className="text-xs text-ink-3">
            YC companies come from the public YC directory; funding and VC portfolios come from web searches. Each one is scored for fit against your CVs. With autopilot on, funding news is checked every morning.
          </p>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {STATUSES.map((s) => (
          <button
            key={s.value}
            onClick={() => setShow(s.value)}
            className={`rounded-full border px-3 py-1 text-sm ${show === s.value ? "border-ink bg-ink font-medium text-paper" : "border-line bg-card text-ink-2 hover:text-ink"}`}
          >
            {s.label} · {count(s.value)}
          </button>
        ))}
        <select className="field ml-auto !w-auto !py-1.5 text-sm" value={minFit} onChange={(e) => setMinFit(Number(e.target.value))} aria-label="Fit">
          <option value={0}>Any fit</option>
          <option value={60}>Fit 60+</option>
          <option value={75}>Fit 75+</option>
        </select>
      </div>

      {visible.length === 0 ? (
        <div className="card p-10 text-center text-ink-2">{rows.length ? "Nothing here." : tab === "dream" ? "Type a few companies you'd love to work at and press Build my Dream 20." : "Press Find YC companies or Find recently funded to start your list."}</div>
      ) : (
        <ul className="space-y-4">
          {visible.map((p) => (
            <li key={p._id} id={`company-${p._id}`} className={`card p-5 ${p._id === openId ? "ring-2 ring-accent" : ""}`}>
              <div className="flex items-start gap-4">
                {p.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.logo} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-white object-contain" />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-soft font-medium">{p.name[0]}</span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <a href={p.website} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                      {p.name}
                    </a>
                    <span className="text-sm text-ink-2">{p.oneLiner}</span>
                  </div>
                  <div className="mt-1 text-xs text-ink-3">
                    {[p.source === "funded" && "Just raised", p.batch && `YC ${p.batch}`, p.funding, p.teamSize && `${p.teamSize} people`, p.location, p.isHiring && "Hiring on YC"].filter(Boolean).join(" · ")}
                    {p.fundingSource && (
                      <>
                        {" · "}
                        <a className="underline" href={p.fundingSource} target="_blank" rel="noreferrer">
                          source
                        </a>
                      </>
                    )}
                  </div>
                  {p.whyDream && <p className="mt-2 text-sm text-ink-2">{p.whyDream}</p>}
                  {p.fit && (
                    <p className="mt-2 text-sm text-ink-2">
                      {p.fit.reason} <span className="text-ink">Angle: {p.fit.angle}</span>
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {p.rolesCheckedAt !== undefined &&
                      (p.openRoles ? (
                        <Link href={`/jobs?q=${encodeURIComponent(p.name)}`} className="rounded-full bg-soft px-2.5 py-0.5 font-medium text-ink">
                          {p.openRoles} open {p.openRoles === 1 ? "role" : "roles"} in Bengaluru or remote →
                        </Link>
                      ) : (
                        <span className="text-ink-3">No sales or GTM openings in Bengaluru or remote at the last check</span>
                      ))}
                    <ActionButton
                      size="sm"
                      variant="ghost"
                      pending="Checking…"
                      run={async () => {
                        const { roles } = await checkRoles({ prospectId: p._id });
                        return roles ? `Found ${roles} sales or GTM ${roles === 1 ? "role" : "roles"} in Bengaluru or remote. They're on the Jobs page.` : "No sales or GTM roles in Bengaluru or remote right now.";
                      }}
                    >
                      Refresh roles
                    </ActionButton>
                    <a className="btn btn-ghost btn-sm" href={careersPage(p.name, p.key)} target="_blank" rel="noreferrer">
                      Careers page ↗
                    </a>
                    <button className="text-ink-3 underline hover:text-ink" onClick={() => void setDream({ prospectId: p._id, dream: !p.dream })}>
                      {p.dream ? "Take off dream list" : "Add to dream list"}
                    </button>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <ScorePill score={p.fit?.score} />
                  <select
                    className="field !w-auto !py-1 text-xs"
                    value={p.status}
                    onChange={(e) => void setStatus({ prospectId: p._id, status: e.target.value as Status })}
                    aria-label="Status"
                  >
                    {STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <details className="mt-3" open={p.contacts.length > 0 || p._id === openId}>
                <summary className="cursor-pointer text-sm font-medium">Reach out {p.contacts.length ? `· ${p.contacts.length} saved` : ""}</summary>
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {p.ycUrl && (
                      <a className="btn btn-ghost btn-sm" href={p.ycUrl} target="_blank" rel="noreferrer">
                        Founders on YC ↗
                      </a>
                    )}
                    {PEOPLE.map((t) => (
                      <a key={t} className="btn btn-ghost btn-sm" href={linkedInPeopleSearch(p.name, t)} target="_blank" rel="noreferrer">
                        Find {t} ↗
                      </a>
                    ))}
                  </div>
                  <QuickReach prospectId={p._id} company={p.name} />
                  <HiringContacts owner={{ prospectId: p._id }} contacts={p.contacts} />
                  <p className="text-xs text-ink-3">Or save a person yourself, then press Personalise to get a short note asking whether they&apos;re building a sales team, written around what you have in common.</p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Pick a title, and one tap finds that person at the company and writes them a note. */
function QuickReach({ prospectId, company }: { prospectId: Doc<"prospects">["_id"]; company: string }) {
  const reachOut = useAction(api.agent.reachOutTo);
  const [role, setRole] = useState(PEOPLE[0]);
  const listId = `titles-${prospectId}`;
  return (
    <div className="flex flex-wrap items-start gap-2">
      <input
        className="field !w-48 !py-1 text-sm"
        list={listId}
        value={role}
        onChange={(e) => setRole(e.target.value)}
        aria-label={`Who to write to at ${company}`}
        placeholder="Founder, Head of Sales…"
      />
      <datalist id={listId}>
        {PEOPLE.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <ActionButton size="sm" pending="Finding them and writing…" run={() => reachOut({ prospectId, role })}>
        Find &amp; write note
      </ActionButton>
      <LeftToday kind="notesLeft" label="notes" />
    </div>
  );
}
