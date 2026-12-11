// Catalogue search shared by the shop's search box and the AI assistant, so both rank results the same way.
// Plain code on purpose: at a few hundred products a scoring loop is instant, explainable and testable.

const STOPWORDS = new Set([
  "a", "an", "the", "for", "with", "and", "or", "of", "to", "in", "on", "me", "my", "i", "some", "any",
  "show", "find", "get", "want", "need", "looking", "please", "good", "best", "under", "below", "above", "over",
  "than", "less", "more", "cheap", "cheapest", "rs", "rupees", "inr", "that", "is", "are", "do", "you", "have",
]);

const words = (text) => String(text ?? "").toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];
// "headphones" and "headphone" should match each other: strip one trailing "s", but not from "wireless" or "glass".
const stem = (w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** Turns free text into the words that carry meaning ("cheap wireless headphones under 3000" -> wireless, headphones). */
export function queryTerms(query) {
  return words(query).filter((w) => !STOPWORDS.has(w) && !/^\d+$/.test(w)).map(stem);
}

function fieldScore(terms, fieldText, weight) {
  const fieldWords = words(fieldText).map(stem);
  let score = 0;
  for (const term of terms) if (fieldWords.some((w) => w === term || w.startsWith(term))) score += weight;
  return score;
}

/** How well a product matches the terms, or 0 if any term matches nowhere (every term must match somewhere). */
export function scoreProduct(product, terms) {
  if (!terms.length) return 1;
  const parts = [
    [product.name, 4], [(product.tags || []).join(" "), 3], [product.category, 3], [product.sku, 3], [product.description, 1],
  ];
  let total = 0;
  for (const term of terms) {
    const best = Math.max(...parts.map(([text, weight]) => fieldScore([term], text, weight)));
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

/**
 * @param {object[]} products
 * @param {{query?:string, category?:string, minPrice?:number, maxPrice?:number, inStockOnly?:boolean,
 *          sort?:"relevance"|"price-asc"|"price-desc"|"name", limit?:number}} options
 */
export function searchProducts(products, options = {}) {
  const { query = "", category, minPrice, maxPrice, inStockOnly = false, sort = "relevance", limit } = options;
  const terms = queryTerms(query);
  let results = products
    .map((product, index) => ({ product, index, score: scoreProduct(product, terms) }))
    .filter(({ product, score }) =>
      score > 0 &&
      (!category || product.category.toLowerCase() === String(category).toLowerCase()) &&
      (!Number.isFinite(minPrice) || product.price >= minPrice) &&
      (!Number.isFinite(maxPrice) || product.price <= maxPrice) &&
      (!inStockOnly || product.stock > 0));

  const byName = (a, b) => a.product.name.localeCompare(b.product.name);
  const sorters = {
    // Ties keep catalogue order, so an empty search shows the catalogue as stored; ask for a price sort explicitly.
    relevance: (a, b) => b.score - a.score || a.index - b.index,
    "price-asc": (a, b) => a.product.price - b.product.price || byName(a, b),
    "price-desc": (a, b) => b.product.price - a.product.price || byName(a, b),
    name: byName,
  };
  results.sort(sorters[sorters[sort] ? sort : "relevance"]);
  if (Number.isInteger(limit) && limit > 0) results = results.slice(0, limit);
  return results.map(({ product }) => product);
}
