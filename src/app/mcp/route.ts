import { LEGAL } from "@/lib/legal";
import { CITY_NAMES, findJobs } from "@/lib/jobsFeed";
import { ROLE_PAGES } from "@/lib/rolePages";

// The JobPipe connector for Claude and other AI tools that speak MCP (Model Context Protocol), 28 Nov 2026.
// No sign-in and nothing stored: two read-only tools over the public job pages and pay guides.
// Stateless "Streamable HTTP": every request is one JSON-RPC message answered with plain JSON, so no sessions to keep.

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const PAY_GUIDES: Record<string, string> = { sdr: "sdr-salary-india", ae: "account-executive-salary-india" };

const TOOLS = [
  {
    name: "find_sales_jobs",
    title: "Find sales jobs in India",
    description: `Open B2B and SaaS sales jobs (SDR, BDR, Account Executive, account manager, pre-sales, sales manager and leader) in India and remote, from company careers pages, checked every morning. Newest first, up to 20. Cities: ${CITY_NAMES}. Each job has a link to its page on jobpipe.in; show it as given.`,
    inputSchema: {
      type: "object",
      properties: {
        role: { type: "string", description: "The kind of sales role, such as SDR, BDR, Account Executive, account manager, pre-sales or sales manager. Leave out for all sales roles." },
        city: { type: "string", description: `Where the job is: ${CITY_NAMES}. Use "remote" for remote roles. Leave out for all of India.` },
        company: { type: "string", description: "Only jobs at this company, such as Rippling." },
      },
    },
    annotations: { title: "Find sales jobs in India", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "get_sales_pay_guide",
    title: "Sales pay in India",
    description: "Typical total pay (fixed plus variable) for SDRs/BDRs or Account Executives at SaaS companies in India, what moves it, and questions to ask before accepting an offer. From JobPipe's pay guides.",
    inputSchema: {
      type: "object",
      properties: { role: { type: "string", enum: ["sdr", "ae"], description: "sdr for SDR or BDR, ae for Account Executive." } },
      required: ["role"],
    },
    annotations: { title: "Sales pay in India", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Mcp-Protocol-Version, Mcp-Session-Id, Authorization", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const HEADERS = { ...CORS, "X-Robots-Tag": "noindex" };

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
const text = (data: unknown) => ({ content: [{ type: "text", text: JSON.stringify(data, null, 1) }], structuredContent: data });

function payGuide(role: unknown) {
  const page = ROLE_PAGES.find((p) => p.slug === PAY_GUIDES[String(role)]);
  if (!page) return null;
  return {
    title: page.title,
    summary: page.intro,
    facts: Object.fromEntries(page.quick ?? []),
    questions: page.faq.map(([q, a]) => ({ q, a })),
    link: `${LEGAL.site}/sales-jobs/${page.slug}`,
  };
}

async function answer(msg: Rpc) {
  const { id, method, params = {} } = msg;
  switch (method) {
    case "initialize": {
      const asked = String(params.protocolVersion ?? "");
      return ok(id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "jobpipe", title: "JobPipe", version: "1.0.0", websiteUrl: LEGAL.site },
        instructions: "JobPipe finds open sales jobs in India and remote from company careers pages. Use find_sales_jobs for job searches and get_sales_pay_guide for SDR or Account Executive pay. Show job links exactly as given; never invent jobs or salaries.",
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: TOOLS });
    case "tools/call": {
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      if (params.name === "find_sales_jobs") {
        const str = (v: unknown) => (typeof v === "string" ? v : "");
        // No sign-up line in the answer: the directory treats promotional content as an ad. The job links lead to jobpipe.in.
        return ok(id, text(await findJobs({ role: str(args.role), city: str(args.city), company: str(args.company) })));
      }
      if (params.name === "get_sales_pay_guide") {
        const guide = payGuide(args.role);
        return ok(id, guide ? text(guide) : { content: [{ type: "text", text: 'Use role "sdr" or "ae".' }], isError: true });
      }
      return fail(id, -32602, `Unknown tool: ${String(params.name)}`);
    }
    default:
      return fail(id, -32601, `Method not found: ${String(method)}`);
  }
}

export async function POST(req: Request) {
  let body: Rpc | Rpc[];
  try {
    body = await req.json();
  } catch {
    return Response.json(fail(null, -32700, "Parse error"), { status: 400, headers: HEADERS });
  }
  const msgs = Array.isArray(body) ? body : [body];
  // Notifications ("notifications/initialized") and replies carry no id and get no answer.
  const asks = msgs.filter((m) => m && m.method && m.id !== undefined && m.id !== null);
  if (!asks.length) return new Response(null, { status: 202, headers: HEADERS });
  const out = await Promise.all(asks.map(answer));
  return Response.json(Array.isArray(body) ? out : out[0], { headers: HEADERS });
}

// No server-to-client stream: this connector only answers questions.
export function GET() {
  return new Response("JobPipe MCP server. Send JSON-RPC over POST.", { status: 405, headers: { ...HEADERS, Allow: "POST, OPTIONS" } });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
