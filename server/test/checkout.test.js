import test from "node:test";
import assert from "node:assert/strict";
import { planCheckout, CheckoutError } from "../src/domain/checkout.js";
import { createMemoryStore } from "../src/store/memoryStore.js";
import { createFirestoreStore } from "../src/store/firestoreStore.js";
import { createApp } from "../src/app.js";
import { createFakeAdmin } from "./helpers/fakeAdmin.js";

const P = (sku, price, stock, name = `Item ${sku}`) => ({ sku, name, price, stock });
const catalogue = () => [P("AUD-001", 4999, 14), P("DSK-004", 899, 3), P("BAG-003", 499, 0)];
const bySku = (list) => Object.fromEntries(list.map((p) => [p.sku, p]));
const conflict = (fn) => assert.throws(fn, (e) => e instanceof CheckoutError && e.code === "conflict");

// ---- the pure rules ----
test("plan: totals come from product prices and stock is reduced", () => {
  const plan = planCheckout([{ sku: "AUD-001", qty: 2 }, { sku: "DSK-004", qty: 1 }], bySku(catalogue()));
  assert.equal(plan.total, 2 * 4999 + 899);
  assert.deepEqual(plan.stockUpdates, [{ sku: "AUD-001", newStock: 12 }, { sku: "DSK-004", newStock: 2 }]);
  assert.deepEqual(plan.lines[0], { sku: "AUD-001", name: "Item AUD-001", price: 4999, qty: 2 });
});

test("plan: an empty cart is its own error", () => {
  for (const cart of [[], null, undefined]) {
    assert.throws(() => planCheckout(cart, {}), (e) => e.code === "empty");
  }
});

test("plan: rejects out of stock, too many, unknown, bad quantities and duplicates, naming each problem", () => {
  const products = bySku(catalogue());
  conflict(() => planCheckout([{ sku: "BAG-003", qty: 1 }], products));
  conflict(() => planCheckout([{ sku: "DSK-004", qty: 4 }], products));
  conflict(() => planCheckout([{ sku: "NOPE-000", qty: 1 }], products));
  for (const qty of [0, -1, 1.5, "2", 21, null]) conflict(() => planCheckout([{ sku: "AUD-001", qty }], products));
  conflict(() => planCheckout([{ sku: "AUD-001", qty: 1 }, { sku: "AUD-001", qty: 1 }], products));
  try { planCheckout([{ sku: "DSK-004", qty: 5 }, { sku: "BAG-003", qty: 1 }], products); } catch (e) {
    assert.equal(e.problems.length, 2);
    assert.match(e.problems[0], /only 3 left/);
    assert.match(e.problems[1], /out of stock/);
  }
});

// ---- the same behaviour through each store ----
const stores = {
  memory: () => createMemoryStore({ products: catalogue(), carts: { u1: [{ sku: "AUD-001", qty: 2 }], u2: [{ sku: "DSK-004", qty: 9 }], u3: [] } }),
  firestore: () => {
    const seed = {};
    for (const p of catalogue()) seed[`products/${p.sku}`] = { sku: p.sku, name: p.name, price: p.price, stock: p.stock };
    seed["users/u1/cart/AUD-001"] = { productId: "AUD-001", qty: 2 };
    seed["users/u2/cart/DSK-004"] = { productId: "DSK-004", qty: 9 };
    const fake = createFakeAdmin(seed);
    const store = createFirestoreStore(fake);
    store._fake = fake;
    return store;
  },
};

