import { create, login, command, step, view } from "./combat.js";
export const serverURL = ""; // Set to a trusted wss:// endpoint after deploying server.js
const params = new URLSearchParams(location.search);
const wsURL =
  serverURL ||
  (location.hostname === "127.0.0.1" && params.has("server")
    ? "ws://127.0.0.1:8787"
    : "");
export const room = params.get("room") || "";
const random = () => crypto.randomUUID().replaceAll("-", "");
const storage = "saltroads-v1";
export function session(onStatus) {
  const w = JSON.parse(localStorage.getItem(storage) || "null") || create();
  for (const p of Object.values(w.accounts)) p.online = false;
  const owner = login(w, "owner"),
    guests = new Map();
  let peer,
    remote,
    connected = false,
    last = 0;
  const api = {
    world: view(w, owner),
    status: "Личный мир",
    code: "",
    send(msg) {
      if (remote) {
        if (connected) remote(msg);
      } else command(w, owner, msg);
    },
    save() {
      if (!remote) localStorage.setItem(storage, JSON.stringify(w));
    },
    tick(dt) {
      if (remote) return;
      step(w, dt);
      api.world = view(w, owner);
      if ((last += dt) > 0.05) {
        last = 0;
        for (const [conn, p] of guests)
          if (conn.open && conn.bufferSize < 3) conn.send(view(w, p));
      }
    },
    open(code) {
      if (peer || wsURL) return;
      api.status = "Соединение…";
      const address = "salt-v1-" + (code || random().slice(0, 12));
      peer = new Peer(code ? undefined : address);
      const failure = () => {
        api.status = "Нет связи · перезагрузите страницу";
        connected = false;
        onStatus();
      };
      peer.on("error", failure);
      peer.on("open", () => {
        if (!code) {
          api.code = address.slice(8);
          api.status = "Ведущий";
          onStatus();
          return;
        }
        const conn = peer.connect(address, {
          reliable: true,
          serialization: "json",
        });
        conn.on("open", () => {
          remote = (m) => conn.send(m);
          remote({ key: token(code) });
        });
        conn.on("data", receive);
        conn.on("close", failure);
      });
      peer.on("connection", (conn) => {
        if (code) {
          conn.close();
          return;
        }
        conn.on("data", (msg) => {
          if (guests.has(conn)) command(w, guests.get(conn), msg);
          else if (
            typeof msg?.key === "string" &&
            /^u[a-f0-9]{32}$/.test(msg.key) &&
            !w.accounts[msg.key]?.online &&
            guests.size < 11
          )
            guests.set(conn, login(w, msg.key));
          else conn.close();
        });
        conn.on("close", () => {
          const p = guests.get(conn);
          if (p) p.online = false;
          guests.delete(conn);
        });
      });
    },
  };
  function token(scope) {
    const key = storage + "-" + scope;
    if (!localStorage.getItem(key)) localStorage.setItem(key, "u" + random());
    return localStorage.getItem(key);
  }
  function receive(s) {
    // Dynamic labels and IDs are interpolated in dialog markup. Reject markup from peers.
    const packet = JSON.stringify(s);
    if (/[<>&]/.test(packet) || packet.includes(String.fromCharCode(92, 34)))
      return;
    api.world = s;
    if (!connected) {
      connected = true;
      api.status = "В сети";
      onStatus();
    }
  }
  if (wsURL) {
    const socket = new WebSocket(wsURL);
    api.status = "Соединение…";
    remote = (m) => socket.send(JSON.stringify(m));
    socket.onopen = () => remote({ key: token(wsURL) });
    socket.onmessage = (e) => receive(JSON.parse(e.data));
    socket.onclose = () => {
      connected = false;
      api.status = "Связь прервана";
      onStatus();
    };
  }
  setInterval(api.save, 1500);
  addEventListener("pagehide", api.save);
  return api;
}
