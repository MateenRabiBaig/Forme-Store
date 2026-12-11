// Load the demo catalogue into Firestore. Safe to run again: it overwrites the seed products
// (restoring their stock), which is exactly what you want to reset a demo.
//   npm run seed              write/overwrite the seed products
//   npm run seed -- --reset   replace the catalogue, including removing stale products
//   npm run seed -- --dry-run validate the catalogue without connecting to Firestore
import "dotenv/config";
import { initFirebase } from "../src/firebase.js";
import { STORE_PRODUCTS } from "../src/data/photoCatalogue.js";
import { validateProduct } from "../src/domain/product.js";

try {
  const reset = process.argv.includes("--reset");
  const products = STORE_PRODUCTS.map((p) => {
    const result = validateProduct(p);
    if (!result.ok) throw new Error(`Seed product ${p.sku} is invalid: ${result.errors.join("; ")}`);
    return result.value;
  });
  const keep = new Set(products.map((p) => p.sku));
  if (!products.length || keep.size !== products.length) throw new Error("Seed SKUs must be unique and the catalogue must not be empty.");
  if (process.argv.includes("--dry-run")) {
    console.log(`Validated ${products.length} products (${products.filter((p) => p.image).length} with images).`);
    process.exit(0);
  }

  const admin = initFirebase();
  const db = admin.firestore();
  const { FieldValue } = admin.firestore;
  const collection = db.collection("products");
  const stale = reset ? (await collection.get()).docs.filter((doc) => !keep.has(doc.id)) : [];

  // Queue replacement writes first so a failed write cannot leave the old catalogue deleted.
  const operations = [
    ...products.map((product) => (batch) => batch.set(collection.doc(product.sku), {
      ...product, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    })),
    ...stale.map((doc) => (batch) => batch.delete(doc.ref)),
  ];
  const batchSize = 400;
  for (let start = 0; start < operations.length; start += batchSize) {
    const batch = db.batch();
    for (const write of operations.slice(start, start + batchSize)) write(batch);
    await batch.commit();
  }
  console.log(`Seeded ${products.length} products into project "${admin.app().options.projectId}".`);
  if (reset) console.log(`Removed ${stale.length} other product(s).`);
} catch (error) {
  console.error(`\nSeed failed: ${error.message}\n`);
  process.exit(1);
}
