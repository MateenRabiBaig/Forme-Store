import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { initFirebase } from "./firebase.js";
import { createFirestoreStore } from "./store/firestoreStore.js";
import { createAgent } from "./agent/agent.js";
import { createChatClient } from "./agent/llm.js";
import { createToolRegistry } from "./agent/tools.js";
import { createRateLimiter, createSessionStore } from "./agent/sessions.js";

try {
  const admin = initFirebase();
  const store = createFirestoreStore(admin);
  const log = (event, data) => console.log(JSON.stringify({ event, ...data }));
  let agent = null;
  if (process.env.GEMINI_API_KEY) {
    agent = createAgent({
      llm: createChatClient({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite" }),
      registry: createToolRegistry({ store, onDenied: (d) => log("tool_denied", d) }),
      sessions: createSessionStore(), store, storeName: process.env.STORE_NAME || "Fieldnote Supply", log,
    });
  } else {
    console.warn("GEMINI_API_KEY is not set: the shop works, but the assistant is disabled.");
  }
  const app = createApp({
    verifyToken: (token) => admin.auth().verifyIdToken(token),
    store, agent, log, rateLimiter: createRateLimiter({ limit: 15, windowMs: 60_000 }),
  });
  if (process.env.NODE_ENV === "production") {
    const webDist = fileURLToPath(new URL("../../web/dist/", import.meta.url));
    app.use(express.static(webDist));
    app.get("*", (_req, res) => res.sendFile(path.join(webDist, "index.html")));
  }

  const port = Number(process.env.PORT) || 8787;
  const host = process.env.HOST || "127.0.0.1";
  app.listen(port, host, () => console.log(`FORME listening on ${host}:${port}`));
} catch (error) {
  console.error(`\nCannot start the server: ${error.message}\n`);
  process.exit(1);
}
