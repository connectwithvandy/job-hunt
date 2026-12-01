import { expect, test } from "vitest";
import { sharePostEmail } from "./lib/email";
import { SHARE_POSTS, linkedInShareUrl } from "./lib/sharePost";

test("every ready post carries the invite link and names no job source", () => {
  for (const p of SHARE_POSTS) {
    const t = p.text("https://jobpipe.in/?ref=ABC123");
    expect(t).toContain("https://jobpipe.in/?ref=ABC123");
    expect(t).not.toMatch(/greenhouse|lever|ashby|workday|naukri|serp|convex/i);
  }
});

test("share email has one LinkedIn button per post with the member's link", () => {
  const mail = sharePostEmail({ name: "ganesh more", inviteCode: "ABC123" });
  expect(mail.text).toMatch(/^Hi Ganesh,/);
  expect(mail.subject).toBe("5 free days of JobPipe for one LinkedIn post");
  for (const p of SHARE_POSTS) expect(mail.html).toContain(linkedInShareUrl(p.text("https://jobpipe.in/?ref=ABC123")).replace(/&/g, "&amp;"));
});
