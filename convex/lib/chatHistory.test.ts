import { describe, expect, test } from "vitest";
import { planHistory } from "./chatHistory";

const chat = (n: number) => Array.from({ length: n }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", text: `m${i}` }));

describe("chat history sent to the AI (4 Dec)", () => {
  test("short chats go whole", () => {
    const p = planHistory(chat(12), {}, false);
    expect(p).toEqual({ kind: "plain", history: chat(12) });
  });
  test("mock interviews keep the last 30, never a summary", () => {
    const p = planHistory(chat(50), { summary: "s", summaryUpTo: 30 }, true);
    expect(p.kind).toBe("plain");
    expect(p.history).toHaveLength(30);
  });
  test("past 20 with no summary: fold all but the last 10", () => {
    const p = planHistory(chat(22), {}, false);
    expect(p).toMatchObject({ kind: "refresh", previous: null, upTo: 12 });
    if (p.kind !== "refresh") throw new Error();
    expect(p.fold).toHaveLength(12);
    expect(p.history.map((m) => m.text)).toEqual(chat(22).slice(12).map((m) => m.text));
  });
  test("a fresh summary is reused until 20 new messages pile up", () => {
    expect(planHistory(chat(30), { summary: "s", summaryUpTo: 12 }, false)).toMatchObject({ kind: "summary", summary: "s" });
    expect(planHistory(chat(30), { summary: "s", summaryUpTo: 12 }, false).history).toHaveLength(18);
    const p = planHistory(chat(33), { summary: "s", summaryUpTo: 12 }, false);
    expect(p).toMatchObject({ kind: "refresh", previous: "s", upTo: 23 });
    if (p.kind === "refresh") expect(p.fold.map((m) => m.text)).toEqual(chat(33).slice(12, 23).map((m) => m.text));
  });
});
