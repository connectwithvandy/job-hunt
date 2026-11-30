import { describe, expect, it } from "vitest";
import { chatSystemPrompt } from "./brain";

const me = { resume: null, resumes: [], answers: [], tracks: [], location: "Bengaluru", markets: "", jobs: [], prospects: [], focus: null };

describe("chat instructions", () => {
  // 30 Nov: a member saw the chat restate earlier text before answering the question.
  it("tell the AI to answer first and not repeat itself", () => {
    const p = chatSystemPrompt(me);
    expect(p).toContain("Answer their latest question in your first line");
    expect(p).toContain("Never repeat what you already said");
  });
});
