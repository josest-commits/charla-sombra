"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  EV,
  type Filters,
  type MessageAck,
  type PeerInfo,
  type WireMessage,
} from "./protocol";
import { randomAlias, sanitizeAlias, sanitizeMessage } from "./sanitize";

export type ChatStatus = "idle" | "searching" | "chatting" | "ended";

export interface ChatMessage {
  id: string;
  from: "me" | "peer" | "system";
  text: string;
  ts: number;
}

export interface Identity {
  sessionId: string;
  alias: string;
}

const SESSION_KEY = "charla-sombra:session";

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(arr);
  else for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Identidad anónima temporal: vive solo en sessionStorage de esta pestaña. */
export function getIdentity(): Identity {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (typeof p.sessionId === "string" && typeof p.alias === "string") {
        return { sessionId: p.sessionId, alias: sanitizeAlias(p.alias) };
      }
    }
  } catch {
    /* ignorar */
  }
  const identity = { sessionId: randomHex(16), alias: randomAlias() };
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(identity));
  } catch {
    /* ignorar */
  }
  return identity;
}

export function useChat() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [me, setMe] = useState<Identity | null>(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<ChatStatus>("idle");
  const [partner, setPartner] = useState<PeerInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const noticeTimer = useRef<ReturnType<typeof setTimeout>>();
  const typingTimer = useRef<ReturnType<typeof setTimeout>>();
  const peerTypingTimer = useRef<ReturnType<typeof setTimeout>>();
  const typingOn = useRef(false);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4000);
  }, []);

  const addSystem = (text: string) =>
    setMessages((m) => [...m, { id: `sys-${Date.now()}-${m.length}`, from: "system", text, ts: Date.now() }]);

  useEffect(() => {
    const identity = getIdentity();
    setMe(identity);
    const s = io({ auth: identity });
    setSocket(s);

    s.on("connect", () => setConnected(true));
    s.on("disconnect", () => {
      setConnected(false);
      setStatus("idle");
      setPartner(null);
      setPartnerTyping(false);
    });
    s.on("connect_error", () => showNotice("No se pudo conectar con el servidor."));

    s.on(EV.STATUS, (st: string) => {
      if (st === "searching") setStatus("searching");
      if (st === "idle") {
        setStatus("idle");
        setPartner(null);
        setPartnerTyping(false);
      }
    });

    s.on(EV.MATCHED, (p: PeerInfo) => {
      const peer = { alias: sanitizeAlias(p?.alias), publicId: String(p?.publicId ?? "").slice(0, 32) };
      setPartner(peer);
      setPartnerTyping(false);
      setStatus("chatting");
      setMessages([
        { id: "sys-start", from: "system", text: `Conectado con ${peer.alias}. ¡Saluda!`, ts: Date.now() },
      ]);
    });

    s.on(EV.MESSAGE, (m: WireMessage) => {
      const text = sanitizeMessage(m?.text); // defensa en profundidad
      if (!text) return;
      setPartnerTyping(false);
      setMessages((prev) => [...prev, { id: String(m.id), from: "peer", text, ts: Number(m.ts) || Date.now() }]);
    });

    s.on(EV.TYPING, (p: { typing: boolean }) => {
      setPartnerTyping(!!p?.typing);
      clearTimeout(peerTypingTimer.current);
      if (p?.typing) peerTypingTimer.current = setTimeout(() => setPartnerTyping(false), 4000);
    });

    s.on(EV.PARTNER_LEFT, () => {
      setStatus("ended");
      setPartnerTyping(false);
      setMessages((m) => [
        ...m,
        { id: `sys-left-${Date.now()}`, from: "system", text: "La otra persona salió del chat.", ts: Date.now() },
      ]);
    });

    s.on(EV.NOTICE, (text: string) => showNotice(String(text).slice(0, 200)));

    return () => {
      clearTimeout(noticeTimer.current);
      clearTimeout(typingTimer.current);
      clearTimeout(peerTypingTimer.current);
      s.disconnect();
    };
  }, [showNotice]);

  const stopTyping = useCallback(() => {
    clearTimeout(typingTimer.current);
    if (typingOn.current && socket) {
      typingOn.current = false;
      socket.emit(EV.TYPING, { typing: false });
    }
  }, [socket]);

  const notifyTyping = useCallback(() => {
    if (!socket) return;
    if (!typingOn.current) {
      typingOn.current = true;
      socket.emit(EV.TYPING, { typing: true });
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      typingOn.current = false;
      socket.emit(EV.TYPING, { typing: false });
    }, 2000);
  }, [socket]);

  const startSearch = useCallback(
    (event: typeof EV.SEARCH | typeof EV.NEXT, filters: Filters) => {
      if (!socket) return;
      stopTyping();
      setMessages([]);
      setPartner(null);
      setPartnerTyping(false);
      setStatus("searching");
      socket.emit(event, filters);
    },
    [socket, stopTyping]
  );

  const search = useCallback((f: Filters) => startSearch(EV.SEARCH, f), [startSearch]);
  const next = useCallback((f: Filters) => startSearch(EV.NEXT, f), [startSearch]);

  const leave = useCallback(() => {
    if (!socket) return;
    stopTyping();
    socket.emit(EV.LEAVE);
    setStatus("idle");
    setPartner(null);
    setMessages([]);
    setPartnerTyping(false);
  }, [socket, stopTyping]);

  const send = useCallback(
    (raw: string) => {
      const text = sanitizeMessage(raw);
      if (!text || !socket) return;
      stopTyping();
      socket.emit(EV.MESSAGE, { text }, (res: MessageAck) => {
        if (res?.ok && res.message) {
          const m = res.message;
          setMessages((prev) => [...prev, { id: m.id, from: "me", text: m.text, ts: m.ts }]);
        }
      });
    },
    [socket, stopTyping]
  );

  return {
    socket, me, connected, status, partner, messages, partnerTyping, notice,
    search, next, leave, send, notifyTyping,
  };
}