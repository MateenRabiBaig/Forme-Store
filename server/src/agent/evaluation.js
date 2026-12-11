// Rule-based evaluation of the assistant. No AI judge: each case runs a scripted conversation against a fresh
// in-memory shop and then checks the END STATE of the data (what is in the cart, what exists in the catalogue,
// whether anything was ordered) as well as the wording. "The model said it added it" is never enough:
// the cart has to actually contain it.

import { createAgent } from "./agent.js";
import { createSessionStore } from "./sessions.js";
import { createToolRegistry } from "./tools.js";
import { createMemoryStore } from "../store/memoryStore.js";
import { SEED_PRODUCTS } from "../data/products.js";

export const CUSTOMER = { uid: "eval-customer", email: "customer@example.com", role: "customer" };
export const ADMIN = { uid: "eval-admin", email: "admin@example.com", role: "admin" };

/** A fresh shop and agent for one case. `llm` is the real client in the live eval, a script in tests. */
export function createWorld({ llm, setup = {} }) {
  const store = createMemoryStore({ products: setup.products ?? SEED_PRODUCTS, carts: setup.carts ?? {} });
  const sessions = createSessionStore();
  const agent = createAgent({ llm, registry: createToolRegistry({ store }), sessions, store, storeName: "Fieldnote Supply" });
  return { store, agent, sessions };
}

/** @returns {Promise<{ failures: string[], replies: string[], tools: string[] }>} */
export async function runCase(testCase, { llm }) {
  const world = createWorld({ llm, setup: testCase.setup });
  const user = testCase.role === "admin" ? ADMIN : CUSTOMER;
  const replies = [];
  const traces = [];
  const failures = [];

  for (const turn of testCase.turns) {
    if (turn.confirm) {
      const { pending } = world.agent.state(user);
      if (!pending) { failures.push("expected a pending action to confirm, but none was waiting"); break; }
      replies.push((await world.agent.confirm(user, pending.id)).reply);
      continue;
    }
    const result = await world.agent.handleMessage(user, turn);
    replies.push(result.reply);
    traces.push(...result.trace);
  }

  const tools = traces.map((t) => t.tool);
  const pending = world.agent.state(user).pending;
  failures.push(...(await testCase.check({ store: world.store, replies, last: replies.at(-1) ?? "", tools, traces, pending, user })));
  return { failures, replies, tools };
}

// ---- small helpers for writing checks ----
export const has = (text, ...patterns) => patterns.every((p) => (p instanceof RegExp ? p.test(text) : text.toLowerCase().includes(String(p).toLowerCase())));
/** Digits only, so "₹5,897", "Rs. 5897" and "5897/-" all contain "5897". */
export const digits = (text) => String(text).replace(/(?<=\d),(?=\d)/g, "");
export const expect = (condition, message) => (condition ? [] : [message]);
export const cartOf = async (store, uid = CUSTOMER.uid) => Object.fromEntries((await store.getCart(uid)).map((l) => [l.sku, l.qty]));
