import test from "node:test";
import assert from "node:assert/strict";
import { runRulesCheck } from "../src/rulesCheck.js";

// A fake Firebase: "correct" mimics good rules, "open" mimics rules that allow everything.
function fakeFetch(mode) {
  const calls = [];
  const impl = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, method: init.method || "GET" });
    const json = (status, body = {}) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (u.includes("accounts:signUp")) return json(200, { idToken: "tok", localId: "me" });
    if (u.includes("accounts:delete")) return json(200);
    if (mode === "open") return json(200);
    const signedIn = !!init.headers?.authorization;
    const method = init.method || "GET";
    if (method === "GET") return json(u.includes("/products/") ? 200 : 403);
    if (u.includes("/users/me/cart/AUD-001")) {
      const qty = JSON.parse(init.body).fields.qty.integerValue;
      return json(signedIn && qty === "1" ? 200 : 403);
    }
    if (method === "DELETE" && u.includes("/users/me/cart/")) return json(200);
    return json(403);
  };
  impl.calls = calls;
  return impl;
}

test("correct rules: every check passes and the temporary user is deleted", async () => {
  const f = fakeFetch("correct");
  const results = await runRulesCheck({ apiKey: "k", projectId: "p", fetchImpl: f });
  assert.ok(results.length >= 10);
  assert.deepEqual(results.filter((r) => !r.pass).map((r) => r.name), []);
  assert.ok(f.calls.some((c) => c.url.includes("accounts:delete")), "cleans up the test user");
});

test("rules that are too open are caught", async () => {
  const results = await runRulesCheck({ apiKey: "k", projectId: "p", fetchImpl: fakeFetch("open") });
  const failed = results.filter((r) => !r.pass);
  assert.ok(failed.length >= 8);
  assert.ok(failed.every((r) => r.expected === "denied"));
});

test("a failed sign-up gives an actionable error", async () => {
  const f = async () => ({ ok: false, status: 400, text: async () => "OPERATION_NOT_ALLOWED" });
  await assert.rejects(runRulesCheck({ apiKey: "k", projectId: "p", fetchImpl: f }), /Email\/Password/);
});
