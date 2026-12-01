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
