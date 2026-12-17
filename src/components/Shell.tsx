"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { FREE, PLANS } from "../../convex/lib/plans";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { api } from "../../convex/_generated/api";
import { Signup } from "./Signup";
import { Celebrations } from "./Celebrate";
import { BottomTabs, inProfile, ProfileMenu, SubTabs, TopBar } from "./Sidebar";
import { SurveyPopup } from "./SurveyPopup";
import { ApplySetup, ApplySignUp } from "./ApplySetup";
import { SignIn } from "./SignIn";
import { Spinner } from "./ui";
import { Waitlist } from "./Waitlist";

const PUBLIC = ["/pricing", "/terms", "/privacy", "/refunds", "/contact", "/cv-review", "/compare", "/about", "/claude"];

/** Whether this browser has signed in before (Convex Auth keeps a refresh token in localStorage). */
function hasSession() {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith("__convexAuthRefreshToken"));
  } catch {
    return false;
  }
}
const noSubscribe = () => () => {};

/** Signed out: the landing page. Not let in yet: the waitlist. Signed in but new: onboarding. Otherwise the app. */
/** Says plainly what stopped and how to turn it back on, so a blocked button is never a surprise. */
function TrialOverNotice() {
  const account = useQuery(api.access.mine);
  if (!account?.trialOver) return null;
  return (
    <div className="card mx-auto mb-6 flex max-w-3xl flex-wrap items-center justify-between gap-3 p-4 text-sm">
      <p className="text-ink-2">
        Your trial has ended, so you&apos;re on the free plan: daily jobs, your tracker, {FREE.scoresPerDay} fit scores a day and {FREE.tailorsTotal} tailored CV to try. Research, interview prep, messages and the chat need a pass.
      </p>
      <Link href="/billing" className="btn btn-primary btn-sm">
        Get the Job Hunt Pass · ₹{PLANS.pass.toLocaleString("en-IN")}
      </Link>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const access = useQuery(api.access.status, isAuthenticated ? {} : "skip");
  // Asked alongside access, not after it, so the app opens one round trip sooner. It only returns your own profile.
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const path = usePathname();
  // The server can't see sign-ins, so it renders the landing page. That way search engines and AI crawlers
  // that don't run JavaScript read the real page, not a spinner. Returning visitors get the spinner instead.
  const returning = useSyncExternalStore(noSubscribe, hasSession, () => false);

  // Pricing and the policy pages are for everyone, signed in or not.
  // /p/ pages are the daily LinkedIn post's job links, /tools/ the free OTE calculator: both showed the sign-up page
  // instead of themselves until 26 Nov 2026. /compare/jobpipe-vs-… and /claude showed a spinner to crawlers until 17 Dec 2026.
  if (PUBLIC.includes(path) || ["/sales-jobs", "/p/", "/tools/", "/compare/"].some((p) => path.startsWith(p))) return <>{children}</>;
  // Only the home page needs that: on a job link or any other app page the landing page would flash
  // for a moment before the app appears (the first paint can't see the saved sign-in yet).
  if (isLoading && !returning && path === "/") return <SignIn />;
  if (isLoading || (isAuthenticated && (access === undefined || (access && !access.rejected && me === undefined)))) {
    return (
      <div className="flex min-h-screen items-center justify-center text-ink-3">
        <Spinner />
      </div>
    );
  }
  // A job's Apply link (/apply/CODE): Google or email, then one setup screen, then the job with its fit (26 Nov 2026).
  const applyCode = path.startsWith("/apply/") ? decodeURIComponent(path.slice("/apply/".length)).split("/")[0] : "";
  if (applyCode && !isAuthenticated) return <ApplySignUp code={applyCode} />;
  if (applyCode && (!access || !access.approved || !me?.onboarded)) return <ApplySetup code={applyCode} me={me} />;
  if (!isAuthenticated || !access) return <SignIn />;
  if (access.rejected && !access.approved) return <Waitlist email={access.email} onWaitlist={access.onWaitlist} answered={access.answered} rejected />;
  // Not let in yet, or let in but not set up: one sign-up flow, so typing isn't lost when they're let in mid-way.
  if (!access.approved || !me?.onboarded) return <Signup me={me ?? null} access={access} />;

  // The small window the autofill bookmark opens has no menus. The tailored CV keeps them on screen (it was a dead
  // end with no way back, 27 Nov review); they carry no-print, so the printed CV stays clean.
  const bare = path === "/fill";
  const printView = path.startsWith("/jobs/") && path.endsWith("/resume");
  return (
    <div className="min-h-screen">
      {!bare && <TopBar isOwner={me.isOwner} />}
      {/* Room at the bottom on a phone so the tab bar never sits on the last line. */}
      <main className="mx-auto min-w-0 max-w-7xl px-4 pt-5 pb-[calc(80px+env(safe-area-inset-bottom))] md:px-8 md:pt-8 md:pb-16 print:p-0">
        {!bare && !printView && <TrialOverNotice />}
        {!bare && !printView && <SubTabs />}
        {!bare && inProfile(path) ? (
          <div className="md:flex md:gap-10">
            <ProfileMenu />
            {/* Profile pages start at the same left edge whatever their width: each centred itself, so the heading
                jumped sideways from one menu item to the next (19 Nov walk). */}
            <div className="min-w-0 flex-1 [&>*]:mx-0!">{children}</div>
          </div>
        ) : (
          children
        )}
      </main>
      {!bare && <BottomTabs />}
      {!bare && !printView && <SurveyPopup />}
      <Celebrations />
      <MarkSeen />
    </div>
  );
}

/**
 * Notes a visit on any app page, not only Today: by 29 Nov, 43 members who joined from LinkedIn post links had
 * never opened Today, so they all looked like they'd never come back (6 of them had tailored a CV).
 */
function MarkSeen() {
  const markSeen = useMutation(api.users.markSeen);
  useEffect(() => void markSeen().catch(() => {}), [markSeen]);
  return null;
}
