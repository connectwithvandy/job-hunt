import { expect, test } from "vitest";
import { setupHelpEmail } from "./lib/email";

test("setup help email is Gmail only since the LinkedIn upload went (1 Dec 2026)", () => {
  for (const kind of ["both", "gmail", "linkedin"] as const) {
    const mail = setupHelpEmail({ name: "ganesh more", kind });
    expect(mail.text).toMatch(/^Hi Ganesh,/);
    expect(mail.text).toContain("Connect Gmail");
    expect(mail.text).toContain("Go to JobPipe (unsafe)");
    expect(mail.text).not.toContain("LinkedIn connections");
    expect(mail.subject).toBe("One quick setup: connect your Gmail to JobPipe");
  }
});
