import type { Family } from "../../convex/lib/publicRole";

/**
 * Role x city pages ("SDR and BDR jobs in Bengaluru"), one per kind of role on the city pages (17 Dec 2026).
 * They show the city page's own roles filtered by kind, from the same saved read, so they add no database reads.
 * "Other sales roles" has no page: it is a catch-all nobody searches for.
 */
export const CITY_ROLES: { slug: string; family: Family; name: string; guide?: { href: string; label: string } }[] = [
  { slug: "sdr-bdr", family: "sdr", name: "SDR and BDR", guide: { href: "/sales-jobs/sdr-salary-india", label: "SDR salary in India" } },
  { slug: "account-executive", family: "ae", name: "Account Executive", guide: { href: "/sales-jobs/account-executive-salary-india", label: "Account Executive salary in India" } },
  { slug: "sales-manager", family: "manager", name: "Sales manager and sales leader", guide: { href: "/sales-jobs/sales-leadership-jobs-india", label: "Sales leadership jobs in India" } },
  { slug: "account-manager", family: "am", name: "Account manager" },
];

/** Pages with fewer roles than this are left out of search (noindex) and the sitemap, like the city pages. */
export const MIN_ROLES = 3;

export const cityRoleHref = (city: string, role: string) => `/sales-jobs/in/${city}/${role}`;
