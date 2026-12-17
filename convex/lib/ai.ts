"use node";

import { AsyncLocalStorage } from "node:async_hooks";
import Anthropic from "@anthropic-ai/sdk";
import { getAuthUserId } from "@convex-dev/auth/server";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { z } from "zod";
import { env, type ActionCtx } from "../_generated/server";

/** The running action's ctx, set by lib/aiAction.ts, so each AI call can be logged for the cost lines. */
export const aiStore = new AsyncLocalStorage<{ ctx: ActionCtx; userId?: string }>();

type Usage = { input: number; cached: number; stored: number; output: number; searches: number };

function addUsage(sum: Usage, u: Anthropic.Beta.BetaUsage) {
  sum.input += u.input_tokens;
  sum.cached += u.cache_read_input_tokens ?? 0;
  sum.stored += u.cache_creation_input_tokens ?? 0;
  sum.output += u.output_tokens;
  sum.searches += u.server_tool_use?.web_search_requests ?? 0;
}

/** Saves one call's tokens to the AI call log. A failed save never breaks the feature. */
async function logUse(feature: string, model: string, u: Usage) {
  console.log(`AI ${feature} ${model}: ${u.input} in, ${u.cached} cached, ${u.stored} stored, ${u.output} out, ${u.searches} searches`);
  const store = aiStore.getStore();
  if (!store) return;
  const { ctx } = store;
  try {
    const userId = store.userId ?? (await getAuthUserId(ctx).catch(() => null)) ?? undefined;
    await ctx.runMutation(makeFunctionReference<"mutation">("aiUse:log"), { feature, model, ...u, ...(userId ? { userId } : {}) });
  } catch (err) {
    console.error("AI log failed:", String(err).slice(0, 200));
  }
}

/**
 * Which model a task gets, cheapest that does it well. "cheap" (Haiku) copies and tidies text and can't search the web;
 * "standard" (Sonnet) judges and writes, the tailored CV and letter included since 14 Nov; "best" (Opus) is unused unless a task asks for it.
 */
export type Tier = "cheap" | "standard" | "best";

function modelFor(tier: Tier) {
  if (tier === "cheap") return { model: "claude-haiku-5-5", effort: "low" as const, fallback: false };
  if (tier === "standard") return { model: "claude-sonnet-5-5", effort: "medium" as const, fallback: true };
  return { model: env.JOBHUNT_MODEL ?? "claude-opus-5-5", effort: "medium" as const, fallback: true };
}

/**
 * When the AI company can't serve us (our credit ran out, its servers are busy, our key is wrong), people see
 * a plain message instead of "Something went wrong", and the log says the cause so the morning check finds it.
 */
export function aiOutage(err: unknown): ConvexError<string> | null {
  const status = (err as { status?: number })?.status;
  const text = String((err as Error)?.message ?? err);
  const credit = /credit balance is too low/i.test(text);
  if (!credit && status !== 401 && status !== 429 && status !== 529 && !(status && status >= 500)) return null;
  console.error(`AI unavailable (${credit ? "out of credit" : `status ${status}`}):`, text.slice(0, 300));
  return new ConvexError(
    credit || status === 401
      ? "Our AI is paused for a short while and we're fixing it. Please try again in an hour."
      : "The AI is busy right now. Please try again in a few minutes.",
  );
}

/** People read this text as it is, so a failed search must not show up in it. */
const SEARCH_NOTE = "Never mention searching, tools, or a search failing in your answer. If you couldn't confirm something, leave it out or say it's unknown.";

/**
 * Ask Claude for JSON matching `schema`. With `webSearch`, Claude may search the web that many times first.
 * `shared` is text that repeats across calls (like the CV); it goes first and is cached, so repeats cost a tenth.
 */
