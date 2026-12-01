// "Post about JobPipe on LinkedIn, get free days" (1 Dec 2026, like NextRaise's free days per post).
// LinkedIn posts sit behind a sign-in, so we can't read the post: we only check the link looks like a real
// LinkedIn post, take each link once, and the owner spot-checks them in Admin → People.

export const SHARE_DAYS = 5;

/** A LinkedIn post link, cleaned to one form so the same post can't be claimed twice; null if it isn't one. */
export function cleanPostLink(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
  const path = url.pathname.replace(/\/+$/, "");
  // linkedin.com/posts/name_words-activity-123…  or  linkedin.com/feed/update/urn:li:activity:123…
  const activity = path.match(/activity[-:](\d{10,})/) ?? path.match(/urn:li:(?:share|ugcPost):(\d{10,})/);
  if (!/^\/(posts|feed\/update)\//.test(path) || !activity) return null;
  return `https://www.linkedin.com${path}`;
}

/**
 * Ready-made posts (owner picked these 1 Dec 2026): open about JobPipe, one feature each, in the member's voice.
 * Every claim must stay true: careers pages every morning, fit score with what's missing, tailored CV,
 * LinkedIn 1st/2nd buttons on every job, mock interview for a job. Never name job sources here.
 */
export const SHARE_POSTS: { key: string; label: string; text: (link: string) => string }[] = [
  {
    key: "boring",
    label: "The boring part",
    text: (link) => `Found a tool that does the boring part of my sales job search.

It checks company careers pages every morning, scores each job against my CV, and rewrites my CV for the ones I pick.

I spend my time on applications and calls now, not on searching.

If you're hunting too: ${link}`,
  },
  {
    key: "before",
    label: "Before applying",
    text: (link) => `I used to apply first and wonder later why nobody replied.

Now I check every job before I apply. JobPipe scores how well my CV fits that job and shows what's missing. Then it writes a CV for that job.

Fewer applications, better ones.

Free to start: ${link}`,
  },
  {
    key: "referrals",
    label: "Referrals",
    text: (link) => `Best thing in my job search this month: finding people I already know at the companies I'm applying to.

Every job in JobPipe has buttons that open LinkedIn showing my 1st and 2nd connections at that company. One click, then I ask for a referral.

Worth a look if you're in sales and looking: ${link}`,
  },
  {
    key: "interview",
    label: "Interviews",
    text: (link) => `Got an interview call and had two days to prepare.

JobPipe ran a mock interview with me for that exact job and company. It asked the questions a sales hiring manager would ask, then told me where my answers were weak.

If you have interviews coming up: ${link}`,
  },
];

/** The member's invite link, or the plain site when they have no code. */
export function inviteLink(code?: string | null) {
  return code ? `https://jobpipe.in/?ref=${code}` : "https://jobpipe.in";
}

/** Opens LinkedIn's new-post box with the text already typed in. */
export function linkedInShareUrl(text: string) {
  return `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`;
}
