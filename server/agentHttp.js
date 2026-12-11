import { auth, db } from "./firebaseAdmin.js";
import { runAgent } from "./agent.js";

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function authenticate(req, res) {
  try {
    const header = req.headers.authorization || "";
    const token = header.replace("Bearer ", "");

    if (!token) {
      sendJson(res, 401, {
        error: "Authentication required"
      });
      return;
    }

    const decoded = await auth.verifyIdToken(token);

    const userSnap = await db.collection("users")
      .doc(decoded.uid)
      .get();

    if (!userSnap.exists) {
      sendJson(res, 403, {
        error: "User profile not found"
      });
      return;
    }

    return {
      uid: decoded.uid,
      ...userSnap.data()
    };

  } catch {
    sendJson(res, 401, {
      error: "Invalid authentication token"
    });
  }
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 100 * 1024) {
      req.resume();
      return undefined;
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function handleAgentRequest(req, res) {
  const pathname = req.url.split("?")[0];
  if (req.method === "GET" && pathname === "/health") {
    return sendJson(res, 200, { status: "ok" });
  }
  if (req.method !== "POST" || pathname !== "/api/agent") {
    return sendJson(res, 404, { error: "Not found" });
  }

  const user = await authenticate(req, res);
  if (!user) return;

  const body = await readJson(req).catch(() => undefined);
  const { message, confirmedAction } = body ?? {};
  if (typeof message !== "string" || !message.trim() || message.length > 2000) {
    return sendJson(res, 400, { error: "Please provide a valid message." });
  }

  try {
    const reply = await runAgent(message.trim(), user, confirmedAction);
    sendJson(res, 200, { reply });
  } catch (error) {
    console.error("Agent error:", error);

    sendJson(res, 500, {
      error: "The assistant couldn't process your request."
    });
  }
}
