"use strict";

const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { test, before, after } = require("node:test");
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

before(async () => {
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

after(() => { if (server && !server.killed) server.kill(); });

test("health endpoint is public", async () => {
  const response = await fetch(baseUrl + "/health");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
});

test("protected routes reject missing token", async () => {
  const response = await fetch(baseUrl + "/v1/bot/state");
  assert.equal(response.status, 401);
});

test("command can be queued and retrieved with token", async () => {
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const queued = await fetch(baseUrl + "/v1/bot/commands", { method: "POST", headers, body: JSON.stringify({ command: "follow" }) });
  assert.equal(queued.status, 202);
  const result = await fetch(baseUrl + "/v1/bot/commands/next", { headers });
  const body = await result.json();
  assert.equal(body.command.command, "follow");
});

test("unknown commands are rejected", async () => {
  const response = await fetch(baseUrl + "/v1/bot/commands", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ command: "admin" })
  });
  assert.equal(response.status, 400);
});
