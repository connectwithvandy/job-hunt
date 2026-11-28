import { CITIES, FAMILIES, type Family } from "../../../../convex/lib/publicRole";
import { LEGAL } from "@/lib/legal";
import { placeOf, rolesInCity, type PublicRole } from "@/lib/publicRoles";

// Open sales roles for AI tools: the JobPipe GPT in ChatGPT, and anything else that reads /openapi.json (28 Nov 2026).
// Read from the same 6-hour copies the city pages use, so a question here doesn't read the database again.
// Each job links to its page on jobpipe.in, not straight to the employer, so the visit lands on JobPipe.

const MAX = 20;
const FAMILY_WORDS: [Family, RegExp][] = [
  ["sdr", /\b(sdr|bdr|sales development|business development rep)/i],
  ["ae", /\b(ae|account executive|closer)\b/i],
  // Before "manager", so "account manager" is an account manager.
  ["am", /\b(account manag|key account|customer success)/i],
  ["manager", /\b(manager|head|lead|director|vp|leader)/i],
];

// "pre-sales", "Pre Sales" and "Presales" are one word; pre-sales people are also called solutions engineers.
const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
const titleHas = (title: string, want: string) =>
  squash(title).includes(squash(want)) || (/^presales?$/.test(squash(want)) && /solutions? (engineer|consultant)|sales engineer/i.test(title));

const familyOf = (role: string) => FAMILY_WORDS.find(([, re]) => re.test(role))?.[0];
const cityOf = (city: string) => {
  const c = city.trim().toLowerCase();
  if (!c) return undefined;
  if (/remote|work from home|wfh/.test(c)) return CITIES.find((x) => x.slug === "remote");
  return CITIES.find((x) => x.slug === c || x.words.test(c) || x.name.toLowerCase() === c);
};

const shape = (r: PublicRole) => ({
  title: r.title,
  company: r.company,
  place: placeOf(r),
  type: FAMILIES[r.family as Family] ?? FAMILIES.other,
  posted: r.postedAt?.slice(0, 10) ?? null,
  link: `${LEGAL.site}${r.href}`,
});

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const roleText = (q.get("role") ?? "").slice(0, 80);
  const cityText = (q.get("city") ?? "").slice(0, 80);
  const company = (q.get("company") ?? "").trim().toLowerCase().slice(0, 80);
  const city = cityOf(cityText);
  if (cityText && !city) {
    return Response.json(
      { jobs: [], note: `JobPipe lists sales jobs in ${CITIES.filter((c) => c.slug !== "remote").map((c) => c.name).join(", ")}, and remote. Try one of those, or leave city out.` },
      { headers: { "Cache-Control": "public, s-maxage=3600", "X-Robots-Tag": "noindex" } },
    );
  }
  const family = familyOf(roleText);
  const lists = await Promise.all((city ? [city] : CITIES).map((c) => rolesInCity(c.slug)));
  const seen = new Set<string>();
  const roles = lists
    .flat()
    .filter((r) => !seen.has(r.code) && !!seen.add(r.code))
    .filter((r) => !family || r.family === family)
    // A role written in words the families don't cover ("pre-sales") matches on the title instead.
    .filter((r) => family || !roleText.trim() || titleHas(r.title, roleText))
    .filter((r) => !company || r.company.toLowerCase().includes(company))
    .sort((a, b) => (Date.parse(b.postedAt ?? "") || 0) - (Date.parse(a.postedAt ?? "") || 0));
  const more = city ? `${LEGAL.site}/sales-jobs/in/${city.slug}` : `${LEGAL.site}/sales-jobs`;
  return Response.json(
    {
      total: roles.length,
      jobs: roles.slice(0, MAX).map(shape),
      more,
      note: "From company careers pages, checked every morning. To get roles like these scored against your CV each day, sign up free at https://jobpipe.in",
    },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=21600", "X-Robots-Tag": "noindex" } },
  );
}
