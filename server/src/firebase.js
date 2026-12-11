import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import admin from "firebase-admin";

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Initialise the Admin SDK from the service-account key file. Throws a readable error if it is missing. */
export function initFirebase() {
  if (admin.apps.length) return admin;
  const keyPath = path.resolve(
    serverDir,
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      "./serviceAccountKey.json"
  );
  if (!fs.existsSync(keyPath)) {
    throw new Error(
      `Service account key not found at ${keyPath}.\n` +
        "Firebase Console > Project settings > Service accounts > Generate new private key, " +
        "then save the file as server/serviceAccountKey.json."
    );
  }
  let key;
  try {
    key = JSON.parse(fs.readFileSync(keyPath, "utf8"));
  } catch {
    throw new Error(`${keyPath} is not valid JSON. Download the key again from the Firebase Console.`);
  }
  admin.initializeApp({ credential: admin.credential.cert(key), projectId: key.project_id });
  return admin;
}
