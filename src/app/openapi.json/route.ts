import { CITIES } from "../../../convex/lib/publicRole";
import { LEGAL } from "@/lib/legal";

// The description AI tools read to call /api/jobs: the JobPipe GPT's action is set up from this URL.
export const dynamic = "force-static";

export function GET() {
  return Response.json({
    openapi: "3.1.0",
    info: {
      title: "JobPipe sales jobs",
      version: "1.0.0",
      description: "Open B2B and SaaS sales roles (SDR, BDR, Account Executive, account manager, sales leader) in India and remote, from company careers pages, checked every morning.",
    },
    servers: [{ url: LEGAL.site }],
    paths: {
      "/api/jobs": {
        get: {
          operationId: "findSalesJobs",
          summary: "Find open sales jobs in India and remote, newest first (up to 20).",
          parameters: [
            { name: "role", in: "query", required: false, description: "The kind of sales role, such as SDR, BDR, Account Executive, account manager, sales manager or pre-sales.", schema: { type: "string" } },
            { name: "city", in: "query", required: false, description: `Where the job is: ${CITIES.map((c) => c.name).join(", ")}. Use "remote" for remote roles. Leave out for all of India.`, schema: { type: "string" } },
            { name: "company", in: "query", required: false, description: "Only jobs at this company, such as Rippling or Salesforce.", schema: { type: "string" } },
          ],
          responses: {
            "200": {
              description: "Matching jobs. Each link opens the job on jobpipe.in.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      total: { type: "integer", description: "How many jobs match in all" },
                      jobs: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            title: { type: "string" },
                            company: { type: "string" },
                            place: { type: "string" },
                            type: { type: "string" },
                            posted: { type: ["string", "null"], description: "Date posted, YYYY-MM-DD" },
                            link: { type: "string" },
                          },
                        },
                      },
                      more: { type: "string", description: "A page listing more of these jobs" },
                      note: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
}
