// The agent: a plain tool-calling loop (no framework). One conversation per signed-in user.
//   user message -> model -> (tool calls -> tool results -> model)* -> reply
// The loop is bounded, a failed turn is rolled back so the conversation never ends up half-written, and the
// model can only reach what the tool registry gives its role.

import { ActionError, runPending } from "./actions.js";
import { publicPending } from "./pending.js";
import { systemPrompt } from "./prompts.js";

export const MAX_INPUT_CHARS = 1000;
export const TURN_LIMIT = 40;          // user messages per conversation before it must be reset
export const HISTORY_LIMIT = 30;       // messages sent to the model (trimmed on a user-message boundary)
const MAX_TOOL_CALLS_PER_STEP = 8;

export class InputError extends Error {}
export class BusyError extends Error {}

const TURN_LIMIT_TEXT = "This conversation has reached its length limit. Start a new one with the reset button.";
const EMPTY_TEXT = "Sorry, I didn't get an answer together. Could you rephrase that?";
const STEP_LIMIT_TEXT = "I couldn't finish that in one go. Please try asking in smaller steps.";

/** Keep the most recent messages, starting at a user message so a tool result never loses its tool call. */
export function trimHistory(history, limit = HISTORY_LIMIT) {
  if (history.length <= limit) return history;
  const start = history.length - limit;
  const boundary = history.findIndex((m, i) => i >= start && m.role === "user");
  return boundary === -1 ? history.slice(-1) : history.slice(boundary);
}

const userTurns = (session) => session.history.filter((m) => m.role === "user" && !m.content?.startsWith("[App notice]")).length;
const traceSummary = (result) => { try { const b = JSON.parse(result.content); return result.ok ? "done" : String(b.error ?? "failed").slice(0, 160); } catch { return result.ok ? "done" : "failed"; } };

export function createAgent({ llm, registry, sessions, store, storeName = "the shop", maxSteps = 6, now = Date.now, log = () => {} }) {
  const expire = (session) => { if (session.pending && now() > session.pending.expiresAt) session.pending = null; };
  const view = (session) => ({ pending: publicPending(session.pending) });

  async function exclusive(session, fn) {
    if (session.busy) throw new BusyError("Still working on your last message. One moment.");
    session.busy = true;
    try { return await fn(); } finally { session.busy = false; }
  }

  function note(session, text, visible) {
    session.history.push({ role: "user", content: `[App notice] ${text}` });
    session.visible.push({ role: "assistant", text: visible });
  }

  return {
    async handleMessage(user, text) {
      const clean = typeof text === "string" ? text.trim() : "";
      if (!clean) throw new InputError("Type a message first.");
      if (clean.length > MAX_INPUT_CHARS) throw new InputError(`Messages are limited to ${MAX_INPUT_CHARS} characters.`);
      const session = sessions.get(user.uid);

      return exclusive(session, async () => {
        expire(session);
        if (userTurns(session) >= TURN_LIMIT) return { reply: TURN_LIMIT_TEXT, trace: [], ...view(session) };

        const checkpoint = { history: session.history.length, visible: session.visible.length, pending: session.pending };
        const trace = [];
        try {
          session.history.push({ role: "user", content: clean });
          session.visible.push({ role: "user", text: clean });
          const system = { role: "system", content: systemPrompt({ role: user.role, storeName }) };
          const tools = registry.schemasFor(user.role);
          const ctx = { uid: user.uid, email: user.email, role: user.role, session, now };
          let reply = null;

          for (let step = 0; step < maxSteps && reply === null; step++) {
            const message = await llm.chat({ messages: [system, ...trimHistory(session.history)], tools });
            session.history.push(message);
            if (!message.tool_calls?.length) { reply = message.content?.trim() || EMPTY_TEXT; break; }

            // Every tool call must be answered, or the history becomes invalid: over-limit calls get an error result.
            for (const [i, call] of message.tool_calls.entries()) {
              const result = i < MAX_TOOL_CALLS_PER_STEP
                ? await registry.execute(call.function.name, call.function.arguments, ctx)
                : { ok: false, content: JSON.stringify({ ok: false, error: "Too many tool calls at once; do fewer." }) };
              session.history.push({ role: "tool", tool_call_id: call.id, content: result.content });
              trace.push({ tool: call.function.name, ok: result.ok, summary: traceSummary(result) });
            }
          }

          if (reply === null) { reply = STEP_LIMIT_TEXT; session.history.push({ role: "assistant", content: reply }); }
          session.visible.push({ role: "assistant", text: reply, trace });
          return { reply, trace, ...view(session) };
        } catch (error) {
          session.history.length = checkpoint.history; // roll the whole turn back: no half-finished tool calls
          session.visible.length = checkpoint.visible;
          session.pending = checkpoint.pending;
          log("agent_error", { uid: user.uid, error: error.message });
          throw error;
        }
      });
    },

    async confirm(user, actionId) {
      const session = sessions.peek(user.uid);
      return exclusive(session ?? { busy: false }, async () => {
        if (session) expire(session);
        const pending = session?.pending;
        if (!pending || pending.id !== actionId) throw new ActionError("gone", "That request is no longer waiting for confirmation.");
        try {
          const done = await runPending({ pending, store, user });
          session.pending = null;
          note(session, `The user pressed Confirm. Done: ${done}`, done);
          log("action_confirmed", { uid: user.uid, kind: pending.kind });
          return { reply: done, ok: true, pending: null };
        } catch (error) {
          if (!(error instanceof ActionError) || error.code === "forbidden") throw error;
          session.pending = null; // stale or impossible now: drop it so it cannot be retried blindly
          const text = `That could not be completed: ${error.message}`;
          note(session, `The user pressed Confirm but it failed: ${error.message}`, text);
          return { reply: text, ok: false, pending: null };
        }
      });
    },

    async cancel(user, actionId) {
      const session = sessions.peek(user.uid);
      const pending = session?.pending;
      if (!pending || pending.id !== actionId) throw new ActionError("gone", "That request is no longer waiting for confirmation.");
      session.pending = null;
      note(session, `The user cancelled: ${pending.summary}`, "Cancelled. Nothing was changed.");
      return { reply: "Cancelled. Nothing was changed.", ok: true, pending: null };
    },

    state(user) {
      const session = sessions.peek(user.uid);
      if (!session) return { messages: [], pending: null };
      expire(session);
      return { messages: session.visible.map(({ role, text, trace }) => ({ role, text, ...(trace ? { trace } : {}) })), ...view(session) };
    },

    reset(user) { sessions.reset(user.uid); },
  };
}
