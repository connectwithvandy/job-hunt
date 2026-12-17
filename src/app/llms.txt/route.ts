import { LEGAL } from "@/lib/legal";
import { DEFINITION, FAQ, STEPS } from "@/lib/marketing";
import { ROLE_PAGES } from "@/lib/rolePages";
import { CITIES } from "../../../convex/lib/publicRole";
import { CITY_ROLES, cityRoleHref } from "@/lib/cityRoles";
import { TOOLS, compareHref } from "@/lib/compareTools";

// A plain-text summary for AI tools (the llms.txt convention), built from the same words as the landing page.
export const dynamic = "force-static";

export function GET() {
  const body = `# ${LEGAL.product}

> ${DEFINITION}

## How it works
${STEPS.map((s, i) => `${i + 1}. ${s}`).join("\n")}

## FAQ
${FAQ.map(([q, a]) => `### ${q}\n${a}`).join("\n\n")}

## Pages
- [Home](${LEGAL.site}/)
- [Free CV checker and review for sales and GTM jobs](${LEGAL.site}/cv-review)
${ROLE_PAGES.map((r) => `- [${r.title}](${LEGAL.site}/sales-jobs/${r.slug})`).join("\n")}
- [All open sales and GTM jobs](${LEGAL.site}/sales-jobs)
${CITIES.map((c) => `- [${c.slug === "remote" ? "Remote sales jobs for India" : `Sales jobs in ${c.name}`}](${LEGAL.site}/sales-jobs/in/${c.slug})`).join("\n")}
${CITIES.flatMap((c) => CITY_ROLES.map((r) => `- [${c.slug === "remote" ? `Remote ${r.name} jobs for India` : `${r.name} jobs in ${c.name}`}](${LEGAL.site}${cityRoleHref(c.slug, r.slug)})`)).join("\n")}
- [India Sales Hiring Index: who is hiring sales people this week](${LEGAL.site}/sales-jobs/india-sales-hiring-index)
- [Sales OTE calculator](${LEGAL.site}/tools/ote-calculator)
- [JobPipe compared with other job search tools](${LEGAL.site}/compare)
${TOOLS.map((t) => `- [JobPipe vs ${t.name}](${LEGAL.site}${compareHref(t.slug)})`).join("\n")}
- [About the founder](${LEGAL.site}/about)
- [Pricing](${LEGAL.site}/pricing)
- [Privacy policy](${LEGAL.site}/privacy)
- [Terms](${LEGAL.site}/terms)
- [Contact](${LEGAL.site}/contact): ${LEGAL.email}
- [Use JobPipe in Claude (MCP connector: ${LEGAL.site}/mcp)](${LEGAL.site}/claude)
- [JobPipe on LinkedIn](${LEGAL.linkedin})
- [Source code](https://github.com/connectwithvandy/job-hunt)
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
