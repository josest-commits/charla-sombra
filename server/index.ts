import { createServer } from "http";
import { createHash, randomBytes } from "crypto";
import next from "next";
import { Server, type Socket } from "socket.io";
import {
  EV,
  LANG_VALUES,
  TAG_VALUES,
  type Filters,
  type MessageAck,
  type PeerInfo,
  type WireMessage,
} from "../lib/protocol";
import { ALIAS_RE, randomAlias, sanitizeMessage } from "../lib/sanitize";
import { Matchmaker } from "./matchmaker";
import { RateLimiter, type Action } from "./rateLimit";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT) || 3000;
const host = "0.0.0.0";

const app = next({ dev });
const handle = app.getRequestHandler();

interface User {
  socket: Socket;
  sessionId: string;
  publicId: string;
  alias: string;
  filters: Filters;
  status: "idle" | "searching" | "chatting";
  partner?: User;
  lastPartner?: string;
  requestedFriend: boolean;
  invitesFrom: Set<string>;
}

const SECRET = randomBytes(16).toString("hex"); // sal por proceso: el publicId no revela la sesión
const users = new Map<string, User>(); // por socket.id
const byPublic = new Map<string, User>(); // por publicId
const matchmaker = new Matchmaker();
const limiter = new RateLimiter();

const derivePublicId = (sessionId: string) =>
  createHash("sha256").update(SECRET + sessionId).digest("hex").slice(0, 16);

function parseFilters(raw: any, fallback: Filters): Filters {
  const lang = typeof raw?.lang === "string" && LANG_VALUES.has(raw.lang) ? raw.lang : fallback.lang;
  const tag = typeof raw?.tag === "string" && TAG_VALUES.has(raw.tag) ? raw.tag : fallback.tag;
  return { lang, tag };
}

function allow(u: User, action: Action, silent = false): boolean {
  const r = limiter.take(u.socket.id, action);
  if (!r.ok && !silent) {
    u.socket.emit(EV.NOTICE, `Vas demasiado rápido. Espera ${Math.ceil(r.retryMs / 1000)} s.`);
  }
  return r.ok;
}

const peerInfo = (u: User): PeerInfo => ({ alias: u.alias, publicId: u.publicId });

function startChat(a: User, b: User) {
  for (const [me, peer] of [[a, b], [b, a]] as const) {
    me.status = "chatting";
    me.partner = peer;
    me.lastPartner = peer.publicId;
    me.requestedFriend = false;
    me.socket.emit(EV.MATCHED, peerInfo(peer));
  }
}

function leaveChat(u: User) {
  const p = u.partner;
  if (!p) return;
  u.partner = undefined;
  u.requestedFriend = false;
  if (p.partner === u) {
    p.partner = undefined;
    p.status = "idle";
    p.requestedFriend = false;
    p.socket.emit(EV.PARTNER_LEFT);
  }
}

function startSearch(u: User) {
  leaveChat(u);
  matchmaker.remove(u.socket.id);
  u.status = "searching";
  u.socket.emit(EV.STATUS, "searching");

  const m = matchmaker.enqueue({
    id: u.socket.id,
    sessionId: u.sessionId,
    publicId: u.publicId,
    lang: u.filters.lang,
    tag: u.filters.tag,
    lastPartner: u.lastPartner,
  });
  if (!m) return;

  const other = users.get(m.id);
  if (other && other.status === "searching") startChat(u, other);
  else startSearch(u); // entrada obsoleta: reintentar
}

