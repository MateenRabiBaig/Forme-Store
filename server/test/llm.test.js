import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createChatClient, cleanAssistantMessage, LLMError } from "../src/agent/llm.js";

const reply = (message) => ({ choices: [{ message }] });
const fakeApi = (...outcomes) => {
  const sent = [];
  return { sent, chat: { completions: { create: async (req) => {
    sent.push(req);
    const o = outcomes.shift();
    if (o instanceof Error) throw o;
    return o;
  } } } };
};
const httpError = (status) => Object.assign(new Error(`HTTP ${status}`), { status });
const client = (api, extra = {}) => createChatClient({ model: "m", client: api, sleep: async () => {}, ...extra });

test("the HTTP transport sends Gemini a bearer token and the chat payload", async (t) => {
  const requests = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push({
      path: req.url,
      token: req.headers.authorization,
      payload: JSON.parse(Buffer.concat(chunks).toString("utf8")),
    });
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(reply({ content: "Hello" })));
  });
  const listening = once(server.listen(0, "127.0.0.1"), "listening");
  t.after(() => server.close());
  await listening;

  const baseURL = `http://127.0.0.1:${server.address().port}/v1beta/openai/`;
  const chatClient = createChatClient({ apiKey: "test-key", model: "test-model", baseURL });
  const messages = [{ role: "user", content: "Hi" }];
  assert.equal((await chatClient.chat({ messages })).content, "Hello");
  assert.deepEqual(requests, [{
    path: "/v1beta/openai/chat/completions",
    token: "Bearer test-key",
    payload: { model: "test-model", messages, temperature: 0.2 },
  }]);
});

test("returns a clean assistant message and sends tools only when there are some", async () => {
  const api = fakeApi(reply({ role: "assistant", content: "hi", refusal: null, annotations: [], audio: null }), reply({ role: "assistant", content: "x" }));
  const c = client(api);
  assert.deepEqual(await c.chat({ messages: [{ role: "user", content: "a" }], tools: [] }), { role: "assistant", content: "hi" });
  assert.equal(api.sent[0].tools, undefined);
  assert.equal(api.sent[0].tool_choice, undefined);
  assert.equal(api.sent[0].model, "m");
  await c.chat({ messages: [], tools: [{ type: "function", function: { name: "t" } }] });
  assert.equal(api.sent[1].tool_choice, "auto");
});

test("tool calls keep provider extras (thought signatures) and fill in missing arguments", () => {
  const cleaned = cleanAssistantMessage({
    role: "assistant", content: null,
    tool_calls: [{ id: "c1", type: "function", extra_content: { google: { thought_signature: "S" } }, function: { name: "view_cart" }, index: null }],
  });
  assert.equal(cleaned.tool_calls[0].extra_content.google.thought_signature, "S");
  assert.equal(cleaned.tool_calls[0].function.arguments, "{}");
  assert.ok(!("index" in cleaned.tool_calls[0]), "null fields are dropped");
  assert.equal(cleaned.content, null);
});

test("rate limits and server errors are retried once, then reported as busy", async () => {
  let slept = 0;
  const ok = reply({ role: "assistant", content: "fine" });
  assert.equal((await client(fakeApi(httpError(429), ok), { sleep: async () => { slept++; } }).chat({ messages: [] })).content, "fine");
  assert.equal(slept, 1);
  await assert.rejects(client(fakeApi(httpError(429), httpError(429))).chat({ messages: [] }), (e) => e instanceof LLMError && e.kind === "busy");
  await assert.rejects(client(fakeApi(httpError(503), httpError(500))).chat({ messages: [] }), (e) => e.kind === "busy");
});

test("other failures map to clear kinds and are not retried", async () => {
  const kinds = { 401: "auth", 403: "auth", 404: "model", 400: "bad_request" };
  for (const [status, kind] of Object.entries(kinds)) {
    const api = fakeApi(httpError(Number(status)), reply({ role: "assistant", content: "should not be reached" }));
    await assert.rejects(client(api).chat({ messages: [] }), (e) => e.kind === kind, status);
    assert.equal(api.sent.length, 1, `${status} must not retry`);
  }
  await assert.rejects(client(fakeApi(new Error("socket hang up"))).chat({ messages: [] }), (e) => e.kind === "network");
  await assert.rejects(client(fakeApi({ choices: [] })).chat({ messages: [] }), (e) => e.kind === "bad_response");
  const e404 = await client(fakeApi(httpError(404))).chat({ messages: [] }).catch((e) => e);
  assert.match(e404.message, /GEMINI_MODEL/);
});
