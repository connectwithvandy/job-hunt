import type { Doc } from "../_generated/dataModel";

/** The best-scored job still untouched (not tailored, not closed), for emails that show one strong match. */
export function bestOf(jobs: Doc<"jobs">[]) {
  let best: { job: Doc<"jobs">; score: number; reason: string } | undefined;
  for (const j of jobs) {
    if (j.status !== "new" || j.hasPack || j.pack || j.liveCheck?.state === "closed") continue;
    const s = [...(j.scores ?? [])].sort((x, y) => y.score - x.score)[0];
    if (s && (!best || s.score > best.score)) best = { job: j, score: s.score, reason: s.reason.split(/(?<=\.)\s/)[0] };
  }
  return best && { id: best.job._id as string, title: best.job.title, company: best.job.company, score: best.score, reason: best.reason };
}
