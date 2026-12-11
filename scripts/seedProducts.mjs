import "dotenv/config";
import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import fs from "fs";
import path from "path";
import { catalogue, getDescription, images, priceRanges } from "../server/src/data/photoCatalogue.js";

const serviceAccountPath = path.resolve(
  process.cwd(),
  process.env.FIREBASE_SERVICE_ACCOUNT_PATH
);

const serviceAccount = JSON.parse(
  fs.readFileSync(serviceAccountPath, "utf8")
);

initializeApp({
  credential: cert(serviceAccount)
});

const db = getFirestore();

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const randomNumber = (min, max) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const randomItem = (array) =>
  array[randomNumber(0, array.length - 1)];

const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function getImage(category) {
  const photoId = randomItem(images[category]);

  return `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=900&q=85`;
}

// --------------------------------------------------
// GENERATE PRODUCTS
// --------------------------------------------------

function generateProducts() {
  const products = [];

  for (const [category, names] of Object.entries(catalogue)) {
    const [minPrice, maxPrice] = priceRanges[category];

    names.forEach((name, index) => {
      const slug = slugify(`${category}-${name}`);

      const price = randomNumber(
        minPrice,
        maxPrice
      );

      products.push({
        id: `seed-${slug}`,

        name,

        description: getDescription(name, category),

        price,

        category,

        image: getImage(category),

        stock: randomNumber(0, 50),

        featured: index < 4 || Math.random() > 0.85,

        createdAt: FieldValue.serverTimestamp(),

        seeded: true
      });
    });
  }

  return products;
}

// --------------------------------------------------
// SEED FIRESTORE
// --------------------------------------------------

async function seedDatabase() {
  try {
    console.log("Starting product seeding...");

    const products = generateProducts();

    console.log(`Generated ${products.length} products.`);

    let batch = db.batch();
    let batchCount = 0;
    let added = 0;
    let skipped = 0;

    for (const product of products) {
      const productRef = db.collection("products").doc(product.id);

      // Prevent duplicate insertion.
      const existing = await productRef.get();

      if (existing.exists) {
        skipped++;
        continue;
      }

      const { id, ...productData } = product;

      batch.set(productRef, productData);

      batchCount++;
      added++;

      // Firestore batch limit is 500 writes.
      if (batchCount === 400) {
        await batch.commit();

        console.log(`Uploaded ${added} products...`);

        batch = db.batch();
        batchCount = 0;
      }
    }

    if (batchCount > 0) {
      await batch.commit();
    }

    console.log("--------------------------------");
    console.log("PRODUCT SEEDING COMPLETED");
    console.log("--------------------------------");
    console.log(`Generated: ${products.length}`);
    console.log(`Added: ${added}`);
    console.log(`Skipped: ${skipped}`);
    console.log("--------------------------------");

  } catch (error) {
    console.error("Seeding failed:", error);
  }
}

seedDatabase();
