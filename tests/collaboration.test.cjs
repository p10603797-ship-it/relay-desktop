const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const Y = require("yjs");
const { WebsocketProvider } = require("y-websocket");
const WebSocket = require("ws");
const waitFor = async (predicate) => {
  const end = Date.now() + 8000;
  while (!predicate()) {
    if (Date.now() > end) throw new Error("Synchronization timed out");
    await new Promise((r) => setTimeout(r, 20));
  }
};
test(
  "two peers converge after concurrent edits and reject invalid rooms",
  { timeout: 15000 },
  async () => {
    const server = spawn(
      process.execPath,
      ["multiplayer-signaling-server/server.cjs"],
      {
        env: { ...process.env, PORT: "19347" },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const docs = [new Y.Doc(), new Y.Doc()];
    const providers = [];
    try {
      await Promise.race([
        once(server.stdout, "data"),
        once(server, "exit").then(() => {
          throw new Error("Server failed to start");
        }),
      ]);
      const room = "a".repeat(32);
      providers.push(
        ...docs.map(
          (doc) =>
            new WebsocketProvider("ws://127.0.0.1:19347", room, doc, {
              WebSocketPolyfill: WebSocket,
              disableBc: true,
            }),
        ),
      );
      await waitFor(() => providers.every((p) => p.synced));
      docs[0].getText("code").insert(0, "hello");
      await waitFor(() => docs[1].getText("code").toString() === "hello");
      docs[0].getText("code").insert(5, " host");
      docs[1].getText("code").insert(5, " guest");
      await waitFor(
        () =>
          docs[0].getText("code").toString() ===
          docs[1].getText("code").toString(),
      );
      assert.match(docs[0].getText("code").toString(), /host/);
      assert.match(docs[1].getText("code").toString(), /guest/);
      const invalid = new WebSocket("ws://127.0.0.1:19347/not-a-room");
      const [error] = await once(invalid, "error");
      assert.match(error.message, /403/);
    } finally {
      providers.forEach((p) => p.destroy());
      docs.forEach((d) => d.destroy());
      server.kill();
    }
  },
);
