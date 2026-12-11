// Runs a real order through your Firestore project and verifies the result, then restores everything.
//   npm run check:checkout        (needs: npm run seed)
import "dotenv/config";
import { initFirebase } from "../src/firebase.js";
import { createFirestoreStore } from "../src/store/firestoreStore.js";
import { runCheckoutCheck } from "../src/checkoutCheck.js";

try {
  const admin = initFirebase();
  console.log(`Running a test order on project "${admin.app().options.projectId}" (changes are undone afterwards)...\n`);
  const results = await runCheckoutCheck({ admin, store: createFirestoreStore(admin), sku: "ELE-001" });
  for (const r of results) console.log(`${r.pass ? "[PASS]" : "[FAIL]"} ${r.name}${r.detail ? `   (${r.detail})` : ""}`);
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) process.exit(1);
} catch (error) {
  console.error(`\n${error.message}\n`);
  process.exit(1);
}
