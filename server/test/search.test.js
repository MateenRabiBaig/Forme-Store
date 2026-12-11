import test from "node:test";
import assert from "node:assert/strict";
import { searchProducts, queryTerms } from "../../shared/search.js";
import { SEED_PRODUCTS } from "../src/data/products.js";

const skus = (list) => list.map((p) => p.sku);
const find = (query, extra = {}) => searchProducts(SEED_PRODUCTS, { query, ...extra });

test("natural phrasing is reduced to the words that matter", () => {
  assert.deepEqual(queryTerms("Show me the cheapest wireless headphones under 3000"), ["wireless", "headphone"]);
  assert.deepEqual(queryTerms(""), []);
});

test("wireless headphones finds earbuds and over-ear headphones, not the wired pair or speaker", () => {
  const found = skus(find("wireless headphones"));
  assert.ok(found.includes("AUD-001") && found.includes("AUD-002"));
  assert.ok(!found.includes("AUD-003"), "wired headphones are not wireless");
  assert.ok(!found.includes("AUD-004"), "a speaker is not headphones");
});

test("singular and plural both match", () => {
  assert.deepEqual(skus(find("earbud")), skus(find("earbuds")));
  assert.ok(find("pens").length >= 2 && find("pen").length === find("pens").length);
});

test("price filters and sorting", () => {
  const cheap = find("wireless headphones", { maxPrice: 3000, sort: "price-asc" });
  assert.deepEqual(skus(cheap), ["AUD-002"]);
  const all = find("", { sort: "price-desc", limit: 3 });
  assert.deepEqual(skus(all), ["DSK-003", "AUD-001", "AUD-003"]);
});

test("category and stock filters", () => {
  assert.ok(find("", { category: "bags" }).every((p) => p.category === "Bags"));
  assert.ok(!skus(find("tote", { inStockOnly: true })).includes("BAG-003"), "out-of-stock tote excluded");
  assert.ok(skus(find("tote")).includes("BAG-003"));
});

test("matching a SKU, a tag and an unknown word", () => {
  assert.deepEqual(skus(find("aud-003")), ["AUD-003"]);
  assert.ok(skus(find("insulated")).includes("KIT-001"));
  assert.deepEqual(find("quantum"), []);
});

test("every query word must match, so extra words narrow rather than widen", () => {
  assert.ok(find("wireless mouse").every((p) => p.sku === "DSK-004"));
  assert.deepEqual(find("wireless zebra"), []);
});

test("an unknown sort falls back to relevance and bad limits are ignored", () => {
  assert.equal(find("pen", { sort: "nonsense" }).length, find("pen").length);
  assert.equal(find("pen", { limit: -1 }).length, find("pen").length);
});

test("an empty search keeps catalogue order; ties never reorder by price", () => {
  assert.deepEqual(skus(find("")), skus(SEED_PRODUCTS));
  assert.deepEqual(skus(find("", { limit: 2 })), ["AUD-001", "AUD-002"]);
});
