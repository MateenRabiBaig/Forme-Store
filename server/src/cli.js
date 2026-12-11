// The terminal chat loop, separated from the keyboard so it can be tested. `lines` is any async iterable of input.
import { ActionError } from "./agent/actions.js";
import { BusyError, InputError } from "./agent/agent.js";
import { LLMError } from "./agent/llm.js";

export const HELP = [
  "Type a message to talk to the assistant.",
  "  /confirm   approve the action the assistant prepared",
  "  /cancel    discard it",
  "  /cart      show your cart straight from the data (not from the assistant)",
  "  /reset     start a new conversation",
  "  /quit      leave",
].join("\n");

export async function runCli({ lines, print, agent, user, store }) {
  print(`Signed in as ${user.email} (${user.role}). Type /help for commands.`);
  const pendingNow = () => agent.state(user).pending;

  for await (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    try {
      if (line === "/quit") break;
      if (line === "/help") { print(HELP); continue; }
      if (line === "/reset") { agent.reset(user); print("New conversation."); continue; }
      if (line === "/cart") {
        const cart = await store.getCart(user.uid);
        print(cart.length ? cart.map((l) => `  ${l.qty} x ${l.sku}`).join("\n") : "  (empty)");
        continue;
      }
      if (line === "/confirm" || line === "/cancel") {
        const pending = pendingNow();
        if (!pending) { print("Nothing is waiting for confirmation."); continue; }
        const result = await agent[line.slice(1)](user, pending.id);
        print(`\nassistant> ${result.reply}\n`);
        continue;
      }
      if (line.startsWith("/")) { print("Unknown command. Type /help."); continue; }

      const result = await agent.handleMessage(user, line);
      for (const t of result.trace) print(`  · ${t.tool} ${t.ok ? "ok" : `failed: ${t.summary}`}`);
      print(`\nassistant> ${result.reply}\n`);
      if (result.pending) print(`  [waiting for you] ${result.pending.summary}\n  Type /confirm to approve or /cancel to discard.\n`);
    } catch (error) {
      if (error instanceof InputError || error instanceof BusyError || error instanceof ActionError) print(`! ${error.message}`);
      else if (error instanceof LLMError) print(`! The assistant could not answer (${error.kind}): ${error.message}`);
      else throw error;
    }
  }
}
