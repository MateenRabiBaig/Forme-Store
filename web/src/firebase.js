import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { readFirebaseConfig } from "./lib/config.js";

let services = null;

/** Lazily creates the Firebase app. Call only after the config has been checked (see App.jsx). */
export function getFirebase() {
  if (!services) {
    const app = initializeApp(readFirebaseConfig(import.meta.env).config);
    services = { auth: getAuth(app), db: getFirestore(app) };
  }
  return services;
}