for (const [name, make] of Object.entries(stores)) {
  test(`${name} store: a successful order reduces stock, empties the cart and records the order`, async () => {
    const store = make();
    const result = await store.placeOrder({ uid: "u1", email: "a@b.co" });
    assert.equal(result.total, 9998);
    assert.equal((await store.getProduct("AUD-001")).stock, 12);
    assert.deepEqual(await store.getCart("u1"), []);
    const orders = await store.listOrders("u1");
    assert.equal(orders.length, 1);
    assert.deepEqual([orders[0].total, orders[0].status, orders[0].demo, orders[0].itemCount], [9998, "placed", true, 2]);
    assert.equal(orders[0].lines[0].price, 4999);
  });

  test(`${name} store: a failed order changes nothing at all`, async () => {
    const store = make();
    await assert.rejects(store.placeOrder({ uid: "u2", email: "x@y.co" }), (e) => e.code === "conflict");
    assert.equal((await store.getProduct("DSK-004")).stock, 3, "stock untouched");
    assert.equal((await store.getCart("u2")).length, 1, "cart kept so the user can fix it");
    assert.deepEqual(await store.listOrders("u2"), [], "no order created");
  });

  test(`${name} store: empty cart and unknown user are rejected, and users cannot touch each other's carts`, async () => {
    const store = make();
    await assert.rejects(store.placeOrder({ uid: "u3", email: null }), (e) => e.code === "empty");
    await assert.rejects(store.placeOrder({ uid: "nobody", email: null }), (e) => e.code === "empty");
    await store.placeOrder({ uid: "u1", email: null });
    assert.equal((await store.getCart("u2")).length, 1, "u2's cart untouched by u1's order");
  });

  test(`${name} store: the second of two orders for the last items is refused`, async () => {
    const store = make();
    // Both users want the 3 remaining DSK-004; u1 takes them first.
    if (name === "memory") { /* memory carts are seeded; reuse u2 */ }
    const seedAgain = name === "memory"
      ? createMemoryStore({ products: [P("DSK-004", 899, 3)], carts: { a: [{ sku: "DSK-004", qty: 3 }], b: [{ sku: "DSK-004", qty: 3 }] } })
      : (() => {
          const fake = createFakeAdmin({
            "products/DSK-004": { name: "Item", price: 899, stock: 3 },
            "users/a/cart/DSK-004": { productId: "DSK-004", qty: 3 }, "users/b/cart/DSK-004": { productId: "DSK-004", qty: 3 },
          });
          return createFirestoreStore(fake);
        })();
    await seedAgain.placeOrder({ uid: "a", email: null });
    await assert.rejects(seedAgain.placeOrder({ uid: "b", email: null }), (e) => e.code === "conflict" && /out of stock/.test(e.message));
    assert.equal((await seedAgain.getProduct("DSK-004")).stock, 0, "stock never goes negative");
  });
}

test("firestore store lists products sorted by sku and reads carts", async () => {
  const store = stores.firestore();
  assert.deepEqual((await store.listProducts()).map((p) => p.sku), ["AUD-001", "BAG-003", "DSK-004"]);
  assert.deepEqual(await store.getCart("u1"), [{ sku: "AUD-001", qty: 2 }]);
  assert.equal(await store.getProduct("NOPE"), null);
});

// ---- the HTTP endpoint ----
const tokens = {
  t1: { uid: "u1", email: "a@b.co" },
  t2: { uid: "u2", email: "c@d.co" },
  t3: { uid: "u3", email: "e@f.co" },
  admin: { uid: "u1", email: "a@b.co", admin: true },
};
async function withApi(fn) {
  const store = stores.memory();
  const app = createApp({ verifyToken: async (t) => { if (!tokens[t]) throw new Error("bad"); return tokens[t]; }, store });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  try { await fn(`http://127.0.0.1:${server.address().port}`, store); } finally { server.close(); }
}
const post = (base, token, body) => fetch(`${base}/api/checkout`, {
  method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
});

test("api: checkout requires sign-in", async () => {
  await withApi(async (base) => {
    assert.equal((await post(base, null)).status, 401);
    assert.equal((await post(base, "bogus")).status, 401);
  });
});

const cartRequest = (base, token, path = "", delta) => fetch(`${base}/api/cart${path}`, {
  method: path ? "PATCH" : "GET",
  headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
  body: path ? JSON.stringify({ delta, uid: "u2" }) : undefined,
});