export async function askJSON<T extends z.ZodType>(opts: { system: string; prompt: string; schema: T; webSearch?: number; tier?: Tier; shared?: string; effort?: "low" | "medium"; feature?: string; openai?: string }): Promise<z.infer<T>> {
  // A GPT model named: ask OpenAI instead. Web search stays on Claude.
  if (opts.openai && !opts.webSearch) return askOpenAI(opts.openai, opts);
  if (!env.ANTHROPIC_API_KEY) {
    throw new ConvexError("The AI tools aren't available right now. Please try again later.");
  }
  const schema = z.toJSONSchema(opts.schema) as Record<string, unknown>;
  delete schema.$schema;

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  // Haiku can't search the web, so a search always runs on Sonnet or better.
  const { model, effort, fallback } = modelFor(opts.webSearch && opts.tier === "cheap" ? "standard" : (opts.tier ?? "standard"));
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: opts.shared
        ? [{ type: "text", text: opts.shared, cache_control: { type: "ephemeral" } }, { type: "text", text: opts.prompt }]
        : opts.prompt,
    },
  ];
  let response: Anthropic.Beta.BetaMessage;
  const used: Usage = { input: 0, cached: 0, stored: 0, output: 0, searches: 0 };
  // A long web search can pause mid-turn; send the paused turn back and the server resumes it.
  for (let turn = 0; ; turn++) {
    response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      // Haiku has no fallback model to hand a declined request to.
      ...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      // System text is the same on every call of a kind, so cache it too.
      system: [{ type: "text", text: opts.webSearch ? `${opts.system}\n${SEARCH_NOTE}` : opts.system, cache_control: { type: "ephemeral" } }],
      output_config: { effort: opts.effort ?? effort, format: { type: "json_schema", schema } },
      ...(opts.webSearch ? { tools: [{ type: "web_search_20260209", name: "web_search", max_uses: opts.webSearch }] } : {}),
      messages,
    }).catch((err: unknown) => {
      throw aiOutage(err) ?? err;
    });
    addUsage(used, response.usage);
    if (response.stop_reason !== "pause_turn" || turn >= 3) break;
    messages.push({ role: "assistant", content: response.content });
  }
  // One line per call in the Convex logs and one row in the AI call log, to see what each feature costs.
  await logUse(opts.feature ?? "other", model, used);
  if (response.stop_reason === "refusal") throw new ConvexError("The AI declined this request. Try rewording the job text.");
  if (response.stop_reason === "max_tokens") throw new ConvexError("The answer was cut off. Try again.");
  if (response.stop_reason === "pause_turn") throw new ConvexError("The web search took too long. Try again.");
  // With web search, the answer is the text after the last search result.
  const lastTool = response.content.findLastIndex((b) => b.type !== "text");
  const text = response.content
    .slice(lastTool + 1)
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("");
  return opts.schema.parse(JSON.parse(text));
}

type OpenAIResponse = {
  status: string;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  usage?: { input_tokens: number; output_tokens: number; input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number } };
};

/**
 * The same ask through OpenAI's GPT (16 Dec 2026, owner: test GPT for scoring, then interviews). Plain fetch, no extra
 * package. OpenAI caches a repeated start of the text on its own, so the shared part goes first.
 */
