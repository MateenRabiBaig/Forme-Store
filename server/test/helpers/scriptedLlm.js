// A scripted stand-in for the model. Each step is either a message, or a function (messages, tools) => message.
// It records every call so tests can assert on exactly what the real model would have been sent.
export const say = (text) => ({ role: "assistant", content: text });
export const calls = (...list) => ({
  role: "assistant", content: null,
  tool_calls: list.map(([name, args, id], i) => ({ id: id ?? `call_${i + 1}`, type: "function",
    function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args ?? {}) } })),
});

export function scriptedLlm(steps) {
  const queue = [...steps];
  const seen = [];
  return {
    seen,
    remaining: () => queue.length,
    async chat({ messages, tools }) {
      seen.push({ messages: structuredClone(messages), tools });
      if (!queue.length) throw new Error("scripted model ran out of steps");
      const step = queue.shift();
      const out = typeof step === "function" ? await step(messages, tools) : step;
      if (out instanceof Error) throw out;
      return out;
    },
  };
}
