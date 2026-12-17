import { cachedQuery } from "@/lib/guideRoles";
import type { HiringIndex } from "../../../../convex/lib/hiringIndex";

// The homepage's proof line (17 Dec 2026): open roles and companies hiring, from the weekly hiring index snapshot.
// Read through the 6-hour cache, so visitors add no Convex reads beyond a few a day.
export const revalidate = 21600;

export async function GET() {
  const latest = await cachedQuery<{ data: string } | null>("hiringIndex:latest", {}).catch(() => null);
  if (!latest) return Response.json(null);
  const { open, companies } = (JSON.parse(latest.data) as HiringIndex).totals;
  return Response.json({ open, companies }, { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400", "X-Robots-Tag": "noindex" } });
}
