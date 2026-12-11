import test from "node:test";
import assert from "node:assert/strict";
import { createAgent } from "../src/agent/agent.js";
import { createToolRegistry } from "../src/agent/tools.js";
import { createSessionStore } from "../src/agent/sessions.js";
import { createMemoryStore } from "../src/store/memoryStore.js";
import { LLMError } from "../src/agent/llm.js";
import { runCli } from "../src/cli.js";
import { SEED_PRODUCTS } from "../src/data/products.js";
import { scriptedLlm, say, calls } from "./helpers/scriptedLlm.js";

async function session(steps, input, role = "admin") {
  const store = createMemoryStore({ products: SEED_PRODUCTS });
  const agent = createAgent({ llm: scriptedLlm(steps), registry: createToolRegistry({ store }), sessions: createSessionStore(), store });
  const out = [];
  async function* lines() { yield* input; }
  await runCli({ lines: lines(), print: (t) => out.push(t), agent, user: { uid: "x", email: "x@x.co", role }, store });
  return { out: out.join("\n"), store };
}

test("chat shows tool activity, the reply and the pending action; /confirm completes it", async () => {
  const { out, store } = await session([calls(["propose_remove_product", { sku: "BAG-003" }]), say("Press Confirm.")], ["remove the tote", "/confirm", "/quit"]);
  assert.match(out, /· propose_remove_product ok/);
  assert.match(out, /assistant> Press Confirm\./);
  assert.match(out, /\[waiting for you\] Remove Canvas Tote/);
  assert.match(out, /assistant> Removed Canvas Tote/);
  assert.equal(await store.getProduct("BAG-003"), null);
});

test("/cancel keeps the data; commands with nothing pending and unknown commands are handled", async () => {
  const { out, store } = await session([calls(["propose_remove_product", { sku: "BAG-003" }]), say("Press Confirm.")], ["/confirm", "/nope", "remove the tote", "/cancel", "/quit"]);
  assert.match(out, /Nothing is waiting/);
  assert.match(out, /Unknown command/);
  assert.match(out, /Cancelled/);
  assert.ok(await store.getProduct("BAG-003"));
});

test("/cart reads the real data, /reset starts over, blank lines are ignored", async () => {
  const { out } = await session([calls(["add_to_cart", { sku: "AUD-002", quantity: 2 }]), say("Added.")], ["", "add earbuds", "/cart", "/reset", "/quit"], "customer");
  assert.match(out, /2 x AUD-002/);
  assert.match(out, /New conversation/);
});

test("model failures and bad input are printed, not thrown", async () => {
  const { out } = await session([new LLMError("busy", "The AI service is busy right now.")], ["hello", "/quit"]);
  assert.match(out, /could not answer \(busy\)/);
});
