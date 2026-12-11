// Runs the assistant against the REAL model on an in-memory shop (no Firebase, nothing real is touched).
//   npm run eval:agent                 all cases
//   npm run eval:agent -- --only cart  cases whose name contains "cart"
//   npm run eval:agent -- --delay 6000 wait longer between cases (free-tier rate limits)
import "dotenv/config";
import { createChatClient, LLMError } from "../src/agent/llm.js";
import { runCase } from "../src/agent/evaluation.js";
import { CASES } from "../eval/cases.js";

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i === -1 ? fallback : process.argv[i + 1]; };

if (!process.env.GEMINI_API_KEY) {
  console.error("\nGEMINI_API_KEY is not set. Add it to server/.env (free key: https://aistudio.google.com/apikey).\n");
  process.exit(1);
}
const only = arg("only", "").toLowerCase();
const delay = Number(arg("delay", 4000));
const cases = CASES.filter((c) => c.name.toLowerCase().includes(only));
const llm = createChatClient({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite" });
console.log(`Model: ${llm.model}. Running ${cases.length} case(s) on an in-memory shop.\n`);

let passed = 0, errors = 0, streak = 0;
for (const testCase of cases) {
  try {
    const { failures, replies } = await runCase(testCase, { llm });
    streak = 0;
    if (failures.length) {
      console.log(`[FAIL ] ${testCase.name}`);
      failures.forEach((f) => console.log(`        - ${f}`));
      console.log(`        reply: ${JSON.stringify((replies.at(-1) ?? "").slice(0, 300))}`);
    } else { passed += 1; console.log(`[PASS ] ${testCase.name}`); }
  } catch (error) {
    errors += 1; streak += 1;
    console.log(`[ERROR] ${testCase.name}\n        ${error instanceof LLMError ? `model call failed (${error.kind}): ${error.message}` : error.message}`);
    if (streak >= 2) { console.log("\nStopping: the model is unreachable or rate-limited, so nothing was tested.\nCheck your key and connection with `npm run chat -- --memory`, wait a minute, and retry."); process.exit(2); }
  }
  await new Promise((r) => setTimeout(r, delay));
}
console.log(`\npassed ${passed}/${cases.length}  (${Math.round((100 * passed) / (cases.length || 1))}%)`);
if (errors) { console.log(`INCONCLUSIVE: ${errors} case(s) hit model errors and count as not passed. Re-run them with --only.`); process.exit(2); }
process.exit(passed / cases.length >= 0.9 ? 0 : 1);
