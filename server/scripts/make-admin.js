// Grant (or remove) the admin role. The role lives in the user's Firebase token as a custom claim,
// which only the Admin SDK can set; a browser cannot grant itself admin.
//   npm run make-admin -- you@example.com
//   npm run make-admin -- you@example.com --remove
import "dotenv/config";
import { initFirebase } from "../src/firebase.js";

const email = process.argv.slice(2).find((a) => !a.startsWith("--"));
const remove = process.argv.includes("--remove");

try {
  if (!email) throw new Error("Usage: npm run make-admin -- you@example.com [--remove]");
  const admin = initFirebase();
  const user = await admin.auth().getUserByEmail(email).catch((e) => {
    if (e.code === "auth/user-not-found") throw new Error(`No user with email ${email}. Create the account in the app first.`);
    throw e;
  });
  const claims = { ...(user.customClaims || {}) };
  if (remove) delete claims.admin; else claims.admin = true;
  await admin.auth().setCustomUserClaims(user.uid, claims);
  console.log(`${email} is now ${remove ? "a customer" : "an admin"}.`);
  console.log("They must sign out and sign in again (or reload the page) for the new role to take effect.");
} catch (error) {
  console.error(`\n${error.message}\n`);
  process.exit(1);
}
