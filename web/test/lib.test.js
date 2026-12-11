import { describe, expect, it, vi } from "vitest";
import { formatPrice, stockStatus } from "../src/lib/format.js";
import { describeAuthError } from "../src/lib/authErrors.js";
import { readFirebaseConfig } from "../src/lib/config.js";
import { fetchMe } from "../src/lib/api.js";
import { runSystemChecks } from "../src/lib/systemCheck.js";

describe("format", () => {
  it("formats rupees with Indian digit grouping", () => {
    expect(formatPrice(4999)).toBe("₹4,999");
    expect(formatPrice(123456)).toBe("₹1,23,456");
    expect(formatPrice(undefined)).toBe("—");
  });
  it("labels stock levels", () => {
    expect(stockStatus(0)).toEqual({ label: "Out of stock", level: "out" });
    expect(stockStatus(3)).toEqual({ label: "Only 3 left", level: "low" });
    expect(stockStatus(40)).toEqual({ label: "40 in stock", level: "ok" });
    expect(stockStatus(undefined).level).toBe("out");
  });
});

describe("auth errors", () => {
  it("never leaks raw codes and does not reveal whether an email exists", () => {
    expect(describeAuthError({ code: "auth/user-not-found" })).toBe(describeAuthError({ code: "auth/wrong-password" }));
    expect(describeAuthError({ code: "auth/weird" })).not.toMatch(/auth\//);
    expect(describeAuthError(null)).toMatch(/try again/i);
  });
});

describe("config", () => {
  it("lists exactly the missing required keys", () => {
    const { missing } = readFirebaseConfig({ VITE_FIREBASE_API_KEY: "k", VITE_FIREBASE_PROJECT_ID: "  " });
    expect(missing).toEqual(["VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_PROJECT_ID", "VITE_FIREBASE_APP_ID"]);
  });
  it("reports nothing missing when complete", () => {
    const env = Object.fromEntries(["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "APP_ID"].map((k) => [`VITE_FIREBASE_${k}`, "x"]));
    expect(readFirebaseConfig(env).missing).toEqual([]);
  });
});

describe("fetchMe", () => {
  const reply = (status, body) => vi.fn().mockResolvedValue({ ok: status < 300, status, json: async () => { if (body === undefined) throw new Error("no json"); return body; } });
  it("returns the identity and sends the bearer token", async () => {
    const f = reply(200, { uid: "u", role: "admin" });
    expect(await fetchMe("tok", f)).toEqual({ ok: true, data: { uid: "u", role: "admin" } });
    expect(f).toHaveBeenCalledWith("/api/me", { headers: { authorization: "Bearer tok" } });
  });
  it("uses the server's message when it gives one", async () => {
    expect(await fetchMe("t", reply(401, { error: "Sign in required." }))).toEqual({ ok: false, error: "Sign in required." });
  });
  it("says the server is unreachable on network errors and empty 5xx", async () => {
    expect((await fetchMe("t", vi.fn().mockRejectedValue(new Error("x")))).error).toMatch(/cannot reach/i);
    expect((await fetchMe("t", reply(502, undefined))).error).toMatch(/cannot reach/i);
  });
});

describe("runSystemChecks", () => {
  const base = () => ({
    user: { email: "a@b.c" }, role: "customer", getToken: async () => "t",
    fetchMe: async () => ({ ok: true, data: { uid: "abcdefghij", role: "customer" } }),
    countProducts: async () => 16,
  });
  it("passes everything when the pieces agree", async () => {
    const r = await runSystemChecks(base());
    expect(r.every((x) => x.ok)).toBe(true);
  });
  it("flags a role mismatch between browser and server", async () => {
    const r = await runSystemChecks({ ...base(), fetchMe: async () => ({ ok: true, data: { uid: "u", role: "admin" } }) });
    expect(r.find((x) => x.id === "agree").ok).toBe(false);
  });
  it("explains an unreachable server and skips the agreement check", async () => {
    const r = await runSystemChecks({ ...base(), fetchMe: async () => ({ ok: false, error: "Cannot reach the server." }) });
    expect(r.find((x) => x.id === "server")).toMatchObject({ ok: false, detail: "Cannot reach the server." });
    expect(r.find((x) => x.id === "agree").detail).toMatch(/skipped/i);
  });
  it("explains permission-denied and an empty catalogue", async () => {
    const denied = await runSystemChecks({ ...base(), countProducts: async () => { throw { code: "permission-denied" }; } });
    expect(denied.find((x) => x.id === "catalogue").detail).toMatch(/publish firestore\.rules/i);
    const empty = await runSystemChecks({ ...base(), countProducts: async () => 0 });
    expect(empty.find((x) => x.id === "catalogue").detail).toMatch(/npm run seed/);
  });
  it("never throws if getting a token fails", async () => {
    const r = await runSystemChecks({ ...base(), getToken: async () => { throw new Error("x"); } });
    expect(r.find((x) => x.id === "server").ok).toBe(false);
  });
});
