// Chat client for Gemini through its OpenAI-compatible endpoint (free tier, same key as the Shellsort project).
// It returns a clean assistant message and turns provider failures into errors the rest of the app can explain.
export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";

export class LLMError extends Error {
  /** kind: "busy" | "auth" | "model" | "network" | "bad_response" | "bad_request" */
  constructor(kind, message) { super(message); this.name = "LLMError"; this.kind = kind; }
}

const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined));

/**
 * Keeps only what must be sent back to the API, preserving provider extras on tool calls.
 * Gemini attaches a "thought signature" to tool calls (under extra_content) and requires it to be returned
 * with the conversation, so unknown fields on tool calls are kept rather than rebuilt from a fixed list.
 */
export function cleanAssistantMessage(raw) {
  const message = { role: "assistant", content: typeof raw.content === "string" ? raw.content : null };
  if (Array.isArray(raw.tool_calls) && raw.tool_calls.length) {
    message.tool_calls = raw.tool_calls.map((call) => compact({
      ...call, type: "function", function: { name: call.function?.name, arguments: call.function?.arguments ?? "{}" },
    }));
  }
  if (raw.extra_content) message.extra_content = raw.extra_content;
  return message;
}

export function createChatClient({
  apiKey, model, baseURL = GEMINI_BASE_URL, client, retryDelayMs = 2500, sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  async function complete(payload) {
    if (client) return client.chat.completions.create(payload);

    const response = await fetch(`${baseURL.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(40_000),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const message = body?.error?.message ?? response.statusText;
      throw Object.assign(new Error(message), { status: response.status });
    }
    return body;
  }

  async function once(messages, tools) {
    const response = await complete(compact({
      model, messages, temperature: 0.2, tools: tools?.length ? tools : undefined, tool_choice: tools?.length ? "auto" : undefined,
    }));
    const raw = response?.choices?.[0]?.message;
    if (!raw) throw new LLMError("bad_response", "The AI service returned an empty response.");
    return cleanAssistantMessage(raw);
  }

  return {
    model,
    async chat({ messages, tools }) {
      for (let attempt = 0; ; attempt++) {
        try {
          return await once(messages, tools);
        } catch (error) {
          if (error instanceof LLMError) throw error;
          const status = error?.status;
          if ((status === 429 || status === 503 || status === 500) && attempt === 0) { await sleep(retryDelayMs); continue; }
          if (status === 429 || status === 503 || status === 500) throw new LLMError("busy", "The AI service is busy right now.");
          if (status === 401 || status === 403) throw new LLMError("auth", "The AI service rejected the API key.");
          if (status === 404) throw new LLMError("model", `The model "${model}" was not found. Google retires models from time to time: set GEMINI_MODEL to a current free model.`);
          if (status === 400) throw new LLMError("bad_request", `The AI service rejected the request: ${String(error.message).slice(0, 300)}`);
          throw new LLMError("network", "Could not reach the AI service.");
        }
      }
    },
  };
}
