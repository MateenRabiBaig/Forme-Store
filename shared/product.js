// The single definition of "a valid product". Used by the server, the admin form
// and the AI tools, so a product that is valid in one place is valid everywhere.

export const CATEGORIES = [
  "Audio", "Desk", "Bags", "Stationery", "Kitchen",
  "Electronics", "Fashion", "Accessories", "Home & Living", "Footwear",
];

const SKU = /^[A-Z]{3}-\d{3}$/;
const clean = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/** Returns { ok: true, value } or { ok: false, errors: string[] }. Never throws on bad input. */
export function validateProduct(input) {
  const errors = [];
  const data = input && typeof input === "object" ? input : {};

  const sku = clean(data.sku).toUpperCase();
  const name = clean(data.name);
  const description = clean(data.description);
  const category = clean(data.category);
  const image = typeof data.image === "string" ? data.image.trim() : data.image;

  if (!SKU.test(sku)) errors.push("sku must look like AUD-001 (three letters, a dash, three digits)");
  if (name.length < 2 || name.length > 80) errors.push("name must be 2 to 80 characters");
  if (description.length > 400) errors.push("description must be at most 400 characters");
  if (!CATEGORIES.includes(category)) errors.push(`category must be one of: ${CATEGORIES.join(", ")}`);
  if (!Number.isInteger(data.price) || data.price < 1 || data.price > 1_000_000) {
    errors.push("price must be a whole number of rupees between 1 and 1,000,000");
  }
  if (!Number.isInteger(data.stock) || data.stock < 0 || data.stock > 10_000) {
    errors.push("stock must be a whole number between 0 and 10,000");
  }
  if (image !== undefined && (typeof image !== "string" ||
    (image !== "" && (image.length > 2048 || !/^https:\/\/[^/\s?#]+(?:[/?#][^\s]*)?$/i.test(image))))) {
    errors.push("image must be an HTTPS URL");
  }

  const rawTags = data.tags ?? [];
  let tags = [];
  if (!Array.isArray(rawTags) || rawTags.length > 8) {
    errors.push("tags must be a list of at most 8 items");
  } else {
    tags = rawTags.map((t) => clean(t).toLowerCase()).filter(Boolean);
    if (tags.some((t) => t.length > 24)) errors.push("each tag must be at most 24 characters");
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, value: {
    sku, name, description, category, price: data.price, stock: data.stock, tags,
    ...(image !== undefined && { image }),
  } };
}
