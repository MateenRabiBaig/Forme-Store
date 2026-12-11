import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { createAgent } from "../src/agent/agent.js";
import { createToolRegistry } from "../src/agent/tools.js";
import { createRateLimiter, createSessionStore } from "../src/agent/sessions.js";
import { LLMError } from "../src/agent/llm.js";
import { createMemoryStore } from "../src/store/memoryStore.js";
import { SEED_PRODUCTS } from "../src/data/products.js";
import { scriptedLlm, say, calls } from "./helpers/scriptedLlm.js";

const tokens = {
  cust: { uid: "u1", email: "c@x.co" }, cust2: { uid: "u2", email: "d@x.co" },
  admin: { uid: "a1", email: "a@x.co", admin: true },
};

async function withApi(steps, fn, { limit = 100, configured = true } = {}) {
  const store = createMemoryStore({ products: SEED_PRODUCTS });
  const llm = scriptedLlm(steps);
  const agent = configured ? createAgent({ llm, registry: createToolRegistry({ store }), sessions: createSessionStore(), store }) : null;
  const logs = [];
  const app = createApp({ verifyToken: async (t) => { if (!tokens[t]) throw new Error("bad"); return tokens[t]; }, store, agent,
    rateLimiter: createRateLimiter({ limit }), log: (e, d) => logs.push([e, d]) });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const api = async (method, path, token, body) => {
    const res = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})), headers: res.headers };
  };
  try { await fn({ api, store, llm, logs }); } finally { server.close(); }
}

test("every chat endpoint requires sign-in", async () => {
  await withApi([], async ({ api }) => {
    for (const [m, p] of [["GET", "/api/chat"], ["POST", "/api/chat"], ["POST", "/api/chat/confirm"], ["POST", "/api/chat/cancel"], ["POST", "/api/chat/reset"]]) {
      const body = m === "GET" ? undefined : {};
      assert.equal((await api(m, p, null, body)).status, 401, `${m} ${p}`);
      assert.equal((await api(m, p, "bogus", body)).status, 401);
    }
  });
});

test("without a configured assistant the API says so instead of crashing", async () => {
  await withApi([], async ({ api }) => {
    assert.equal((await api("POST", "/api/chat", "cust", { message: "hi" })).status, 503);
    assert.equal((await api("GET", "/api/chat", "cust")).status, 503);
  }, { configured: false });
});

test("a chat turn returns the reply, the trace and no pending action; history is restorable", async () => {
  await withApi([calls(["search_products", { query: "pen" }]), say("We have a fountain pen and gel pens.")], async ({ api }) => {
    const r = await api("POST", "/api/chat", "cust", { message: "do you sell pens?" });
    assert.equal(r.status, 200);
    assert.match(r.body.reply, /fountain pen/);
    assert.equal(r.body.trace[0].tool, "search_products");
    assert.equal(r.body.pending, null);
    const state = await api("GET", "/api/chat", "cust");
    assert.deepEqual(state.body.messages.map((m) => m.role), ["user", "assistant"]);
    assert.deepEqual((await api("GET", "/api/chat", "cust2")).body.messages, [], "another user sees nothing");
  });
});

test("admin removal over HTTP: stage, confirm, and a customer cannot confirm it", async () => {
  await withApi([calls(["propose_remove_product", { sku: "BAG-003" }]), say("Press Confirm.")], async ({ api, store }) => {
    const r = await api("POST", "/api/chat", "admin", { message: "remove the tote" });
    const { id } = r.body.pending;
    assert.ok(await store.getProduct("BAG-003"));
    assert.equal((await api("POST", "/api/chat/confirm", "cust", { actionId: id })).status, 404);
    assert.equal((await api("POST", "/api/chat/confirm", "admin", { actionId: "wrong" })).status, 404);
    assert.ok(await store.getProduct("BAG-003"));
    const done = await api("POST", "/api/chat/confirm", "admin", { actionId: id });
    assert.equal(done.status, 200);
    assert.match(done.body.reply, /Removed Canvas Tote/);
    assert.equal(await store.getProduct("BAG-003"), null);
    assert.equal((await api("POST", "/api/chat/confirm", "admin", { actionId: id })).status, 404);
  });
});

test("cancel over HTTP, and reset clears the conversation", async () => {
  await withApi([calls(["propose_remove_product", { sku: "BAG-003" }]), say("Press Confirm.")], async ({ api, store }) => {
    const { body } = await api("POST", "/api/chat", "admin", { message: "remove the tote" });
    assert.equal((await api("POST", "/api/chat/cancel", "admin", { actionId: body.pending.id })).status, 200);
    assert.ok(await store.getProduct("BAG-003"));
    await api("POST", "/api/chat/reset", "admin", {});
    assert.deepEqual((await api("GET", "/api/chat", "admin")).body, { messages: [], pending: null });
  });
});

test("bad input gets 400, and the client cannot smuggle an identity or role", async () => {
  await withApi([say("ok")], async ({ api, store }) => {
    assert.equal((await api("POST", "/api/chat", "cust", {})).status, 400);
    assert.equal((await api("POST", "/api/chat", "cust", { message: "x".repeat(1001) })).status, 400);
    assert.equal((await api("POST", "/api/chat", "cust", { message: 42 })).status, 400);
    const r = await api("POST", "/api/chat", "cust", { message: "hi", uid: "a1", role: "admin" });
    assert.equal(r.status, 200);
    assert.equal(r.body.pending, null);
    assert.equal((await store.listProducts()).length, 16);
  });
});

test("a busy AI service becomes a friendly 503 and other failures a generic 502, never raw errors", async () => {
  await withApi([new LLMError("busy", "quota exceeded for project 12345"), new LLMError("auth", "key AIza... rejected")], async ({ api, logs }) => {
    const busy = await api("POST", "/api/chat", "cust", { message: "hi" });
    assert.equal(busy.status, 503);
    assert.ok(!JSON.stringify(busy.body).includes("12345"));
    const auth = await api("POST", "/api/chat", "cust", { message: "hi" });
    assert.equal(auth.status, 502);
    assert.ok(!JSON.stringify(auth.body).includes("AIza"));
    assert.equal(logs.length, 2, "details go to the server log, not the client");
    assert.deepEqual((await api("GET", "/api/chat", "cust")).body.messages, [], "failed turns leave no trace in the conversation");
  });
});

test("rate limiting: too many messages get 429 with Retry-After, per user", async () => {
  await withApi([say("1"), say("2"), say("3")], async ({ api }) => {
    assert.equal((await api("POST", "/api/chat", "cust", { message: "a" })).status, 200);
    assert.equal((await api("POST", "/api/chat", "cust", { message: "b" })).status, 200);
    const limited = await api("POST", "/api/chat", "cust", { message: "c" });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) >= 1);
    assert.equal((await api("POST", "/api/chat", "cust2", { message: "d" })).status, 200, "another user is unaffected");
  }, { limit: 2 });
});

test("checkout and the assistant coexist: an order placed in the UI is visible to the assistant's tools", async () => {
  await withApi([calls(["list_my_orders", {}]), say("You have 1 order.")], async ({ api, store }) => {
    await store.setCartLine("u1", "AUD-002", 1);
    assert.equal((await api("POST", "/api/checkout", "cust")).status, 201);
    const r = await api("POST", "/api/chat", "cust", { message: "what did I order?" });
    assert.equal(r.body.trace[0].ok, true);
  });
});
