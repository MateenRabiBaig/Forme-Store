// Talk to the assistant in the terminal.
//   npm run chat                                  safe: an in-memory shop, nothing real is touched
//   npm run chat -- --role admin                  same, as an admin
//   npm run chat -- --live --email you@mail.com   LIVE: acts on your real Firestore as that user
import "dotenv/config";
import readline from "node:readline";
import { createAgent } from "../src/agent/agent.js";
import { createChatClient } from "../src/agent/llm.js";
import { createSessionStore } from "../src/agent/sessions.js";
import { createToolRegistry } from "../src/agent/tools.js";
import { runCli } from "../src/cli.js";
import { SEED_PRODUCTS } from "../src/data/products.js";
import { createMemoryStore } from "../src/store/memoryStore.js";

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i === -1 ? undefined : process.argv[i + 1]; };
const flag = (name) => process.argv.includes(`--${name}`);

try {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set. Add it to server/.env (free key: https://aistudio.google.com/apikey).");
  let store, user;
  if (flag("live")) {
    const email = arg("email");
    if (!email) throw new Error("Live mode needs --email, e.g. npm run chat -- --live --email you@example.com");
    const { initFirebase } = await import("../src/firebase.js");
    const { createFirestoreStore } = await import("../src/store/firestoreStore.js");
    const admin = initFirebase();
    const record = await admin.auth().getUserByEmail(email).catch(() => { throw new Error(`No account with email ${email}. Create it in the app first.`); });
    user = { uid: record.uid, email, role: record.customClaims?.admin === true ? "admin" : "customer" };
    store = createFirestoreStore(admin);
    console.log(`\nLIVE MODE: changes are written to your real Firestore project "${admin.app().options.projectId}".\n`);
  } else {
    const role = arg("role") === "admin" ? "admin" : "customer";
    user = { uid: "cli-user", email: `${role}@example.com`, role };
    store = createMemoryStore({ products: SEED_PRODUCTS });
    console.log("\nIn-memory shop: nothing real is touched. Changes disappear when you quit.\n");
  }
  const agent = createAgent({
    llm: createChatClient({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite" }),
    registry: createToolRegistry({ store }), sessions: createSessionStore(), store, storeName: process.env.STORE_NAME || "Fieldnote Supply",
  });
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: "you> " });
  async function* lines() { rl.prompt(); for await (const line of rl) { yield line; rl.prompt(); } }
  await runCli({ lines: lines(), print: (text) => console.log(text), agent, user, store });
  rl.close();
} catch (error) {
  console.error(`\n${error.message}\n`);
  process.exit(1);
}
