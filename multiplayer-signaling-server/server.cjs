const http = require("node:http");
const { WebSocketServer } = require("ws");
const { setupWSConnection } = require("y-websocket/bin/utils");
const server = http.createServer((req, res) => {
  res.writeHead(req.url === "/health" ? 200 : 404, {
    "Content-Type": "application/json",
  });
  res.end(
    JSON.stringify({
      service: "relay-collaboration",
      ok: req.url === "/health",
    }),
  );
});
const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 5 * 1024 * 1024,
});
const connections = new Map();
server.on("upgrade", (req, socket, head) => {
  const room = new URL(req.url, "http://localhost").pathname.slice(1);
  const ip = req.socket.remoteAddress;
  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS || "http://127.0.0.1:5174,null"
  ).split(",");
  if (
    !/^[a-f0-9]{32}$/.test(room) ||
    !allowedOrigins.includes(req.headers.origin || "null") ||
    (connections.get(ip) || 0) >= 20
  ) {
    socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    connections.set(ip, (connections.get(ip) || 0) + 1);
    ws.on("close", () =>
      connections.set(ip, Math.max(0, (connections.get(ip) || 1) - 1)),
    );
    setupWSConnection(ws, req, { docName: room, gc: true });
  });
});
server.listen(
  Number(process.env.PORT || 1234),
  process.env.HOST || "127.0.0.1",
  () =>
    console.log(
      `Relay collaboration listening on ${process.env.HOST || "127.0.0.1"}:${process.env.PORT || 1234}`,
    ),
);
function shutdown() {
  for (const client of wss.clients) client.close(1001, "Server shutting down");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
