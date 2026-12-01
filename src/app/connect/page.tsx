"use client";

import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { PageHead } from "@/components/bits";
import { GmailSync } from "@/components/forms";
import { Loading } from "@/components/Loading";

/** Where a card stands, in one line at its top: done, or what's missing. */
function Status({ done, text }: { done: boolean; text: string }) {
  return (
    <p className={`mb-3 flex items-center gap-2 text-sm font-medium ${done ? "text-good" : "text-ink-3"}`}>
      <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${done ? "bg-good" : "bg-line"}`} />
      {text}
    </p>
  );
}

/**
 * Profile → Gmail: lets JobPipe spot replies from employers. Set up once.
 * The LinkedIn uploads were removed on 1 Dec 2026 (owner OK): LinkedIn's download no longer has Messages, and Connections
 * no longer say where people work. Each job's LinkedIn search buttons find who you know instead.
 */
export default function Connect() {
  const me = useQuery(api.users.me);
  const google = useQuery(api.google.status);
  if (!me) return <Loading />;
  const gmailOn = !!google?.connected || (me.inboxAt !== null && me.inboxAt !== undefined);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHead title="Gmail" sub="Connect once. JobPipe spots replies, interview invites and rejections from employers." />

      <section id="gmail" className="card mb-8 scroll-mt-24 p-6">
        <Status done={gmailOn} text={gmailOn ? "Connected" : "Not connected yet"} />
        <h2 className="display mb-1 text-2xl">Gmail</h2>
        <p className="mt-2 mb-4 text-sm text-ink-2">
          Read only. JobPipe spots replies, interview invites and rejections from employers and moves the job on your tracker.
        </p>
        <GmailSync />
      </section>
    </div>
  );
}
