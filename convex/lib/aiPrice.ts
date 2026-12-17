// What an AI call costs, from its token counts. An estimate: prices are list prices in US dollars per million tokens,
// and the exact bill (with any discounts) is in COSTS, read from the AI company's own report.

type Price = { input: number; output: number; cached: number; stored: number };

const PRICES: Record<string, Price> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cached: 0.01, stored: 0.125 },
  "claude-sonnet-5-5": { input: 2, output: 10, cached: 0.1, stored: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cached: 0.2, stored: 5 },
  // OpenAI list prices, 16 Dec 2026. OpenAI charges no extra to store a cached prefix, so stored is the input price.
  "gpt-6.2-sol": { input: 2, output: 10, cached: 0.1, stored: 2 },
  "gpt-6.1-terra": { input: 1, output: 5, cached: 0.05, stored: 1 },
  "gpt-6-luna": { input: 0.1, output: 0.5, cached: 0.01, stored: 0.1 },
};

/** Each web search costs about a cent on top of its tokens. */
const SEARCH_USD = 0.01;

export type AiUseRow = { feature: string; model: string; input: number; cached: number; stored: number; output: number; searches: number };

/** Dollars for one call. A model not in the table is priced like Opus, so a new model never looks free. A ":bulk" model is half price. */
export function callCost(r: Omit<AiUseRow, "feature">): number {
  const bulk = r.model.endsWith(":bulk");
  const p = PRICES[r.model.replace(/:bulk$/, "")] ?? PRICES["claude-opus-5-5"];
  return ((r.input * p.input + r.output * p.output + r.cached * p.cached + r.stored * p.stored) / 1e6) * (bulk ? 0.5 : 1) + r.searches * SEARCH_USD;
}

/** Calls and dollars per feature, most expensive first. */
export function costByFeature(rows: AiUseRow[]) {
  const by = new Map<string, { feature: string; calls: number; usd: number }>();
  for (const r of rows) {
    const f = by.get(r.feature) ?? { feature: r.feature, calls: 0, usd: 0 };
    f.calls++;
    f.usd += callCost(r);
    by.set(r.feature, f);
  }
  return [...by.values()].sort((a, b) => b.usd - a.usd);
}

/** The AI COST block: total, then the top features, in dollars and rupees. */
export function aiCostLines(rows: AiUseRow[], inrPerUsd: number, top = 8): string {
  const list = costByFeature(rows);
  const total = list.reduce((n, f) => n + f.usd, 0);
  const money = (usd: number) => `$${usd.toFixed(2)} (₹${Math.round(usd * inrPerUsd)})`;
  if (!list.length) return "AI cost by feature (estimate): no AI calls logged.";
  const rest = list.slice(top);
  return [
    `AI cost by feature (estimate): ${money(total)} for ${rows.length} calls`,
    ...list.slice(0, top).map((f) => `- ${f.feature}: ${money(f.usd)}, ${f.calls} calls`),
    ...(rest.length ? [`- ${rest.length} other features: ${money(rest.reduce((n, f) => n + f.usd, 0))}`] : []),
  ].join("\n");
}
