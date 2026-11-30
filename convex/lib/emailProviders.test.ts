import { describe, expect, it } from "vitest";
import { atCompany, charged, parseApollo, parseGetProspect, parseTomba, personKey, usable } from "./emailProviders";

describe("parseApollo", () => {
  it("takes only a verified email", () => {
    expect(parseApollo(200, { person: { email: "Asha@Acme.com", email_status: "verified" } })).toEqual({ kind: "found", email: "asha@acme.com", score: 100, verified: true });
    expect(parseApollo(200, { person: { email: "asha@acme.com", email_status: "extrapolated" } })).toMatchObject({ kind: "found", verified: false });
  });
  it("treats the locked placeholder and no person as none", () => {
    expect(parseApollo(200, { person: { email: "email_not_unlocked@acme.com", email_status: "verified" } })).toEqual({ kind: "none" });
    expect(parseApollo(200, { person: null })).toEqual({ kind: "none" });
    expect(parseApollo(404, {})).toEqual({ kind: "none" });
  });
  it("reads limits and key problems", () => {
    expect(parseApollo(429, {})).toEqual({ kind: "usedUp" });
    expect(parseApollo(422, {})).toEqual({ kind: "usedUp" });
    expect(parseApollo(401, {}).kind).toBe("error");
    expect(parseApollo(403, {}).kind).toBe("error");
    expect(parseApollo(500, { error: "boom" })).toEqual({ kind: "error", message: "Apollo: boom" });
  });
});

describe("parseTomba", () => {
  it("takes a valid check as verified, anything else as not", () => {
    expect(parseTomba(200, { data: { email: "asha@acme.com", score: 97, verification: { status: "valid" } } })).toEqual({ kind: "found", email: "asha@acme.com", score: 97, verified: true });
    expect(parseTomba(200, { data: { email: "asha@acme.com", score: 60, verification: { status: "accept_all" } } })).toMatchObject({ verified: false });
    expect(parseTomba(200, { data: { email: null } })).toEqual({ kind: "none" });
  });
  it("reads limits and key problems", () => {
    expect(parseTomba(429, {})).toEqual({ kind: "usedUp" });
    expect(parseTomba(401, {}).kind).toBe("error");
    expect(parseTomba(404, {})).toEqual({ kind: "none" });
  });
});

describe("parseGetProspect", () => {
  it("takes a valid email as verified", () => {
    expect(parseGetProspect(200, { success: true, data: { email: "Asha@Acme.com", status: "valid" } })).toEqual({ kind: "found", email: "asha@acme.com", score: 100, verified: true });
  });
  it("treats not found as none", () => {
    expect(parseGetProspect(200, { success: false, data: { email: null, status: "not_found" }, errors: [{ name: "NOT_FOUND" }] })).toEqual({ kind: "none" });
    expect(parseGetProspect(404, {})).toEqual({ kind: "none" });
  });
  it("reads limits and key problems", () => {
    expect(parseGetProspect(402, {})).toEqual({ kind: "usedUp" });
    expect(parseGetProspect(401, {}).kind).toBe("error");
    expect(parseGetProspect(408, {}).kind).toBe("error");
    expect(parseGetProspect(429, {}).kind).toBe("error");
    expect(parseGetProspect(400, { errors: [{ name: "VALIDATION_ERROR", message: "domain is required" }] })).toEqual({ kind: "error", message: "GetProspect: domain is required" });
  });
});

describe("usable", () => {
  const found = (email: string, verified: boolean) => ({ kind: "found" as const, email, score: 100, verified });
  it("needs checked and at the company's website", () => {
    expect(usable(found("asha@acme.com", true), "acme.com")).toBe(true);
    expect(usable(found("asha@mail.acme.com", true), "www.acme.com")).toBe(true);
    expect(usable(found("asha@acme.com", false), "acme.com")).toBe(false);
    expect(usable(found("asha@other.com", true), "acme.com")).toBe(false);
    expect(usable({ kind: "none" }, "acme.com")).toBe(false);
  });
  it("atCompany rejects empty input", () => {
    expect(atCompany("", "acme.com")).toBe(false);
    expect(atCompany("a@acme.com", "")).toBe(false);
  });
});

describe("charged", () => {
  it("Hunter and GetProspect charge only for a find; the others for any answer", () => {
    expect(charged("hunter", { kind: "none" })).toBe(false);
    expect(charged("getprospect", { kind: "none" })).toBe(false);
    expect(charged("getprospect", { kind: "found", email: "a@b.com", score: 100, verified: true })).toBe(true);
    expect(charged("hunter", { kind: "found", email: "a@b.com", score: 1, verified: false })).toBe(true);
    expect(charged("apollo", { kind: "none" })).toBe(true);
    expect(charged("tomba", { kind: "usedUp" })).toBe(false);
    expect(charged("apollo", { kind: "error", message: "x" })).toBe(false);
  });
});

describe("personKey", () => {
  it("is the same however the name and website were typed", () => {
    expect(personKey("www.acme.com", "Asha", "Rao")).toBe(personKey("acme.com", " asha", "RAO"));
    expect(personKey("acme.com", "José", "D'Souza")).toBe("acme.com|jose|dsouza");
  });
});
