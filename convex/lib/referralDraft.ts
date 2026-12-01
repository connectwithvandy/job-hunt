// A ready referral ask for a job, written from a template (no AI cost). The candidate fills in the name and can edit
// the text before copying it. Owner ask, 1 Dec 2026: "Need a draft or referral note, and then should have corrections".

export type ReferralKind = "direct" | "intro";

/** CV headlines are often "AE | SaaS | 6 years"; in a message that reads better as a plain list. */
function aboutMe(headline?: string) {
  const h = (headline ?? "").replace(/\s*[|•·]\s*/g, ", ").replace(/\s+/g, " ").replace(/[.,\s]+$/, "").trim();
  return h ? `A bit about me: ${h}.` : "";
}

const firstName = (name?: string) => (name ?? "").trim().split(/\s+/)[0] ?? "";

/**
 * direct: to a 1st connection who works there, asking them to refer you.
 * intro: to a shared contact, asking them to introduce you to their connection there.
 */
export function referralDraft({ kind, title, employer, url, headline, name }: { kind: ReferralKind; title: string; employer: string; url?: string; headline?: string; name?: string }) {
  const role = `the ${title} role at ${employer}`;
  const ask =
    kind === "direct"
      ? `I saw ${role} and I'd love to apply. Would you be open to referring me?`
      : `I'm applying for ${role}, and I noticed you're connected to [their name], who works there. Would you be open to a short introduction?`;
  const close =
    kind === "direct"
      ? "Happy to send my CV, or you can just pass my name to the hiring team. Thanks either way!"
      : "Happy to send a short note you can forward, so it takes you a minute. Thanks either way!";
  return [`Hi [name],`, `Hope you're doing well. ${ask}`, aboutMe(headline), url ? `Here's the role: ${url}` : "", close, firstName(name)]
    .filter(Boolean)
    .join("\n\n");
}
