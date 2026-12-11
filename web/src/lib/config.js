const REQUIRED = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_APP_ID",
];

/** Reads the Firebase settings from Vite's env object and reports which required ones are missing. */
export function readFirebaseConfig(env) {
  const missing = REQUIRED.filter((key) => !String(env[key] ?? "").trim());
  return {
    missing,
    config: {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
    },
  };
}

export const STORE_NAME = (import.meta.env?.VITE_STORE_NAME || "Fieldnote Supply").trim();
