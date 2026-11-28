import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { jsonLdGraph } from "@/lib/marketing";
import { CITY_NAMES } from "@/lib/jobsFeed";
import { RoleLayout } from "../sales-jobs/RoleLayout";

// How to add the JobPipe connector (src/app/mcp/route.ts) to Claude, and what it does (28 Nov 2026).
// Also the documentation page for Anthropic's connectors directory listing.

const URL_MCP = `${LEGAL.site}/mcp`;

const STEPS = [
  "In Claude, open Settings, then Connectors.",
  "Choose Add custom connector.",
  `Name it JobPipe and paste ${URL_MCP} as the URL.`,
  "Under Authentication, choose No sign-in, then Add.",
  "In a new chat, ask for sales jobs, for example: SDR jobs in Bengaluru.",
];

const TOOLS: [string, string][] = [
  ["Find sales jobs (find_sales_jobs)", `Open B2B and SaaS sales jobs in India and remote, newest first, up to 20 at a time. Ask by role (SDR, BDR, Account Executive, account manager, pre-sales, sales manager), by city (${CITY_NAMES}) or by company. Each job links to its page on jobpipe.in.`],
  ["Sales pay in India (get_sales_pay_guide)", "Typical total pay for SDRs/BDRs or Account Executives at SaaS companies in India, what moves it up or down, and questions to ask before you accept an offer."],
];

const PROMPTS = ["SDR jobs in Bengaluru", "Remote Account Executive jobs for India", "Who is hiring pre-sales in Hyderabad?", "Sales jobs at Rippling", "What does an SDR earn in India?"];

const FAQ: [string, string][] = [
  ["Does the JobPipe connector cost anything?", "No. It is free and needs no JobPipe account. Scoring jobs against your CV and tailoring your CV happen in the JobPipe app, which has a free plan."],
  ["What does the connector see?", "Only the search Claude sends it: a role, a city or a company. It does not receive your name, email, CV or conversation, and JobPipe does not store the searches."],
  ["Can it apply to jobs or change anything?", "No. Both tools only read public job listings and pay guides. Nothing is written, sent or applied for."],
  ["Where do the jobs come from?", "From companies' own careers pages, checked every morning. Roles that close drop off the same day."],
  ["Does it work in ChatGPT or other AI tools?", `Any tool that supports MCP connectors can use ${URL_MCP}. There is also a plain JSON feed described at ${LEGAL.site}/openapi.json.`],
];

export const metadata: Metadata = {
  title: "Use JobPipe in Claude: Find Sales Jobs in India by Chat",
  description: "Add the free JobPipe connector to Claude and ask for SDR, Account Executive and sales leader jobs in India and remote, plus SDR and AE pay guides.",
  alternates: { canonical: "/claude" },
};

export default function ClaudePage() {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: "Add the JobPipe connector to Claude",
      step: STEPS.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ];
  return (
    <RoleLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdGraph(jsonLd)) }} />
      <p className="label text-accent">Connector</p>
      <h1 className="display mt-3 text-4xl leading-tight md:text-5xl">Use JobPipe in Claude</h1>
      <p className="mt-5 text-lg text-ink-2">
        Ask Claude for sales jobs and get today&apos;s open roles from company careers pages, with a link to each. Free, read-only, and no sign-in.
      </p>
      <div className="mt-6 rounded border border-line p-4 font-mono text-sm">{URL_MCP}</div>

      <h2 className="display mt-12 text-2xl">Add it in one minute</h2>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-ink-2">
        {STEPS.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>

      <h2 className="display mt-12 text-2xl">What you can ask</h2>
      <ul className="mt-4 flex flex-wrap gap-2 text-sm">
        {PROMPTS.map((p) => (
          <li key={p} className="rounded-full border border-line px-3 py-1 text-ink-2">
            {p}
          </li>
        ))}
      </ul>

      <h2 className="display mt-12 text-2xl">Tools</h2>
      <div className="mt-4 space-y-5">
        {TOOLS.map(([name, what]) => (
          <div key={name} className="border-l-2 border-accent pl-4">
            <h3 className="font-medium">{name}</h3>
            <p className="mt-1 text-ink-2">{what}</p>
          </div>
        ))}
      </div>

      <h2 className="display mt-12 text-2xl">Questions</h2>
      <div className="mt-4 space-y-6">
        {FAQ.map(([q, a]) => (
          <div key={q}>
            <h3 className="font-medium">{q}</h3>
            <p className="mt-1 text-ink-2">{a}</p>
          </div>
        ))}
      </div>

      <p className="mt-12 text-sm text-ink-2">
        Privacy:{" "}
        <Link href="/privacy" className="underline decoration-accent underline-offset-4 hover:text-ink">
          JobPipe privacy policy
        </Link>
        . Help: {LEGAL.email}.
      </p>
    </RoleLayout>
  );
}
