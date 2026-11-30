import { describe, expect, it } from "vitest";
import { chatSystemPrompt } from "./brain";
import { practising } from "./interviewCoach";

const me = { resume: null, resumes: [], answers: [], tracks: [], location: "Bengaluru", markets: "", jobs: [], prospects: [], focus: null };

describe("chat instructions", () => {
  // 30 Nov: a member saw the chat restate earlier text before answering the question.
  it("tell the AI to answer first and not repeat itself", () => {
    const p = chatSystemPrompt(me);
    expect(p).toContain("Answer their latest question in your first line");
    expect(p).toContain("Never repeat what you already said");
  });

  // 30 Nov: the owner's interview coach guide drives mock interviews and call practice.
  it("add the coach guide only when the member is practising", () => {
    expect(chatSystemPrompt(me)).not.toContain("Progressive mock calls");
    expect(chatSystemPrompt({ ...me, coach: true })).toContain("Progressive mock calls and coachability assessment");
    expect(practising("Run a mock interview with me for this job")).toBe(true);
    expect(practising("Practise a sales call with me: you play the buyer")).toBe(true);
    expect(practising("What should I ask for in pay?")).toBe(false);
  });
});
