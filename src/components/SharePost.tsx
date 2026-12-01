"use client";

// "Post about JobPipe on LinkedIn, get free days" (1 Dec 2026). Shown on Plan & billing until they've claimed once.
// We can't read LinkedIn posts (sign-in wall), so the link is checked for shape only and the owner spot-checks it.

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { SHARE_DAYS, SHARE_POSTS, inviteLink, linkedInShareUrl } from "../../convex/lib/sharePost";
import { errorMessage } from "@/lib/errors";

export function SharePost() {
  const me = useQuery(api.access.mine);
  const makeCode = useMutation(api.access.inviteCode);
  const claim = useMutation(api.access.claimShareDays);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pick, setPick] = useState(0);
  if (!me || !me.canEdit) return null;
  if (me.sharePostAt && !note?.ok) return null;

  const post = SHARE_POSTS[pick];
  const openLinkedIn = async () => {
    // Open the tab first: browsers block pop-ups opened after an await.
    const tab = window.open("about:blank", "_blank");
    const code = me.inviteCode ?? (await makeCode().catch(() => null));
    const url = linkedInShareUrl(post.text(inviteLink(code)));
    if (tab) tab.location.href = url;
    else window.location.href = url;
  };

  return (
    <section className="card mb-6 p-6">
      <div className="label mb-1">{SHARE_DAYS} free days</div>
      {note?.ok ? (
        <p className="text-sm text-good">{note.text}</p>
      ) : (
        <>
          <p className="text-sm text-ink-2">
            Post about JobPipe on LinkedIn and get {SHARE_DAYS} days of every paid feature, free. Pick a ready post below, change it if you like, then paste the link here. Once per person.
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Ready posts">
            {SHARE_POSTS.map((p, i) => (
              <button key={p.key} type="button" role="tab" aria-selected={i === pick} className={`btn btn-sm ${i === pick ? "btn-primary" : "btn-secondary"}`} onClick={() => setPick(i)}>
                {p.label}
              </button>
            ))}
          </div>
          <p className="mt-3 whitespace-pre-line rounded-lg border border-line p-3 text-sm text-ink-2">{post.text("[your invite link]")}</p>
          <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={openLinkedIn}>
            Post this on LinkedIn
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
