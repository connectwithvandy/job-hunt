import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { COMPARE_UPDATED, ROWS, TOOLS, compareHref } from "@/lib/compareTools";
import { LEGAL } from "@/lib/legal";
import { jsonLdGraph } from "@/lib/marketing";
import { RoleLayout } from "../../sales-jobs/RoleLayout";

// One page per comparison ("JobPipe vs Teal"), the question people type into Google and AI tools (17 Dec 2026).
// Same honest rule as /compare: what the other tool is best known for, no prices or feature lists that change often.
export const dynamicParams = false;
export const generateStaticParams = () => TOOLS.map((t) => ({ tool: `jobpipe-vs-${t.slug}` }));

const find = async (params: Promise<{ tool: string }>) => {
  const { tool } = await params;
  return TOOLS.find((t) => `jobpipe-vs-${t.slug}` === tool) ?? null;
};

export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }): Promise<Metadata> {
  const t = await find(params);
  if (!t) return {};
  return {
    title: { absolute: `JobPipe vs ${t.name}: Which Is Better for GTM Jobs?` },
    description: `How JobPipe and ${t.name} differ for sales and GTM job seekers, and when to use each. An honest comparison, no prices.`,
    alternates: { canonical: compareHref(t.slug) },
  };
}

export default async function CompareTool({ params }: { params: Promise<{ tool: string }> }) {
  const t = await find(params);
  if (!t) notFound();
  const faq: [string, string][] = [
    [`What is the difference between JobPipe and ${t.name}?`, `${t.name} is best known for this: ${t.bestFor} ${t.vsJobPipe}`],
    [`When should I use ${t.name} instead of JobPipe?`, `Use ${t.name} when: ${t.useThem.charAt(0).toLowerCase()}${t.useThem.slice(1)}`],
    [`When is JobPipe the better pick?`, `Use JobPipe when: ${t.useJobPipe.charAt(0).toLowerCase()}${t.useJobPipe.slice(1)}`],
    ["Does JobPipe apply to jobs for me?", "No. JobPipe finds and scores jobs and prepares your CV, cover letter and referral note, but you send the application yourself. Sales hiring managers expect a person."],
  ];
  const url = `${LEGAL.site}${compareHref(t.slug)}`;
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: `JobPipe vs ${t.name}`,
      dateModified: COMPARE_UPDATED,
      author: { "@type": "Person", name: LEGAL.owner, url: `${LEGAL.site}/about`, sameAs: [LEGAL.founderLinkedIn] },
      publisher: { "@type": "Organization", name: LEGAL.product, url: LEGAL.site },
      mainEntityOfPage: url,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: LEGAL.product, item: LEGAL.site },
        { "@type": "ListItem", position: 2, name: "Compare", item: `${LEGAL.site}/compare` },
        { "@type": "ListItem", position: 3, name: `JobPipe vs ${t.name}`, item: url },
      ],
    },
  ];
  return (
    <RoleLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdGraph(jsonLd)) }} />
      <p className="label text-accent">
        <Link href="/compare" className="hover:text-ink">
          Compare
        </Link>
      </p>
      <h1 className="display mt-3 text-4xl leading-tight md:text-5xl">JobPipe vs {t.name}</h1>
      <p className="mt-3 text-sm text-ink-3">
        By{" "}
        <Link href="/about" className="underline decoration-accent underline-offset-4 hover:text-ink">
          {LEGAL.owner}
        </Link>{" "}
        · Updated {new Date(COMPARE_UPDATED).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
      </p>
      <p className="mt-5 text-lg text-ink-2">
        JobPipe is a job search tool for sales and GTM people: it finds jobs every morning, scores each one against your CV, tailors your CV and helps you prepare for the interview. Here is
        how it differs from {t.name}, and when each is the better pick.
      </p>

      <h2 className="display mt-12 text-2xl">The short answer</h2>
      <p className="mt-3 text-ink-2">
        <span className="text-ink">{t.name} is best known for:</span> {t.bestFor}
      </p>
      <p className="mt-2 text-ink-2">
        <span className="text-ink">How JobPipe differs:</span> {t.vsJobPipe}
      </p>

      <h2 className="display mt-12 text-2xl">Which one to use</h2>
      <dl className="mt-4 divide-y divide-line border-y border-line">
        <div className="grid gap-1 py-3 sm:grid-cols-[1fr_2fr] sm:gap-4">
          <dt className="font-medium">Use {t.name} when</dt>
          <dd className="text-ink-2">{t.useThem}</dd>
        </div>
        <div className="grid gap-1 py-3 sm:grid-cols-[1fr_2fr] sm:gap-4">
          <dt className="font-medium">Use JobPipe when</dt>
          <dd className="text-ink-2">{t.useJobPipe}</dd>
        </div>
      </dl>

      <h2 className="display mt-12 text-2xl">What JobPipe does</h2>
      <dl className="mt-4 divide-y divide-line border-y border-line">
        {ROWS.map(([k, v]) => (
          <div key={k} className="grid gap-1 py-3 sm:grid-cols-[1fr_1.2fr] sm:gap-4">
            <dt className="font-medium">{k}</dt>
            <dd className="text-ink-2">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6">
        <Link href="/" className="btn btn-primary">
          Upload your CV, see your matches
        </Link>
      </div>

      <h2 className="display mt-12 text-2xl">Questions people ask</h2>
      <div className="mt-4 space-y-6">
        {faq.map(([q, a]) => (
          <div key={q}>
            <h3 className="font-medium">{q}</h3>
            <p className="mt-1 text-ink-2">{a}</p>
          </div>
        ))}
      </div>

      <h2 className="display mt-12 text-2xl">Other comparisons</h2>
      <ul className="mt-4 flex flex-wrap gap-2 text-sm">
        {TOOLS.filter((o) => o.slug !== t.slug).map((o) => (
          <li key={o.slug}>
            <Link href={compareHref(o.slug)} className="rounded-full border border-line px-3 py-1 hover:border-accent">
              JobPipe vs {o.name}
            </Link>
          </li>
        ))}
      </ul>
    </RoleLayout>
  );
}