async function askOpenAI<T extends z.ZodType>(model: string, opts: { system: string; prompt: string; schema: T; shared?: string; effort?: "low" | "medium"; feature?: string }): Promise<z.infer<T>> {
  if (!env.OPENAI_API_KEY) throw new ConvexError("The AI tools aren't available right now. Please try again later.");
  const schema = z.toJSONSchema(opts.schema) as Record<string, unknown>;
  delete schema.$schema;
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      instructions: opts.system,
      input: opts.shared ? `${opts.shared}\n\n${opts.prompt}` : opts.prompt,
      max_output_tokens: 16000,
      reasoning: { effort: opts.effort ?? "medium" },
      text: { format: { type: "json_schema", name: "answer", schema } },
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw aiOutage({ status: res.status, message: text }) ?? new Error(`OpenAI ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = (await res.json()) as OpenAIResponse;
  // OpenAI's input count includes the cached part; split it out so the cost lines price each kind right.
  const cached = data.usage?.input_tokens_details?.cached_tokens ?? 0;
  const stored = data.usage?.input_tokens_details?.cache_write_tokens ?? 0;
  await logUse(opts.feature ?? "other", model, {
    input: Math.max(0, (data.usage?.input_tokens ?? 0) - cached - stored),
    cached,
    stored,
    output: data.usage?.output_tokens ?? 0,
    searches: 0,
  });
  const parts = (data.output ?? []).filter((o) => o.type === "message").flatMap((o) => o.content ?? []);
  if (parts.some((p) => p.type === "refusal")) throw new ConvexError("The AI declined this request. Try rewording the job text.");
  if (data.status === "incomplete") throw new ConvexError("The answer was cut off. Try again.");
  if (data.status !== "completed") throw new Error(`OpenAI status ${data.status}`);
  const text = parts.flatMap((p) => (p.type === "output_text" && p.text ? [p.text] : [])).join("");
  return opts.schema.parse(JSON.parse(text));
}

/**
 * A chat reply, streamed: `onText` gets the full text so far as Claude writes. Claude may search the web.
 * Returns the finished text.
 */
export async function streamChat(opts: {
  system: string;
  messages: { role: "user" | "assistant"; text: string }[];
  onText: (soFar: string) => void;
  /** App actions Claude may take; `runTool` does one and returns a short result for Claude and the reader. */
  tools?: Anthropic.Beta.BetaTool[];
  runTool?: (name: string, input: Record<string, unknown>) => Promise<string>;
}): Promise<string> {
  if (!env.ANTHROPIC_API_KEY) throw new ConvexError("The AI tools aren't available right now. Please try again later.");
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const messages: Anthropic.Beta.BetaMessageParam[] = opts.messages.map((m) => ({ role: m.role, content: m.text }));
  const text = "";
  const used: Usage = { input: 0, cached: 0, stored: 0, output: 0, searches: 0 };
  try {
    return await chatTurns(client, messages, opts, used, text);
  } finally {
    // Logged once per reply, all its turns added up, even if a turn failed part way.
    if (used.input || used.output) await logUse("chat", "claude-sonnet-5-5", used);
  }
}

async function chatTurns(
  client: Anthropic,
  messages: Anthropic.Beta.BetaMessageParam[],
  opts: Parameters<typeof streamChat>[0],
  used: Usage,
  text: string,
): Promise<string> {
  for (let turn = 0; turn < 10; turn++) {
    const stream = client.beta.messages.stream({
      // Sonnet chats well at half Opus's price.
      model: "claude-sonnet-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // The system prompt (CV, roles, jobs) is the same across a conversation, so cache it.
      system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
      // Cache the conversation too: each tool turn and each new message resends everything before it.
      cache_control: { type: "ephemeral" },
      output_config: { effort: "medium" },
      tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 3 }, ...(opts.tools ?? [])],
      messages,
    });
    let lastIndex = -1;
    try {
      for await (const event of stream) {
        if (event.type === "content_block_start" && event.content_block.type === "text") {
          // Separate the text before and after a web search with a paragraph break.
          if (text && lastIndex !== event.index) text += "\n\n";
          lastIndex = event.index;
        }
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          text += event.delta.text;
          opts.onText(text);
        }
      }
    } catch (err) {
      throw aiOutage(err) ?? err;
    }
    const final = await stream.finalMessage();
    addUsage(used, final.usage);
    if (final.stop_reason === "refusal") return text || "I can't help with that one. Try asking it another way.";
    if (final.stop_reason === "tool_use" && opts.runTool) {
      const calls = final.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const call of calls) {
        let content: string;
        let isError = false;
        try {
          content = await opts.runTool(call.name, call.input as Record<string, unknown>);
        } catch (err) {
          content = err instanceof ConvexError ? String(err.data) : "That didn't work.";
          isError = true;
        }
        // Show each action in the reply, so the reader sees what changed in the app.
        text += `${text ? "\n\n" : ""}${isError ? "✗" : "✓"} ${content}`;
        opts.onText(text);
        results.push({ type: "tool_result", tool_use_id: call.id, content, is_error: isError });
      }
      messages.push({ role: "assistant", content: final.content }, { role: "user", content: results });
      continue;
    }
    if (final.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: final.content });
  }
  return text.trim();
}

/**
 * Bulk scoring test (16 Dec 2026, owner: test half-price bulk scoring for the 8am run). The same request askJSON
 * sends, minus web search and the fallback model, which bulk requests can't use. Sent in one bulk request that the
 * AI company answers within the hour, usually, at half price.
 */
export async function sendBulk(asks: { id: string; system: string; prompt: string; schema: z.ZodType; tier?: Tier; shared?: string; effort?: "low" | "medium" }[]) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const requests = asks.map((a) => {
    const schema = z.toJSONSchema(a.schema) as Record<string, unknown>;
    delete schema.$schema;
    const { model, effort } = modelFor(a.tier ?? "standard");
    return {
      custom_id: a.id,
      params: {
        model,
        max_tokens: 16000,
        system: [{ type: "text" as const, text: a.system, cache_control: { type: "ephemeral" as const } }],
        output_config: { effort: a.effort ?? effort, format: { type: "json_schema" as const, schema } },
        messages: [
          {
            role: "user" as const,
            content: a.shared
              ? [{ type: "text" as const, text: a.shared, cache_control: { type: "ephemeral" as const } }, { type: "text" as const, text: a.prompt }]
              : a.prompt,
          },
        ],
      },
    };
  });
  const batch = await client.beta.messages.batches.create({ requests });
  return batch.id;
}

/** A bulk request's state, and once it has ended, each answer's text and tokens by id. With a feature, each answer is logged as a half-price ":bulk" call. */
export async function readBulk(batchId: string, feature?: string) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const batch = await client.beta.messages.batches.retrieve(batchId);
  const answers: { id: string; text?: string; error?: string; usage?: Usage }[] = [];
  if (batch.processing_status === "ended") {
    for await (const r of await client.beta.messages.batches.results(batchId)) {
      if (r.result.type !== "succeeded") {
        answers.push({ id: r.custom_id, error: r.result.type });
        continue;
      }
      const used: Usage = { input: 0, cached: 0, stored: 0, output: 0, searches: 0 };
      addUsage(used, r.result.message.usage);
      if (feature) await logUse(feature, `${r.result.message.model}:bulk`, used);
      const text = r.result.message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      answers.push({ id: r.custom_id, text, usage: used });
    }
  }
  return { status: batch.processing_status, counts: batch.request_counts, createdAt: batch.created_at, endedAt: batch.ended_at, answers };
}

/** Stops a bulk request; answers already written are still charged. */
export async function cancelBulk(batchId: string) {
  await new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }).beta.messages.batches.cancel(batchId);
}
