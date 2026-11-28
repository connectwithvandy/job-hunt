import { findJobs } from "@/lib/jobsFeed";

// Open sales roles as JSON, described at /openapi.json (28 Nov 2026). The search itself is in lib/jobsFeed.ts.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const answer = await findJobs({ role: q.get("role") ?? "", city: q.get("city") ?? "", company: q.get("company") ?? "" });
  return Response.json(answer, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=21600", "X-Robots-Tag": "noindex" } });
}
