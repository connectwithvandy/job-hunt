/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

test("Paid counts a real payment only, not free days or a partner place (7 Dec)", async () => {
  vi.stubEnv("OWNER_EMAILS", "owner@example.com");
  // Member emails off example.com: that domain counts as a test account and is left out.
  const t = convexTest(schema, modules);
  const now = Date.now();
  const later = now + 30 * 86_400_000;
  const owner = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { email: "owner@example.com" });
    const payer = await ctx.db.insert("users", {});
    const freeDays = await ctx.db.insert("users", {});
    const partner = await ctx.db.insert("users", {});
    const ended = await ctx.db.insert("users", {});
    await ctx.db.insert("access", { userId: payer, email: "payer@mail.in", name: "Payer", approved: true, paidUntil: later });
    await ctx.db.insert("payments", { userId: payer, orderId: "o1", plan: "pass", amount: 99900, founding: true, status: "paid", paidAt: now, until: later });
    // 5 free days for a LinkedIn post: paidUntil is set, but no payment.
    await ctx.db.insert("access", { userId: freeDays, email: "post@mail.in", name: "Post", approved: true, paidUntil: now + 5 * 86_400_000 });
    await ctx.db.insert("access", { userId: partner, email: "partner@mail.in", name: "Partner", approved: true, paidUntil: later, partner: { name: "SaasPire", url: "https://saaspire.co", from: now, until: later } });
    // Paid once, period over.
    await ctx.db.insert("access", { userId: ended, email: "ended@mail.in", name: "Ended", approved: true, paidUntil: now - 1 });
    await ctx.db.insert("payments", { userId: ended, orderId: "o2", plan: "month", amount: 49900, founding: true, status: "paid", paidAt: now - 40 * 86_400_000 });
    return owner;
  });
  const { steps } = await t.query(internal.stats.funnelData, { userId: owner, now });
  expect(steps.find((s) => s.step === "Paid")?.people).toBe(1);
  vi.unstubAllEnvs();
});