function addFriends(a: User, b: User) {
  a.requestedFriend = b.requestedFriend = false;
  a.socket.emit(EV.FRIEND_ADDED, peerInfo(b));
  b.socket.emit(EV.FRIEND_ADDED, peerInfo(a));
}

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  const io = new Server(httpServer, {
    maxHttpBufferSize: 4 * 1024, // payloads pequeños
    pingTimeout: 20000,
  });

  // Validación de la identidad anónima enviada por el cliente
  io.use((socket, nextFn) => {
    const a = socket.handshake.auth ?? {};
    const sid = typeof a.sessionId === "string" ? a.sessionId : "";
    if (!/^[A-Za-z0-9-]{8,64}$/.test(sid)) return nextFn(new Error("bad_session"));
    const alias = typeof a.alias === "string" && ALIAS_RE.test(a.alias) ? a.alias : randomAlias();
    socket.data.identity = { sessionId: sid, alias };
    nextFn();
  });

  io.on("connection", (socket) => {
    const { sessionId, alias } = socket.data.identity as { sessionId: string; alias: string };
    const publicId = derivePublicId(sessionId);

    byPublic.get(publicId)?.socket.disconnect(true); // una sola conexión por sesión

    const u: User = {
      socket, sessionId, publicId, alias,
      filters: { lang: "any", tag: "" },
      status: "idle",
      requestedFriend: false,
      invitesFrom: new Set(),
    };
    users.set(socket.id, u);
    byPublic.set(publicId, u);

    // Buscar / Siguiente
    for (const ev of [EV.SEARCH, EV.NEXT]) {
      socket.on(ev, (raw: unknown) => {
        if (!allow(u, "action")) return;
        u.filters = parseFilters(raw, u.filters);
        startSearch(u);
      });
    }

    socket.on(EV.LEAVE, () => {
      if (!allow(u, "action")) return;
      leaveChat(u);
      matchmaker.remove(socket.id);
      u.status = "idle";
      socket.emit(EV.STATUS, "idle");
    });

    socket.on(EV.MESSAGE, (raw: any, ack?: (r: MessageAck) => void) => {
      const reply = (r: MessageAck) => typeof ack === "function" && ack(r);
      if (!allow(u, "message")) return reply({ ok: false });
      if (u.status !== "chatting" || !u.partner) return reply({ ok: false });
      const text = sanitizeMessage(raw?.text);
      if (!text) return reply({ ok: false });
      const msg: WireMessage = { id: randomBytes(6).toString("hex"), text, ts: Date.now() };
      u.partner.socket.emit(EV.MESSAGE, msg);
      reply({ ok: true, message: msg });
    });

    socket.on(EV.TYPING, (raw: any) => {
      if (!allow(u, "typing", true)) return;
      if (u.status !== "chatting" || !u.partner) return;
      u.partner.socket.emit(EV.TYPING, { typing: raw?.typing === true });
    });

    // Amigos temporales: requieren consentimiento mutuo
    socket.on(EV.FRIEND_REQUEST, () => {
      if (!allow(u, "action")) return;
      const p = u.partner;
      if (!p || u.requestedFriend) return;
      if (p.requestedFriend) return addFriends(u, p);
      u.requestedFriend = true;
      p.socket.emit(EV.FRIEND_INCOMING);
    });

    socket.on(EV.FRIEND_RESPOND, (raw: any) => {
      if (!allow(u, "action")) return;
      const p = u.partner;
      if (!p || !p.requestedFriend) return;
      if (raw?.accept === true) return addFriends(u, p);
      p.requestedFriend = false;
      p.socket.emit(EV.FRIEND_DECLINED);
    });

    socket.on(EV.FRIENDS_STATUS, (raw: any, ack?: (r: { available: string[] }) => void) => {
      if (typeof ack !== "function") return;
      if (!allow(u, "query", true)) return ack({ available: [] });
      const ids: string[] = Array.isArray(raw?.ids) ? raw.ids.slice(0, 50).map(String) : [];
      ack({ available: ids.filter((id) => byPublic.get(id) && byPublic.get(id)!.status !== "chatting") });
    });

    // Invitación directa a un amigo (el otro debe aceptar)
    socket.on(EV.INVITE, (raw: any) => {
      if (!allow(u, "action")) return;
      const target = byPublic.get(String(raw?.publicId ?? ""));
      if (!target || target === u || u.status === "chatting" || target.status === "chatting") {
        return void socket.emit(EV.NOTICE, "Esa persona no está disponible ahora.");
      }
      if (target.invitesFrom.size >= 20) return;
      target.invitesFrom.add(u.publicId);
      target.socket.emit(EV.INVITE_INCOMING, peerInfo(u));
      socket.emit(EV.NOTICE, "Invitación enviada.");
    });

    socket.on(EV.INVITE_RESPOND, (raw: any) => {
      if (!allow(u, "action")) return;
      const fromId = String(raw?.publicId ?? "");
      if (!u.invitesFrom.delete(fromId)) return; // solo invitaciones realmente recibidas
      const sender = byPublic.get(fromId);
      if (!sender) return;
      if (raw?.accept !== true) return void sender.socket.emit(EV.NOTICE, `${u.alias} rechazó la invitación.`);
      if (u.status === "chatting" || sender.status === "chatting") {
        return void socket.emit(EV.NOTICE, "Ya no está disponible.");
      }
      matchmaker.remove(u.socket.id);
      matchmaker.remove(sender.socket.id);
      startChat(u, sender);
    });

    socket.on("disconnect", () => {
      leaveChat(u);
      matchmaker.remove(socket.id);
      limiter.clear(socket.id);
      users.delete(socket.id);
      if (byPublic.get(publicId) === u) byPublic.delete(publicId);
    });
  });

  httpServer.listen(port, host, () => {
    console.log(`> Charla Sombra lista en http://${host}:${port} (${dev ? "dev" : "producción"})`);
  });
});