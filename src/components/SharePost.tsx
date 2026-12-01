"use client";

// "Post about JobPipe on LinkedIn, get free days" (1 Dec 2026). Shown on Plan & billing until they've claimed once.
// We can't read LinkedIn posts (sign-in wall), so the link is checked for shape only and the owner spot-checks it.

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { SHARE_DAYS } from "../../convex/lib/sharePost";
import { errorMessage } from "@/lib/errors";

export function SharePost() {
  const me = useQuery(api.access.mine);
  const makeCode = useMutation(api.access.inviteCode);
  const claim = useMutation(api.access.claimShareDays);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  if (!me || !me.canEdit || me.isOwner) return null;
  if (me.sharePostAt && !note?.ok) return null;

  const openLinkedIn = async () => {
    const code = me.inviteCode ?? (await makeCode().catch(() => null));
    const url = code ? `https://jobpipe.in/?ref=${code}` : "https://jobpipe.in";
    const text = `I'm using JobPipe for my sales job search. It finds sales roles, scores how well each one fits my CV and writes a tailored CV for the ones I pick. If you're looking for a sales job too, try it: ${url}`;
    window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  return (
    <section className="card mb-6 p-6">
      <div className="label mb-1">{SHARE_DAYS} free days</div>
      {note?.ok ? (
        <p className="text-sm text-good">{note.text}</p>
      ) : (
        <>
          <p className="text-sm text-ink-2">
            Post about JobPipe on LinkedIn and get {SHARE_DAYS} days of every paid feature, free. Write it your way, or start from our draft. Once per person.
          </p>
          <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={openLinkedIn}>
            Write the post on LinkedIn
          </button>
          <form
            className="mt-4 flex flex-wrap items-center gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setNote(null);
              try {
                const until = await claim({ url: link });
                setNote({ ok: true, text: `Thank you! Every paid feature is yours until ${new Date(until).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.` });
              } catch (err) {
                setNote({ ok: false, text: errorMessage(err) });
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="sr-only" htmlFor="share-link">
              Link to your post
            </label>
            <input id="share-link" className="field min-w-0 flex-1 py-1.5 text-sm" placeholder="Paste the link to your post" value={link} onChange={(e) => setLink(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm" disabled={!link.trim() || busy}>
              {busy ? "Checking…" : `Get ${SHARE_DAYS} free days`}
            </button>
          </form>
          <p className="mt-2 text-xs text-ink-3">To find the link: on your post, press ⋯ then &quot;Copy link to post&quot;.</p>
          {note && !note.ok && <p className="mt-2 text-sm text-red-500">{note.text}</p>}
        </>
      )}
    </section>
  );
}
