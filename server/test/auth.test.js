import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { roleFromClaims } from "../src/auth.js";
import { createMemoryStore } from "../src/store/memoryStore.js";

const tokens = {
  customer: { uid: "u1", email: "c@example.com" },
  admin: { uid: "u2", email: "a@example.com", admin: true },
  stringAdmin: { uid: "u3", email: "s@example.com", admin: "true" },
};
const verifyToken = async (t) => {
  if (!tokens[t]) throw new Error("bad token");
  return tokens[t];
};

async function withServer(fn) {
  const server = createApp({ verifyToken, store: createMemoryStore() }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  try { await fn(`http://127.0.0.1:${server.address().port}`); } finally { server.close(); }
}

test("health is public", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  });
});

test("/api/me rejects a missing, malformed or invalid token", async () => {
  await withServer(async (base) => {
    for (const headers of [{}, { authorization: "Token abc" }, { authorization: "Bearer nope" }]) {
      const res = await fetch(`${base}/api/me`, { headers });
      assert.equal(res.status, 401);
      assert.match((await res.json()).error, /sign in|session/i);
    }
  });
});

test("/api/me returns the verified identity and role", async () => {
  await withServer(async (base) => {
    const get = async (t) => (await fetch(`${base}/api/me`, { headers: { authorization: `Bearer ${t}` } })).json();
    assert.deepEqual(await get("customer"), { uid: "u1", email: "c@example.com", role: "customer" });
    assert.equal((await get("admin")).role, "admin");
  });
});

test("only a real boolean true makes an admin", () => {
  assert.equal(roleFromClaims(tokens.admin), "admin");
  assert.equal(roleFromClaims(tokens.stringAdmin), "customer");
  assert.equal(roleFromClaims({ admin: 1 }), "customer");
  assert.equal(roleFromClaims({}), "customer");
  assert.equal(roleFromClaims(null), "customer");
});

test("unknown API routes and bad JSON get clean errors", async () => {
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/api/nothing`)).status, 404);
    const bad = await fetch(`${base}/api/health`, { method: "POST", headers: { "content-type": "application/json" }, body: "{oops" });
    assert.equal(bad.status, 400);
  });
});

test("security headers are set and the framework is not advertised", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  });
});
