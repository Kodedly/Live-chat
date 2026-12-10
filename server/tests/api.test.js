import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { io as connectClient } from "socket.io-client";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET ||= "test-secret-for-tests-only";

// Safety guard: never run against your real development database
if (!/test/i.test(process.env.DATABASE_URL || "")) {
  throw new Error(
    "Refusing to run: set DATABASE_URL to a database with 'test' in its name (for example chatapp_test)"
  );
}

// Imported after the environment is set up
const { httpServer, io } = await import("../server.js");
const { default: pool } = await import("../db.js");

let baseUrl;
const run = Date.now().toString(36);
const alice = { username: `alice_${run}`, password: "password123" };
const bob = { username: `bob_${run}`, password: "password123" };
let aliceToken;
let bobToken;
let room;

async function request(path, { method = "GET", token, body } = {}) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = connectClient(baseUrl, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
    });
    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", (err) => {
      socket.close();
      reject(err);
    });
  });
}

const emitAck = (socket, event, ...args) =>
  new Promise((resolve) => socket.emit(event, ...args, resolve));

const waitFor = (socket, event) =>
  new Promise((resolve) => socket.once(event, resolve));

before(async () => {
  await new Promise((resolve) => httpServer.listen(0, resolve));
  baseUrl = `http://localhost:${httpServer.address().port}`;
});

after(async () => {
  await new Promise((resolve) => io.close(resolve));
  await pool.end();
});

test("health check reaches the database", async () => {
  const { status, data } = await request("/health");
  assert.equal(status, 200);
  assert.equal(data.status, "ok");
});

test("registers users and rejects duplicate usernames", async () => {
  const a = await request("/api/auth/register", { method: "POST", body: alice });
  assert.equal(a.status, 201);
  assert.ok(a.data.token);
  aliceToken = a.data.token;

  const b = await request("/api/auth/register", { method: "POST", body: bob });
  assert.equal(b.status, 201);
  bobToken = b.data.token;

  const duplicate = await request("/api/auth/register", { method: "POST", body: alice });
  assert.equal(duplicate.status, 409);
});

test("login works with the right password and fails with a wrong one", async () => {
  const ok = await request("/api/auth/login", { method: "POST", body: alice });
  assert.equal(ok.status, 200);
  assert.ok(ok.data.token);

  const bad = await request("/api/auth/login", {
    method: "POST",
    body: { username: alice.username, password: "wrong-password" },
  });
  assert.equal(bad.status, 401);
});

test("protected routes require a valid token", async () => {
  assert.equal((await request("/api/me")).status, 401);
  assert.equal((await request("/api/me", { token: "garbage" })).status, 401);

  const me = await request("/api/me", { token: aliceToken });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.username, alice.username);
});

test("creates and lists rooms", async () => {
  const name = `room_${run}`;

  const created = await request("/api/rooms", { method: "POST", token: aliceToken, body: { name } });
  assert.equal(created.status, 201);
  room = created.data.room;

  const duplicate = await request("/api/rooms", { method: "POST", token: aliceToken, body: { name } });
  assert.equal(duplicate.status, 409);

  const tooShort = await request("/api/rooms", { method: "POST", token: aliceToken, body: { name: "x" } });
  assert.equal(tooShort.status, 400);

  const list = await request("/api/rooms", { token: bobToken });
  assert.equal(list.status, 200);
  assert.ok(list.data.rooms.some((r) => r.id === room.id));
});

test("sockets without a token are rejected", async () => {
  await assert.rejects(
    connectSocket(undefined),
    (err) => err.message === "Authentication required"
  );
});

test("live chat: join, send, receive, and load history", { timeout: 15000 }, async () => {
  const aliceSocket = await connectSocket(aliceToken);
  const bobSocket = await connectSocket(bobToken);

  try {
    assert.equal((await emitAck(aliceSocket, "join_room", room.id)).ok, true);
    assert.equal((await emitAck(bobSocket, "join_room", room.id)).ok, true);

    const received = waitFor(bobSocket, "new_message");
    const sent = await emitAck(aliceSocket, "send_message", { roomId: room.id, text: "hello bob" });
    assert.equal(sent.ok, true);

    const message = await received;
    assert.equal(message.content, "hello bob");
    assert.equal(message.username, alice.username);

    const history = await request(`/api/rooms/${room.id}/messages`, { token: bobToken });
    assert.equal(history.status, 200);
    assert.equal(history.data.messages.length, 1);
    assert.equal(history.data.messages[0].content, "hello bob");
  } finally {
    aliceSocket.close();
    bobSocket.close();
  }
});

test("cannot post in a room you have not joined", { timeout: 15000 }, async () => {
  const socket = await connectSocket(bobToken);
  try {
    const result = await emitAck(socket, "send_message", { roomId: room.id, text: "sneaky" });
    assert.equal(result.ok, false);
    assert.equal(result.message, "Join the room first");
  } finally {
    socket.close();
  }
});