import type { MetadataRoute } from "next";
import { allGuideRoles, roleHref } from "@/lib/guideRoles";
import { GUIDES_UPDATED, ROLE_PAGES } from "@/lib/rolePages";
import { allPublicRoles, shownPerCompany, type PublicRoleShort } from "@/lib/publicRoles";
import { CITY_ROLES, MIN_ROLES, cityRoleHref } from "@/lib/cityRoles";
import { TOOLS, compareHref } from "@/lib/compareTools";
import { CITIES } from "../../convex/lib/publicRole";

// Roles close during the day. An hourly saved copy still listed 45 closed roles on 7 Dec: the copy and the data under it
// each serve the old version once before refreshing, and crawlers ask rarely, so the list was a whole rebuild behind.
// Built on every request instead: crawlers fetch it a few dozen times a day, one small read each.
export const dynamic = "force-dynamic";

/** The open roles as they are now, not through the 10-minute cache; the cached copy if the live read fails. */
async function rolesNow(): Promise<PublicRoleShort[]> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_CONVEX_URL}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: "publicRoles:all", args: {}, format: "json" }),
      cache: "no-store",
    });
    const body = (await res.json()) as { status: string; value: PublicRoleShort[] };
    if (body.status === "success") return body.value;
  } catch {
    // Fall through to the cached copy.
  }
  return allPublicRoles(true);
}

async function stillUp(externalIds: string[]): Promise<Set<string> | null> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_CONVEX_URL}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: "careers:stillListed", args: { externalIds }, format: "json" }),
      next: { revalidate: 3600 },
    });
    const body = (await res.json()) as { status: string; value: string[] };
    return body.status === "success" ? new Set(body.value) : null;
  } catch {
    // If the check fails, list every role as before.
    return null;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const guides = ["/sales-jobs", ...ROLE_PAGES.map((r) => `/sales-jobs/${r.slug}`)];
  // Rebuilt every Monday.
  const index = { url: "https://jobpipe.in/sales-jobs/india-sales-hiring-index", changeFrequency: "weekly" as const, priority: 0.7 };
  const pages: MetadataRoute.Sitemap = ["", "/cv-review", ...guides, "/compare", ...TOOLS.map((t) => compareHref(t.slug)), "/claude", "/about", "/pricing", "/terms", "/privacy", "/refunds", "/contact"].map((path) => ({
    url: `https://jobpipe.in${path}`,
    // Guides say when their text last changed, so search engines know to read them again.
    ...(guides.includes(path) && { lastModified: GUIDES_UPDATED }),
    changeFrequency: "monthly",
    priority: path ? 0.5 : 1,
  }));
  // One page per open role on the guides; they come and go as companies post and close them.
  // The role list is a saved copy up to 6 hours old; ask fresh which are still up, so taken-down roles (58 of 231 on 16 Nov) aren't listed.
  // Every open sales role in India and remote has a page since 25 Nov 2026 (convex/publicRoles.ts), rebuilt twice a day,
  // so the list is already fresh. The guides' roles are the fallback if that list can't be read.
  // Read at most 10 minutes old, like a role page's "not found" check: the 6-hour copy listed 43 removed roles on 30 Nov.
  const listed = await rolesNow();
  let roles: MetadataRoute.Sitemap;
  if (listed.length) {
    roles = listed.map((j) => ({
      url: `https://jobpipe.in${j.href}`,
      ...(j.postedAt && !Number.isNaN(Date.parse(j.postedAt)) && { lastModified: j.postedAt }),
      changeFrequency: "daily" as const,
      priority: 0.4,
    }));
  } else {
    const all = await allGuideRoles();
    const live = await stillUp(all.map((j) => j.externalId));
    roles = all.filter((j) => !live || live.has(j.externalId)).map((j) => ({
      url: `https://jobpipe.in${roleHref(j)}`,
      ...(j.postedAt && !Number.isNaN(Date.parse(j.postedAt)) && { lastModified: j.postedAt }),
      changeFrequency: "daily" as const,
      priority: 0.4,
    }));
  }
  // City pages with roles, and company pages with 2 or more (one-role company pages are noindex).
  const perCompany = shownPerCompany(listed);
  const cities = CITIES.filter((c) => listed.filter((j) => j.city === c.slug).length >= 3).map((c) => ({
    url: `https://jobpipe.in/sales-jobs/in/${c.slug}`,
    changeFrequency: "daily" as const,
    priority: 0.6,
  }));
  const companies = [...perCompany.entries()].filter(([, n]) => n >= 2).map(([slug]) => ({
    url: `https://jobpipe.in/sales-jobs/at/${slug}`,
    changeFrequency: "daily" as const,
    priority: 0.5,
  }));
  // Role x city pages with 3 or more roles. Counted from the list above, not each city's own read: this sitemap is built
  // on every request, so another read per city would cost one each time. Before the backend sends family, none are listed.
  const cityRoles = CITIES.flatMap((c) =>
    CITY_ROLES.filter((r) => listed.filter((j) => j.city === c.slug && j.family === r.family).length >= MIN_ROLES).map((r) => ({
      url: `https://jobpipe.in${cityRoleHref(c.slug, r.slug)}`,
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
  );
  const tools = [{ url: "https://jobpipe.in/tools/ote-calculator", changeFrequency: "monthly" as const, priority: 0.6 }];
  return [...pages, index, ...tools, ...cities, ...cityRoles, ...companies, ...roles];
}
