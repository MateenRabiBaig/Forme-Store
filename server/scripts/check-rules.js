// Proves the Firestore security rules do what they should, against your real project.
//   npm run check:rules
// Needs the seeded catalogue (npm run seed) and the rules published in the Firebase Console.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { runRulesCheck } from "../src/rulesCheck.js";

const webEnv = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/.env");
try {
  if (!fs.existsSync(webEnv)) throw new Error("web/.env not found. Copy web/.env.example to web/.env and fill it in first.");
  const env = dotenv.parse(fs.readFileSync(webEnv));
  const apiKey = env.VITE_FIREBASE_API_KEY;
  const projectId = env.VITE_FIREBASE_PROJECT_ID;
  if (!apiKey || !projectId) throw new Error("VITE_FIREBASE_API_KEY and VITE_FIREBASE_PROJECT_ID must be set in web/.env.");

  console.log(`Checking security rules on project "${projectId}" as a throwaway customer...\n`);
  const results = await runRulesCheck({ apiKey, projectId, sku: "ELE-001" });
  for (const r of results) {
    console.log(`${r.pass ? "[PASS]" : "[FAIL]"} ${r.name}   (expected ${r.expected}, HTTP ${r.status})`);
  }
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) {
    console.log("\nIf the 'allowed' checks fail: run `npm run seed` and make sure the rules from firestore.rules are published.");
    console.log("If a 'denied' check fails, your rules are too open: re-publish firestore.rules exactly as provided.");
    process.exit(1);
  }
} catch (error) {
  console.error(`\n${error.message}\n`);
  process.exit(1);
}
