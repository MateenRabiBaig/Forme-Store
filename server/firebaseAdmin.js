import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { config } from "dotenv";
import fs from "fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const serverDirectory = fileURLToPath(new URL(".", import.meta.url));
config({ path: resolve(serverDirectory, ".env") });

const serviceAccount = JSON.parse(
  fs.readFileSync(
    resolve(serverDirectory, process.env.FIREBASE_SERVICE_ACCOUNT_PATH),
    "utf8"
  )
);

const app = initializeApp({
  credential: cert(serviceAccount)
});

export const db = getFirestore(app);
export const auth = getAuth(app);
