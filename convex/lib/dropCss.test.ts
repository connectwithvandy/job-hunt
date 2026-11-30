import { describe, expect, it } from "vitest";
import { dropCss } from "./inbox";

describe("dropCss", () => {
  it("removes the style rules a designed email left in its text", () => {
    const stored =
      "#outlook a { padding:0; } body { margin:0;padding:0;-webkit-text-size-adjust:100%; } table, td { border-collapse:collapse; } " +
      "96 .mj-outlook-group-fix { width:100% !important; } @import url(https://fonts.googleapis.com/css2?family=Arvo); " +
      "@media only screen and (max-width:600px){ .mj-column-per-100-0 { width:unset !important; display:block !important; }} " +
      ".emphasis { color:#a33600;font-weight:700; } Hi Vandana, Get excited — it’s almost time for your interview!";
    expect(dropCss(stored)).toBe("Hi Vandana, Get excited — it’s almost time for your interview!");
  });
  it("leaves a normal email alone", () => {
    const text = "Hi Asha, thanks for applying. Are you free Tuesday at 3pm? Best, Ravi";
    expect(dropCss(text)).toBe(text);
  });
});
