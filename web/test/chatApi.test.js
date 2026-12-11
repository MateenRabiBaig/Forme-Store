import { describe, expect, it, vi } from "vitest";
import { confirmAction, sendChat } from "../src/lib/chatApi.js";

const reply = (status, body) => vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });

describe("chatApi", () => {
  it("posts JSON with the bearer token", async () => {
    const f = reply(200, { reply: "hi" });
    expect(await sendChat("tok", "hello", f)).toEqual({ ok: true, data: { reply: "hi" } });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/chat");
    expect(init.headers.authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual({ message: "hello" });
  });
  it("sends the action id when confirming", async () => {
    const f = reply(200, {});
    await confirmAction("tok", "p1", f);
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ actionId: "p1" });
  });
  it("returns the server's message, and a friendly one when nothing answers", async () => {
    expect(await sendChat("t", "x", reply(429, { error: "Too many messages." }))).toMatchObject({ ok: false, error: "Too many messages.", status: 429 });
    expect((await sendChat("t", "x", reply(502, {}))).error).toMatch(/cannot reach the server/i);
    expect((await sendChat("t", "x", vi.fn().mockRejectedValue(new Error("down")))).error).toMatch(/cannot reach the server/i);
  });
});
