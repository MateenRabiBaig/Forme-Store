import test from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, validateProduct } from "../src/domain/product.js";
import { STORE_PRODUCTS } from "../src/data/photoCatalogue.js";

test("the storefront catalogue has 120 unique, valid products with HTTPS images", () => {
  assert.equal(STORE_PRODUCTS.length, 120);
  assert.equal(new Set(STORE_PRODUCTS.map(({ sku }) => sku)).size, 120);
  const categoryCounts = new Map();
  for (const product of STORE_PRODUCTS) {
    const validated = validateProduct(product);
    assert.equal(validated.ok, true, product.name);
    assert.match(validated.value.image, /^https:\/\/images\.unsplash\.com\/photo-/);
    categoryCounts.set(product.category, (categoryCounts.get(product.category) ?? 0) + 1);
  }
  assert.deepEqual([...categoryCounts.values()], [24, 24, 24, 24, 24]);
});
import { SEED_PRODUCTS } from "../src/data/products.js";

const good = { sku: "aud-010", name: "  Test   Speaker ", description: "Nice", category: "Audio", price: 999, stock: 5, tags: ["Wireless", " BT "] };

test("a valid product is normalised", () => {
  const r = validateProduct(good);
  assert.equal(r.ok, true);
  assert.equal(r.value.sku, "AUD-010");
  assert.equal(r.value.name, "Test Speaker");
  assert.deepEqual(r.value.tags, ["wireless", "bt"]);
});

const bad = [
  [{ sku: "X1" }, /sku/],
  [{ name: "A" }, /name/],
  [{ category: "Toys" }, /category/],
  [{ price: 0 }, /price/],
  [{ price: 10.5 }, /price/],
  [{ price: "100" }, /price/],
  [{ stock: -1 }, /stock/],
  [{ stock: 2.5 }, /stock/],
  [{ description: "x".repeat(401) }, /description/],
  [{ tags: "wireless" }, /tags/],
  [{ tags: Array(9).fill("a") }, /tags/],
];
for (const [change, pattern] of bad) {
  test(`rejects ${JSON.stringify(change).slice(0, 40)}`, () => {
    const r = validateProduct({ ...good, ...change });
    assert.equal(r.ok, false);
    assert.match(r.errors.join(" "), pattern);
  });
}

test("garbage input never throws", () => {
  for (const input of [null, undefined, 5, "x", [], {}]) assert.equal(validateProduct(input).ok, false);
});

test("seed catalogue is valid, unique, and has the edge cases the demo needs", () => {
  const skus = new Set();
  for (const p of SEED_PRODUCTS) {
    const r = validateProduct(p);
    assert.equal(r.ok, true, `${p.sku}: ${r.errors}`);
    assert.equal(skus.has(p.sku), false, `duplicate ${p.sku}`);
    skus.add(p.sku);
  }
  assert.ok(SEED_PRODUCTS.some((p) => p.stock === 0), "needs an out-of-stock item");
  assert.ok(SEED_PRODUCTS.some((p) => p.stock > 0 && p.stock <= 5), "needs a low-stock item");
  assert.ok(CATEGORIES.every((category) =>
    [...SEED_PRODUCTS, ...STORE_PRODUCTS].some((product) => product.category === category)),
  "every supported category is covered by the storefront or demo catalogue");
});