test("api: customers can update their own cart and checkout reads the updated quantity", async () => {
  await withApi(async (base, store) => {
    const added = await cartRequest(base, "t1", "/AUD-001", 1);
    assert.equal(added.status, 200);
    assert.deepEqual(await added.json(), { sku: "AUD-001", qty: 3 });
    assert.deepEqual(await (await cartRequest(base, "t1")).json(), [{ sku: "AUD-001", qty: 3 }]);
    assert.deepEqual(await store.getCart("u2"), [{ sku: "DSK-004", qty: 9 }]);
    assert.equal((await cartRequest(base, "t1", "/BAG-003", 1)).status, 409);
    assert.equal((await post(base, "t1")).status, 201);
    assert.deepEqual(await (await cartRequest(base, "t1")).json(), []);
  });
});

test("api: a promoted admin cannot read, edit or checkout their existing cart", async () => {
  await withApi(async (base, store) => {
    assert.equal((await cartRequest(base, "admin")).status, 403);
    assert.equal((await cartRequest(base, "admin", "/AUD-001", 1)).status, 403);
    assert.equal((await post(base, "admin")).status, 403);
    assert.deepEqual(await store.getCart("u1"), [{ sku: "AUD-001", qty: 2 }]);
    assert.deepEqual(await store.listOrders("u1"), []);
  });
});
test("api: a client cannot choose its own price, items or user", async () => {
  await withApi(async (base, store) => {
    const res = await post(base, "t1", { userId: "u2", total: 1, lines: [{ sku: "AUD-001", qty: 1, price: 1 }] });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.total, 9998, "server-computed total, from the real price and the server-side cart");
    assert.equal((await store.listOrders("u1")).length, 1);
    assert.equal((await store.listOrders("u2")).length, 0, "the spoofed userId was ignored");
  });
});

test("api: empty cart is 400, unavailable stock is 409 with the reasons", async () => {
  await withApi(async (base) => {
    const empty = await post(base, "t3");
    assert.equal(empty.status, 400);
    const short = await post(base, "t2");
    assert.equal(short.status, 409);
    const body = await short.json();
    assert.match(body.error, /only 3 left/);
    assert.equal(body.problems.length, 1);
  });
});

// ---- the live-check script's own logic, run against the fake ----
import { runCheckoutCheck } from "../src/checkoutCheck.js";

test("live checkout check passes against a correct store and restores the data", async () => {
  const fake = createFakeAdmin({ "products/AUD-001": { sku: "AUD-001", name: "H", price: 4999, stock: 14 } });
  const results = await runCheckoutCheck({ admin: fake, store: createFirestoreStore(fake) });
  assert.deepEqual(results.filter((r) => !r.pass).map((r) => r.name), []);
  assert.ok(results.length >= 6);
  assert.equal(fake._data.get("products/AUD-001").stock, 14, "stock restored");
  assert.deepEqual([...fake._data.keys()], ["products/AUD-001"], "no test orders or carts left behind");
});

test("live checkout check catches a store that forgets to reduce stock", async () => {
  const fake = createFakeAdmin({ "products/AUD-001": { sku: "AUD-001", name: "H", price: 4999, stock: 14 } });
  const real = createFirestoreStore(fake);
  const buggy = { ...real, placeOrder: async (args) => { const r = await real.placeOrder(args); fake._data.get("products/AUD-001").stock = 14; return r; } };
  const results = await runCheckoutCheck({ admin: fake, store: buggy });
  assert.ok(results.some((r) => !r.pass && /stock is reduced/.test(r.name)));
});

test("live checkout check explains a missing seed", async () => {
  const fake = createFakeAdmin({});
  await assert.rejects(runCheckoutCheck({ admin: fake, store: createFirestoreStore(fake) }), /npm run seed/);
});
