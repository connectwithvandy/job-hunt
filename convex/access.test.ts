/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

async function joiner(extra: { rejected?: boolean } = {}) {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  const userId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("users", { email: "new@example.com" });
    await ctx.db.insert("access", { userId: id, email: "new@example.com", approved: false, ...extra });
    return id;
  });
  const as = t.withIdentity({ subject: `${userId}|session` });
  const row = () => t.run(async (ctx) => await ctx.db.query("access").first());
  return { t, userId, as, row };
}

test("picking a sales role lets you in straight away, with the trial starting now", async () => {
  const { as, row } = await joiner();
  const letIn = await as.mutation(api.access.describe, { name: "Priya", linkedin: "", role: "SDR / BDR" });
  expect(letIn).toBe(true);
  const r = await row();
  expect(r?.approved).toBe(true);
  expect(r?.decidedAt).toBeTypeOf("number");
  expect(r?.role).toBe("SDR / BDR");
});

test("picking Other waits for the owner", async () => {
  const { as, row } = await joiner();
  expect(await as.mutation(api.access.describe, { name: "Sam", linkedin: "linkedin.com/in/sam", role: "Other" })).toBe(false);
  expect((await row())?.approved).toBe(false);
});

test("the role is required", async () => {
  const { as } = await joiner();
  await expect(as.mutation(api.access.describe, { name: "Sam", linkedin: "", role: " " })).rejects.toThrow("Pick the role");
});

test("someone the owner turned down is not let in by picking a sales role", async () => {
  const { as, row } = await joiner({ rejected: true });
  expect(await as.mutation(api.access.describe, { name: "Sam", linkedin: "", role: "Account Executive" })).toBe(false);
  expect((await row())?.approved).toBe(false);
});

test("the owner can add and clear paid time, and nobody else can", async () => {
  process.env.OWNER_EMAILS = "owner@example.com";
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  const { owner, accessId, tester } = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { email: "owner@example.com" });
    const tester = await ctx.db.insert("users", { email: "new@example.com" });
    const accessId = await ctx.db.insert("access", { userId: tester, email: "new@example.com", approved: true });
    return { owner, accessId, tester };
  });
  await expect(t.withIdentity({ subject: `${tester}|s` }).mutation(api.access.addPaidTime, { accessId })).rejects.toThrow("Only the owner");
  await expect(t.withIdentity({ subject: `${tester}|s` }).mutation(api.access.clearPaidTime, { accessId })).rejects.toThrow("Only the owner");
  const as = t.withIdentity({ subject: `${owner}|s` });
  const first = await as.mutation(api.access.addPaidTime, { accessId });
  expect(first).toBeGreaterThan(Date.now() + 89 * 86_400_000);
  // A second click adds on, so nobody loses days.
  expect(await as.mutation(api.access.addPaidTime, { accessId })).toBeGreaterThan(first + 89 * 86_400_000);
  await as.mutation(api.access.clearPaidTime, { accessId });
  expect((await t.run(async (ctx) => await ctx.db.get("access", accessId)))?.paidUntil).toBeUndefined();
});

test("a CV with a sales job lets you in and fills in the name", async () => {
  const { t, userId, row } = await joiner();
  const letIn = await t.mutation(internal.access.decideFromCv, { userId, roles: ["Software Engineer", "Senior SDR"], name: "Priya Rao", linkedin: "linkedin.com/in/priya" });
  expect(letIn).toBe(true);
  const r = await row();
  expect(r?.approved).toBe(true);
  expect(r?.name).toBe("Priya Rao");
  expect(r?.role).toBe("Software Engineer");
});

test("a CV with only software jobs waits", async () => {
  const { t, userId, row } = await joiner();
  expect(await t.mutation(internal.access.decideFromCv, { userId, roles: ["Software Engineer", "Data Analyst"], name: "Sam", linkedin: "" })).toBe(false);
  expect((await row())?.approved).toBe(false);
});

test("a GTM Engineer CV counts as GTM", async () => {
  const { t, userId } = await joiner();
  expect(await t.mutation(internal.access.decideFromCv, { userId, roles: ["GTM Engineer"], name: "Sam", linkedin: "" })).toBe(true);
});

test("a turned-down person is not let in by their CV", async () => {
  const { t, userId } = await joiner({ rejected: true });
  expect(await t.mutation(internal.access.decideFromCv, { userId, roles: ["Account Executive"], name: "Sam", linkedin: "" })).toBe(false);
});

test("no CV: typed roles let you in when one is sales", async () => {
  const { as, row } = await joiner();
  expect(await as.mutation(api.access.describeRoles, { name: "Priya", linkedin: "", roles: ["Data Analyst", "Account Executive"] })).toBe(true);
  const r = await row();
  expect(r?.approved).toBe(true);
  expect(r?.role).toBe("Data Analyst, Account Executive");
});

test("no CV: a typed role outside sales waits", async () => {
  const { as, row } = await joiner();
  expect(await as.mutation(api.access.describeRoles, { name: "Priya", linkedin: "", roles: ["Product Designer"] })).toBe(false);
  expect((await row())?.approved).toBe(false);
});

test("no CV: at least one role is needed", async () => {
  const { as } = await joiner();
  await expect(as.mutation(api.access.describeRoles, { name: "Priya", linkedin: "", roles: [" "] })).rejects.toThrow("at least one role");
});

test("the moving-into-sales note is saved for the owner", async () => {
  const { as, row } = await joiner();
  await as.mutation(api.access.setNote, { note: "  switching to Solutions Engineering " });
  expect((await row())?.note).toBe("switching to Solutions Engineering");
});

test("free days for a post start after the trial, so someone mid-trial gains them", async () => {
  const { t, as, row } = await joiner();
  const DAY = 86_400_000;
  await t.run(async (ctx) => {
    const r = await ctx.db.query("access").first();
    await ctx.db.patch("access", r!._id, { approved: true, decidedAt: Date.now() - 3 * DAY });
  });
  const until = await as.mutation(api.access.claimShareDays, { url: "https://www.linkedin.com/feed/update/urn:li:activity:1000000000000000001/" });
  const trialEndsIn = (await row())!.decidedAt! + 10 * DAY;
  expect(until).toBeGreaterThanOrEqual(trialEndsIn + 5 * DAY - 1000);
  expect((await row())?.paidUntil).toBe(until);
});
