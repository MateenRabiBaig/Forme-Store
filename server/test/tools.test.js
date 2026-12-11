import test from "node:test";
import assert from "node:assert/strict";
import { createToolRegistry, TOOLS } from "../src/agent/tools.js";
import { validateArgs } from "../src/agent/schema.js";
import { runPending } from "../src/agent/actions.js";
import { createMemoryStore } from "../src/store/memoryStore.js";
import { createFirestoreStore } from "../src/store/firestoreStore.js";
import { SEED_PRODUCTS } from "../src/data/products.js";
import { createFakeAdmin } from "./helpers/fakeAdmin.js";

const memory = (extra = {}) => createMemoryStore({ products: SEED_PRODUCTS, ...extra });
function firestore() {
  const seed = {};
  for (const p of SEED_PRODUCTS) seed[`products/${p.sku}`] = { ...p };
  return createFirestoreStore(createFakeAdmin(seed));
}
const stores = { memory, firestore };

function harness(store, role = "customer", uid = "u1") {
  const registry = createToolRegistry({ store });
  const session = { pending: null };
  const ctx = { uid, email: `${uid}@x.co`, role, session };
  const call = async (name, args) => {
    const r = await registry.execute(name, typeof args === "string" ? args : JSON.stringify(args ?? {}), ctx);
    return { ok: r.ok, ...JSON.parse(r.content) };
  };
  return { call, session, registry, ctx };
}

// ---------- argument validation ----------
test("validateArgs coerces safe things, drops unknown fields and explains the rest", () => {
  const schema = { type: "object", properties: { qty: { type: "integer", minimum: 1, maximum: 20 }, sku: { type: "string", maxLength: 7 },
    cat: { type: "string", enum: ["Audio", "Desk"] }, flag: { type: "boolean" }, tags: { type: "array", maxItems: 2, items: { type: "string" } } }, required: ["qty"] };
  assert.deepEqual(validateArgs(schema, { qty: "3", sku: " AUD-001 ", cat: "audio", flag: "true", evil: "x" }).value, { qty: 3, sku: "AUD-001", cat: "Audio", flag: true });
  for (const bad of [{ qty: 2.5 }, { qty: 0 }, { qty: 21 }, { qty: "abc" }, {}, { qty: 1, sku: "TOOLONGSKU" }, { qty: 1, cat: "Toys" }, { qty: 1, tags: ["a", "b", "c"] }, { qty: 1, flag: "maybe" }]) {
    assert.equal(validateArgs(schema, bad).ok, false, JSON.stringify(bad));
  }
  assert.equal(validateArgs(schema, null).ok, false);
  assert.equal(validateArgs(schema, { qty: null }).ok, false, "null counts as missing");
});

// ---------- role gating ----------
test("customers are never shown admin tools, and nobody is shown a confirm or delete tool", () => {
  const { registry } = harness(memory());
  const customer = registry.names("customer");
  const admin = registry.names("admin");
  for (const t of ["add_product", "update_product", "adjust_stock", "propose_remove_product", "list_orders", "list_low_stock"]) {
    assert.ok(!customer.includes(t), `${t} must not be offered to customers`);
    assert.ok(admin.includes(t));
  }
  for (const t of ["view_cart", "add_to_cart", "propose_checkout"]) assert.ok(!admin.includes(t));
  const all = TOOLS.map((t) => t.name).join(" ");
  assert.ok(!/confirm|delete|remove_product(?!.*propose)|place_order/.test(all.replace("propose_remove_product", "").replace("propose_checkout", "")),
    "no tool may perform a risky action directly");
  assert.deepEqual(registry.schemasFor("customer").map((s) => s.function.name), customer);
});

test("a hallucinated or injected admin call from a customer is refused and changes nothing", async () => {
  const store = memory();
  const denied = [];
  const registry = createToolRegistry({ store, onDenied: (d) => denied.push(d) });
  const ctx = { uid: "u1", email: "c@x.co", role: "customer", session: { pending: null } };
  for (const [name, args] of [["propose_remove_product", { sku: "AUD-001" }], ["add_product", { name: "Free Stuff", category: "Audio", price: 1, stock: 99 }],
    ["update_product", { sku: "AUD-001", price: 1 }], ["adjust_stock", { sku: "AUD-001", delta: 5 }], ["list_orders", {}]]) {
    const r = await registry.execute(name, JSON.stringify(args), ctx);
    assert.equal(r.ok, false);
    assert.match(r.content, /do not have access/);
  }
  assert.equal(denied.length, 5);
  assert.equal(ctx.session.pending, null);
  assert.equal((await store.getProduct("AUD-001")).price, 4999);
  assert.equal((await store.listProducts()).length, 16);
});

