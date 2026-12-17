import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CITIES, slugify } from "../../../../../../convex/lib/publicRole";
import { PublicRoleList } from "@/components/PublicRoleList";
import { CITY_ROLES, MIN_ROLES, cityRoleHref } from "@/lib/cityRoles";
import { LEGAL } from "@/lib/legal";
import { jsonLdGraph } from "@/lib/marketing";
import { rolesInCity, topCompanies } from "@/lib/publicRoles";
import { RoleLayout } from "../../../RoleLayout";

// "SDR and BDR jobs in Bengaluru" and the other kinds of role in each city (17 Dec 2026). The city page's roles,
// filtered by kind: the same 6-hour saved read, so no extra database reads. Real counts only, no pay estimates.
export const revalidate = 21600;
export const dynamicParams = false;
export const generateStaticParams = () => CITIES.flatMap((c) => CITY_ROLES.map((r) => ({ city: c.slug, role: r.slug })));

const MAX = 60;
const plural = (n: number) => (n === 1 ? "Role" : "Roles");
const month = () => new Date().toLocaleDateString("en-IN", { month: "short", year: "numeric" });

async function load(params: Promise<{ city: string; role: string }>) {
  const { city: citySlug, role: roleSlug } = await params;
  const city = CITIES.find((c) => c.slug === citySlug);
  const kind = CITY_ROLES.find((r) => r.slug === roleSlug);
  if (!city || !kind) return null;
  const roles = (await rolesInCity(city.slug)).filter((r) => r.family === kind.family);
  const remote = city.slug === "remote";
  // "SDR and BDR jobs in Bengaluru" / "Remote SDR and BDR jobs for India"
  const heading = remote ? `Remote ${kind.name} jobs for India` : `${kind.name} jobs in ${city.name}`;
  const where = remote ? "remote, open to people in India" : `in ${city.name}`;
  return { city, kind, roles, remote, heading, where };
}

export async function generateMetadata({ params }: { params: Promise<{ city: string; role: string }> }): Promise<Metadata> {
  const page = await load(params);
  if (!page) return {};
  const { city, kind, roles, heading, where } = page;
  const top = topCompanies(roles, 3).map(([c]) => c);
  const base = `${roles.length} open ${kind.name} roles ${where}, from company careers pages.`;
  const hiring = top.length ? ` Hiring now: ${top.join(", ")}.` : "";
  return {
    title: { absolute: `${heading}: ${roles.length} Open ${plural(roles.length)} (${month()})` },
    description: `${base}${hiring} Updated every day.`.slice(0, 160),
    alternates: { canonical: cityRoleHref(city.slug, kind.slug) },
    ...(roles.length < MIN_ROLES && { robots: { index: false, follow: true } }),
  };
}

export default async function CityRolePage({ params }: { params: Promise<{ city: string; role: string }> }) {
  const page = await load(params);
  if (!page) notFound();
  const { city, kind, roles, remote, heading, where } = page;
  const top = topCompanies(roles, 8);
  const faq: [string, string][] = [
    [`How many ${kind.name} jobs are open ${where}?`, `${roles.length} ${kind.name} roles ${where} are open on company careers pages today. The list is rebuilt every day, and closed roles drop off.`],
    ...(top.length ? ([[`Which companies are hiring ${kind.name} roles ${where}?`, `The most open roles right now are at ${top.map(([c, n]) => `${c} (${n})`).join(", ")}.`]] as [string, string][]) : []),
    [`How do I apply?`, `Open a role to read it, then apply on the company's own site. JobPipe can also score each role against your CV and tailor your CV for the ones worth applying to.`],
  ];
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: LEGAL.product, item: LEGAL.site },
        { "@type": "ListItem", position: 2, name: "Sales jobs", item: `${LEGAL.site}/sales-jobs` },
        { "@type": "ListItem", position: 3, name: remote ? "Remote sales jobs for India" : `Sales jobs in ${city.name}`, item: `${LEGAL.site}/sales-jobs/in/${city.slug}` },
        { "@type": "ListItem", position: 4, name: heading, item: `${LEGAL.site}${cityRoleHref(city.slug, kind.slug)}` },
      ],
    },
  ];
  return (
    <RoleLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdGraph(jsonLd)) }} />
      <p className="label text-accent">Open roles</p>
      <h1 className="display mt-3 text-4xl leading-tight md:text-5xl">{heading}</h1>
      <p className="mt-5 text-lg text-ink-2">
        {roles.length} {kind.name} roles {where}, straight from company careers pages and checked every day.
        {top.length > 0 && ` Most open roles right now: ${top.slice(0, 5).map(([c]) => c).join(", ")}.`}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary">
          See how well your CV fits
        </Link>
        <Link href={`/sales-jobs/in/${city.slug}`} className="btn btn-ghost">
          All sales jobs {remote ? "(remote)" : `in ${city.name}`}
        </Link>
      </div>
      <nav className="mt-8 flex flex-wrap gap-2 text-sm" aria-label="Other roles and cities">
        {CITY_ROLES.filter((r) => r.slug !== kind.slug).map((r) => (
          <Link key={r.slug} href={cityRoleHref(city.slug, r.slug)} className="rounded-full border border-line px-3 py-1 hover:border-accent">
            {r.name} {remote ? "(remote)" : `in ${city.name}`}
          </Link>
        ))}
        {CITIES.filter((c) => c.slug !== city.slug).map((c) => (
          <Link key={c.slug} href={cityRoleHref(c.slug, kind.slug)} className="rounded-full border border-line px-3 py-1 hover:border-accent">
            {kind.name} {c.slug === "remote" ? "(remote)" : `in ${c.name}`}
          </Link>
        ))}
      </nav>
      <section className="mt-12">
        <h2 className="display text-2xl">Open roles ({roles.length})</h2>
        {roles.length ? (
          <PublicRoleList roles={roles.slice(0, MAX)} city={city.slug} />
        ) : (
          <p className="mt-4 text-ink-2">No open roles of this kind right now. New roles are added every morning.</p>
        )}
        {roles.length > MAX && <p className="mt-2 text-sm text-ink-3">And {roles.length - MAX} more. JobPipe shows them all, scored against your CV.</p>}
      </section>
      {top.length > 0 && (
        <section className="mt-12">
          <h2 className="display text-2xl">Companies hiring {kind.name} roles {where}</h2>
          <ul className="mt-4 flex flex-wrap gap-2 text-sm">
            {topCompanies(roles, 30).map(([c, n]) => (
              <li key={c}>
                <Link href={`/sales-jobs/at/${slugify(c)}`} className="rounded-full border border-line px-3 py-1 hover:border-accent">
                  {c} · {n}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {kind.guide && (
        <p className="mt-8 text-sm text-ink-2">
          Read next:{" "}
          <Link href={kind.guide.href} className="underline decoration-accent underline-offset-4 hover:text-ink">
            {kind.guide.label}
          </Link>
        </p>
      )}
      <section className="mt-12">
        <h2 className="display text-2xl">Questions people ask</h2>
        {faq.map(([q, a]) => (
          <div key={q} className="mt-5">
            <h3 className="font-medium">{q}</h3>
            <p className="mt-1 text-ink-2">{a}</p>
          </div>
        ))}
      </section>
    </RoleLayout>
  );
}
