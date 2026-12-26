"use strict";

const http = require("node:http");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const API_TOKEN = process.env.BACON_API_TOKEN || "";
const MAX_BODY = 16 * 1024;
const MAX_QUEUE = 100;
const ALLOWED_COMMANDS = new Set(["follow", "stop", "assist", "collect_request"]);
const ALLOWED_STATUSES = new Set(["idle", "following", "assisting", "working", "error"]);

let botState = { status: "idle", lastSeen: null, note: "API connected; game integration not configured." };
let commandQueue = [];
let nextCommandId = 1;

function send(res, status, data) {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  res.end(JSON.stringify(data));
}

function authorized(req) {
  if (!API_TOKEN) return false;
  const supplied = req.headers.authorization || "";
  const expected = "Bearer " + API_TOKEN;
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    let settled = false;
    req.on("data", chunk => {
      if (settled) return;
      raw += chunk;
      if (Buffer.byteLength(raw) > MAX_BODY) {
        settled = true;
        reject(new Error("Body too large"));
        req.resume();
      }
    });
    req.on("end", () => {
      if (settled) return;
      try {
        const value = raw ? JSON.parse(raw) : {};
        if (!value || typeof value !== "object" || Array.isArray(value)) {
          throw new Error("JSON body must be an object");
        }
        settled = true;
        resolve(value);
      } catch (error) {
        settled = true;
        reject(new Error(error.message === "JSON body must be an object" ? error.message : "Invalid JSON"));
      }
    });
    req.on("error", error => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    });
  });
}

async function handle(req, res) {
  let url;
  try {
    url = new URL(req.url, "http://localhost");
  } catch {
    return send(res, 400, { error: "Invalid URL" });
  }

  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true, service: "bacon-player2-api", integration: "not-configured" });
  }

  if (!authorized(req)) {
    return send(res, 401, { error: "Unauthorized. Configure BACON_API_TOKEN and send it as a Bearer token." });
  }

  if (req.method === "GET" && url.pathname === "/v1/bot/state") {
    return send(res, 200, { ...botState, queuedCommands: commandQueue.length });
  }

  if (req.method === "POST" && url.pathname === "/v1/bot/commands") {
    try {
      const body = await readJson(req);
      if (!ALLOWED_COMMANDS.has(body.command)) {
        return send(res, 400, { error: "Unsupported command", allowed: [...ALLOWED_COMMANDS] });
      }
      if (commandQueue.length >= MAX_QUEUE) {
        return send(res, 429, { error: "Command queue is full" });
      }
      const item = { id: nextCommandId++, command: body.command, createdAt: new Date().toISOString() };
      commandQueue.push(item);
      return send(res, 202, {
        accepted: true,
        command: item,
        note: "Queued only; it must be acknowledged after a permitted integration receives it."
      });
    } catch (error) {
      return send(res, error.message === "Body too large" ? 413 : 400, { error: error.message });
    }
  }

  if (req.method === "GET" && url.pathname === "/v1/bot/commands/next") {
    // Delivery is non-destructive. The integration must ACK after receiving the command.
    return send(res, 200, { command: commandQueue[0] || null });
  }

  const ackMatch = url.pathname.match(/^\/v1\/bot\/commands\/(\d+)\/ack$/);
  if (req.method === "POST" && ackMatch) {
    const id = Number(ackMatch[1]);
    const index = commandQueue.findIndex(item => item.id === id);
    if (index === -1) return send(res, 404, { error: "Pending command not found" });
    const [acknowledged] = commandQueue.splice(index, 1);
    return send(res, 200, { acknowledged: true, command: acknowledged });
  }

  if (req.method === "POST" && url.pathname === "/v1/bot/state") {
    try {
      const body = await readJson(req);
      if (!ALLOWED_STATUSES.has(body.status)) return send(res, 400, { error: "Invalid status" });
      botState = {
        status: body.status,
        lastSeen: new Date().toISOString(),
        note: typeof body.note === "string" ? body.note.slice(0, 200) : ""
      };
      return send(res, 200, { ok: true, ...botState });
    } catch (error) {
      return send(res, error.message === "Body too large" ? 413 : 400, { error: error.message });
    }
  }

  return send(res, 404, { error: "Not found" });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(error => {
    console.error("Request failed:", error);
    send(res, 500, { error: "Internal server error" });
  });
});

if (!API_TOKEN) console.warn("WARNING: Set BACON_API_TOKEN before exposing this API.");
server.listen(PORT, "0.0.0.0", () => console.log("Bacon Player 2 API listening on port " + PORT));

function shutdown() {
  server.close(() => process.exit(0));
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
