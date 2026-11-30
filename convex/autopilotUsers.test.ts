/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

// 30 Nov: people away 14+ days were skipped even with partner time; only paid ones were kept.
test("morning search: away 14+ days is skipped unless paid or on a partner deal", async () => {
  vi.useFakeTimers();
  const NOW = Date.UTC(2026, 10, 30, 2);
  vi.setSystemTime(NOW);
  const t = convexTest(schema, modules);
  const away = NOW - 20 * 86_400_000;
  const ids = await t.run(async (ctx) => {
    const make = async (email: string, extra: Record<string, unknown>) => {
      const u = await ctx.db.insert("users", { email });
      await ctx.db.insert("access", { userId: u, email, approved: true, ...extra } as never);
      await ctx.db.insert("profiles", { userId: u, location: "India", onboarded: true, autopilot: true, contactsCount: 0, lastSeenAt: away } as never);
      return u;
    };
    return {
      free: await make("free@example.com", {}),
      paid: await make("paid@example.com", { paidUntil: NOW + 86_400_000 }),
      partner: await make("partner@example.com", { partner: { name: "SaasPire", url: "https://saaspire.co", from: away, until: NOW + 86_400_000 } }),
    };
  });
  const out = await t.query(internal.users.autopilotUsers, {});
  expect(out).not.toContain(ids.free);
  expect(out).toContain(ids.paid);
  expect(out).toContain(ids.partner);
  vi.useRealTimers();
});
