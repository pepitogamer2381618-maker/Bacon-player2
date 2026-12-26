"use strict";

const http = require("node:http");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const API_TOKEN = process.env.BACON_API_TOKEN || "";
const MAX_BODY = 16 * 1024;
const ALLOWED_COMMANDS = new Set(["follow", "stop", "assist", "collect_request"]);

let botState = { status: "idle", lastSeen: null, note: "API connected; game integration not configured." };
let commandQueue = [];
let nextCommandId = 1;

function send(res, status, data) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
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
    req.on("data", chunk => {
      raw += chunk;
      if (Buffer.byteLength(raw) > MAX_BODY) { reject(new Error("Body too large")); req.destroy(); }
    });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true, service: "bacon-player2-api", integration: "not-configured" });
  }
  if (!authorized(req)) return send(res, 401, { error: "Unauthorized. Configure BACON_API_TOKEN and send it as a Bearer token." });

  if (req.method === "GET" && url.pathname === "/v1/bot/state") {
    return send(res, 200, { ...botState, queuedCommands: commandQueue.length });
  }

  if (req.method === "POST" && url.pathname === "/v1/bot/commands") {
    try {
      const body = await readJson(req);
      if (!ALLOWED_COMMANDS.has(body.command)) return send(res, 400, { error: "Unsupported command", allowed: [...ALLOWED_COMMANDS] });
      if (commandQueue.length >= 100) return send(res, 429, { error: "Command queue is full" });
      const item = { id: nextCommandId++, command: body.command, createdAt: new Date().toISOString() };
      commandQueue.push(item);
      return send(res, 202, { accepted: true, command: item, note: "Queued only; a permitted game integration must execute it." });
    } catch (error) { return send(res, 400, { error: error.message }); }
  }

  if (req.method === "GET" && url.pathname === "/v1/bot/commands/next") {
    const command = commandQueue.shift() || null;
    return send(res, 200, { command });
  }

  if (req.method === "POST" && url.pathname === "/v1/bot/state") {
    try {
      const body = await readJson(req);
      const allowedStatuses = new Set(["idle", "following", "assisting", "working", "error"]);
      if (!allowedStatuses.has(body.status)) return send(res, 400, { error: "Invalid status" });
      botState = { status: body.status, lastSeen: new Date().toISOString(), note: typeof body.note === "string" ? body.note.slice(0, 200) : "" };
      return send(res, 200, { ok: true, ...botState });
    } catch (error) { return send(res, 400, { error: error.message }); }
  }

  return send(res, 404, { error: "Not found" });
});

if (!API_TOKEN) console.warn("WARNING: Set BACON_API_TOKEN before exposing this API.");
server.listen(PORT, "0.0.0.0", () => console.log("Bacon Player 2 API listening on port " + PORT));