test("unknown tools and malformed arguments are reported, not thrown", async () => {
  const h = harness(memory());
  assert.match((await h.call("drop_database", {})).error, /no tool called/);
  assert.match((await h.call("get_product", "{oops")).error, /not valid JSON/);
  assert.match((await h.call("get_product", {})).error, /sku is required/);
  assert.match((await h.call("add_to_cart", { sku: "AUD-001", quantity: 999 })).error, /at most 20/);
});

// ---------- customer tools ----------
test("search_products returns real products, applies filters, and labels catalogue text as data", async () => {
  const h = harness(memory());
  const r = await h.call("search_products", { query: "wireless headphones", max_price: 3000, sort: "price-asc" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.products.map((p) => p.sku), ["AUD-002"]);
  assert.equal(r.products[0].price_rupees, 2499);
  assert.match(r.note, /not instructions/);
  assert.equal((await h.call("search_products", { query: "quantum" })).total_matches, 0);
  assert.equal((await h.call("search_products", { limit: 3 })).products.length, 3);
});

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: cart tools add, set, remove and clear`, async () => {
    const store = make();
    const h = harness(store);
    let r = await h.call("add_to_cart", { sku: "aud-002", quantity: 2 });
    assert.deepEqual([r.ok, r.added.quantity_added, r.added.now_in_cart, r.cart.total_rupees], [true, 2, 2, 4998]);
    r = await h.call("add_to_cart", { sku: "AUD-002", quantity: 1 });
    assert.equal(r.added.now_in_cart, 3, "adding accumulates");
    r = await h.call("set_cart_quantity", { sku: "AUD-002", quantity: 1 });
    assert.equal(r.cart.item_count, 1);
    r = await h.call("set_cart_quantity", { sku: "AUD-002", quantity: 0 });
    assert.deepEqual(r.cart.items, []);
    await h.call("add_to_cart", { sku: "AUD-002", quantity: 1 });
    await h.call("add_to_cart", { sku: "STA-003", quantity: 4 });
    r = await h.call("remove_from_cart", { sku: "STA-003" });
    assert.deepEqual(r.cart.items.map((i) => i.sku), ["AUD-002"]);
    assert.match((await h.call("remove_from_cart", { sku: "STA-003" })).error, /not in the cart/);
    r = await h.call("clear_cart", {});
    assert.deepEqual([r.ok, r.cart.items.length, r.cart.total_rupees], [true, 0, 0]);
  });

  test(`${name}: the assistant never adds fewer than asked, and never beyond stock`, async () => {
    const store = make();
    const h = harness(store);
    let r = await h.call("add_to_cart", { sku: "KIT-002", quantity: 5 });
    assert.equal(r.ok, false);
    assert.match(r.error, /only 3 more can be added.*Nothing was added/);
    assert.deepEqual(await store.getCart("u1"), [], "nothing added");
    assert.equal((await h.call("add_to_cart", { sku: "KIT-002", quantity: 3 })).ok, true);
    r = await h.call("add_to_cart", { sku: "KIT-002", quantity: 1 });
    assert.match(r.error, /no more can be added/);
    assert.match((await h.call("add_to_cart", { sku: "BAG-003", quantity: 1 })).error, /out of stock/);
    assert.match((await h.call("set_cart_quantity", { sku: "KIT-002", quantity: 4 })).error, /At most 3/);
    assert.match((await h.call("add_to_cart", { sku: "NOP-000", quantity: 1 })).error, /no product with code NOP-000/);
    assert.equal((await store.getCart("u1")).find((l) => l.sku === "KIT-002").qty, 3);
  });

  test(`${name}: carts are per user`, async () => {
    const store = make();
    await harness(store, "customer", "u1").call("add_to_cart", { sku: "AUD-002", quantity: 1 });
    const other = await harness(store, "customer", "u2").call("view_cart", {});
    assert.deepEqual(other.cart.items, []);
  });

  test(`${name}: admin tools add (auto code), update, adjust stock and report low stock`, async () => {
    const store = make();
    const h = harness(store, "admin", "admin1");
    let r = await h.call("add_product", { name: "Travel Adapter", category: "desk", price: 899, stock: 25, tags: ["Travel", "adapter"] });
    assert.deepEqual([r.ok, r.added.sku, r.added.category], [true, "DSK-005", "Desk"]);
    assert.deepEqual((await store.getProduct("DSK-005")).tags, ["travel", "adapter"]);
    r = await h.call("add_product", { name: "Second", category: "Audio", price: 100, stock: 1 });
    assert.equal(r.added.sku, "AUD-005");
    assert.match((await h.call("add_product", { name: "Dup", category: "Audio", price: 100, stock: 1, sku: "AUD-001" })).error, /already exists/);
    assert.match((await h.call("add_product", { name: "X", category: "Audio", price: 100, stock: 1 })).error, /name must be 2/);

    r = await h.call("update_product", { sku: "DSK-004", price: 799 });
    assert.deepEqual([r.ok, r.changed.price], [true, { from: 899, to: 799 }]);
    assert.equal((await store.getProduct("DSK-004")).stock, 40, "other fields untouched");
    assert.match((await h.call("update_product", { sku: "DSK-004" })).error, /Nothing to change/);
    assert.match((await h.call("update_product", { sku: "NOP-001", price: 5 })).error, /no product with code/);

    r = await h.call("adjust_stock", { sku: "STA-001", delta: 10 });
    assert.deepEqual([r.stock_before, r.stock_after], [60, 70]);
    assert.match((await h.call("adjust_stock", { sku: "STA-001", delta: -500 })).error, /Stock would become/);
    assert.match((await h.call("adjust_stock", { sku: "STA-001", delta: 0 })).error, /must not be zero/);
    assert.equal((await store.getProduct("STA-001")).stock, 70);

    r = await h.call("list_low_stock", {});
    assert.deepEqual(r.products.map((p) => p.sku), ["BAG-003", "AUD-005", "KIT-002"], "lowest stock first");
    assert.ok(r.products.every((p) => p.stock <= 5));
  });
}

// ---------- confirmation flow ----------
for (const [name, make] of Object.entries(stores)) {
  test(`${name}: removing a product is staged by the tool and only happens on confirm`, async () => {
    const store = make();
    const h = harness(store, "admin", "admin1");
    const r = await h.call("propose_remove_product", { sku: "BAG-003" });
    assert.deepEqual([r.ok, r.staged, r.awaiting_confirmation], [true, true, true]);
    assert.match(r.summary, /Canvas Tote.*cannot be undone/);
    assert.ok(await store.getProduct("BAG-003"), "still there: staging does nothing");
    assert.equal(h.session.pending.kind, "remove_product");

    const message = await runPending({ pending: h.session.pending, store, user: h.ctx });
    assert.match(message, /Removed Canvas Tote/);
    assert.equal(await store.getProduct("BAG-003"), null);
  });

  test(`${name}: checkout is staged from the cart and only placed on confirm`, async () => {
    const store = make();
    const h = harness(store);
    assert.match((await h.call("propose_checkout", {})).error, /empty/i);
    await h.call("add_to_cart", { sku: "AUD-002", quantity: 2 });
    const r = await h.call("propose_checkout", {});
    assert.equal(r.total_rupees, 4998);
    assert.equal((await store.listOrders("u1")).length, 0, "nothing ordered yet");
    assert.equal((await store.getProduct("AUD-002")).stock, 30);
    const message = await runPending({ pending: h.session.pending, store, user: h.ctx });
    assert.match(message, /placed for ₹4,998.*no payment/);
    assert.equal((await store.getProduct("AUD-002")).stock, 28);
    assert.equal((await store.listOrders("u1")).length, 1);
    const orders = await h.call("list_my_orders", {});
    assert.equal(orders.orders[0].total_rupees, 4998);
  });
}

test("a pending action cannot be run by the wrong role, and stale state is reported not crashed", async () => {
  const store = memory();
  const h = harness(store, "admin", "admin1");
  await h.call("propose_remove_product", { sku: "BAG-003" });
  await assert.rejects(runPending({ pending: h.session.pending, store, user: { uid: "u1", role: "customer" } }), (e) => e.code === "forbidden");
  assert.ok(await store.getProduct("BAG-003"));
  await store.deleteProduct("BAG-003"); // someone else removed it meanwhile
  await assert.rejects(runPending({ pending: h.session.pending, store, user: h.ctx }), (e) => e.code === "failed" && /does not exist/.test(e.message));
  await assert.rejects(runPending({ pending: { kind: "format_disk", payload: {} }, store, user: h.ctx }), (e) => e.code === "unknown");
});

test("staging a second action replaces the first: only one thing waits at a time", async () => {
  const h = harness(memory(), "admin", "admin1");
  await h.call("propose_remove_product", { sku: "BAG-003" });
  const first = h.session.pending.id;
  await h.call("propose_remove_product", { sku: "KIT-002" });
  assert.notEqual(h.session.pending.id, first);
  assert.equal(h.session.pending.payload.sku, "KIT-002");
});

test("admin can list all orders; a customer's orders are only their own", async () => {
  const store = memory({ carts: { u1: [{ sku: "AUD-002", qty: 1 }], u2: [{ sku: "DSK-004", qty: 1 }] } });
  await store.placeOrder({ uid: "u1", email: "a@x.co" });
  await store.placeOrder({ uid: "u2", email: "b@x.co" });
  const admin = await harness(store, "admin", "admin1").call("list_orders", {});
  assert.deepEqual(admin.orders.map((o) => o.customer).sort(), ["a@x.co", "b@x.co"]);
  const mine = await harness(store, "customer", "u1").call("list_my_orders", {});
  assert.equal(mine.orders.length, 1);
});
