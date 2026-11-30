import { expect, it } from "vitest";
import { zeptoBody } from "./email";

it("builds ZeptoMail's send-mail body from an app email", () => {
  expect(zeptoBody({ to: "asha@acme.com", subject: "Hi", text: "plain", html: "<p>hi</p>", bcc: "me@jobpipe.in", headers: { "List-Unsubscribe": "<https://x>" } })).toEqual({
    from: { address: "vandana@jobpipe.in", name: "Vandy from JobPipe" },
    to: [{ email_address: { address: "asha@acme.com" } }],
    reply_to: [{ address: "vandana@jobpipe.in" }],
    subject: "Hi",
    textbody: "plain",
    htmlbody: "<p>hi</p>",
    bcc: [{ email_address: { address: "me@jobpipe.in" } }],
    mime_headers: { "List-Unsubscribe": "<https://x>" },
  });
  expect(zeptoBody({ to: "a@b.com", subject: "s", text: "t" })).not.toHaveProperty("htmlbody");
});
