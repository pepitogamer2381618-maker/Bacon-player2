"use strict";

const { spawn } = require("node:child_process");
const { once } = require("node:events");
const test = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");

const token = "test-token-for-local-smoke-test";
let server;
let baseUrl;

async function freePort() {
  const socket = net.createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}

async function api(path, options = {}) {
  return fetch(baseUrl + path, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.auth === false ? {} : { Authorization: `Bearer ${token}` }),
      ...options.headers
    }
  });
}

test.before(async () => {
  const port = await freePort();
  server = spawn(process.execPath, ["server.js"], {
    cwd: __dirname + "/..",
    env: { ...process.env, PORT: String(port), BACON_API_TOKEN: token },
    stdio: ["ignore", "pipe", "pipe"]
  });
  baseUrl = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch(baseUrl + "/health");
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("API did not start");
});

test.after(() => {
  if (server && !server.killed) server.kill();
});

test("health endpoint is public", async () => {
  const response = await api("/health", { auth: false });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
});

test("protected routes reject missing token", async () => {
  const response = await api("/v1/bot/state", { auth: false });
  assert.equal(response.status, 401);
});

test("commands remain queued until explicitly acknowledged", async () => {
  const queued = await api("/v1/bot/commands", {
    method: "POST",
    body: JSON.stringify({ command: "follow" })
  });
  assert.equal(queued.status, 202);
  const queuedBody = await queued.json();
  const id = queuedBody.command.id;

  const firstDelivery = await api("/v1/bot/commands/next");
  const secondDelivery = await api("/v1/bot/commands/next");
  assert.equal((await firstDelivery.json()).command.id, id);
  assert.equal((await secondDelivery.json()).command.id, id);

  const ack = await api(`/v1/bot/commands/${id}/ack`, { method: "POST" });
  assert.equal(ack.status, 200);
  assert.equal((await ack.json()).acknowledged, true);

  const empty = await api("/v1/bot/commands/next");
  assert.equal((await empty.json()).command, null);
});

test("unknown commands are rejected", async () => {
  const response = await api("/v1/bot/commands", {
    method: "POST",
    body: JSON.stringify({ command: "admin" })
  });
  assert.equal(response.status, 400);
});

test("malformed JSON is rejected cleanly", async () => {
  const response = await api("/v1/bot/commands", {
    method: "POST",
    body: "{not-json"
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "Invalid JSON");
});

test("state validates status and limits note length", async () => {
  const invalid = await api("/v1/bot/state", {
    method: "POST",
    body: JSON.stringify({ status: "hacked" })
  });
  assert.equal(invalid.status, 400);

  const valid = await api("/v1/bot/state", {
    method: "POST",
    body: JSON.stringify({ status: "following", note: "x".repeat(300) })
  });
  assert.equal(valid.status, 200);
  assert.equal((await valid.json()).note.length, 200);
});
