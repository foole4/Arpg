import { WebSocketServer } from "ws";
import fs from "node:fs";
import { create, login, command, step, view } from "./combat.js";
const file = process.env.SAVE_PATH || "../frontier.save";
const w = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file, "utf8"))
  : create();
for (const p of Object.values(w.accounts)) p.online = false;
const server = new WebSocketServer({
  port: Number(process.env.PORT || 8787),
  host: process.env.HOST || "127.0.0.1",
  maxPayload: 2048,
});
server.on("connection", (socket) => {
  socket.on("error", () => socket.terminate());
  socket.on("close", () => {
    if (socket.player) socket.player.online = false;
  });
  socket.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return socket.close();
    }
    if (!socket.player) {
      if (
        typeof msg?.key !== "string" ||
        !/^u[a-f0-9]{32}$/.test(msg.key) ||
        w.accounts[msg.key]?.online
      )
        return socket.close();
      socket.player = login(w, msg.key);
    } else command(w, socket.player, msg);
  });
});
setInterval(() => {
  step(w, 0.05);
  for (const client of server.clients)
    if (
      client.player &&
      client.readyState === 1 &&
      client.bufferedAmount < 64000
    )
      client.send(JSON.stringify(view(w, client.player)));
}, 50);
function save() {
  fs.writeFileSync(file + ".tmp", JSON.stringify(w), { mode: 0o600 });
  fs.renameSync(file + ".tmp", file);
}
setInterval(save, 3000);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    save();
    process.exit();
  });
