"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Socket } from "socket.io-client";
import { EV, type FriendsStatusAck, type PeerInfo } from "./protocol";
import { sanitizeAlias } from "./sanitize";
import type { ChatStatus } from "./useChat";

export interface Friend {
  publicId: string;
  alias: string;
}
export type RequestState = "none" | "sent" | "incoming" | "added";

const KEY = "charla-sombra:friends";
const ID_RE = /^[a-f0-9]{16}$/;

export function useFriends(socket: Socket | null, partner: PeerInfo | null, status: ChatStatus) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [available, setAvailable] = useState<Set<string>>(new Set());
  const [requestState, setRequestState] = useState<RequestState>("none");
  const [invite, setInvite] = useState<PeerInfo | null>(null);

  // Cargar / guardar (solo sessionStorage: amigos temporales de la sesión)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          setFriends(
            arr
              .filter((f) => f && ID_RE.test(String(f.publicId)))
              .slice(0, 50)
              .map((f) => ({ publicId: String(f.publicId), alias: sanitizeAlias(f.alias) }))
          );
        }
      }
    } catch {
      /* ignorar */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(friends));
    } catch {
      /* ignorar */
    }
  }, [friends, loaded]);

  // Reiniciar estado de la solicitud al cambiar de pareja
  const partnerId = partner?.publicId;
  useEffect(() => {
    setRequestState(partnerId && friends.some((f) => f.publicId === partnerId) ? "added" : "none");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerId]);

  // Eventos del servidor
  useEffect(() => {
    if (!socket) return;
    const onIncoming = () => setRequestState("incoming");
    const onDeclined = () => setRequestState("none");
    const onAdded = (p: PeerInfo) => {
      const f = { publicId: String(p.publicId), alias: sanitizeAlias(p.alias) };
      if (!ID_RE.test(f.publicId)) return;
      setFriends((prev) => (prev.some((x) => x.publicId === f.publicId) ? prev : [...prev, f].slice(0, 50)));
      setRequestState("added");
    };
    const onInvite = (p: PeerInfo) => {
      if (ID_RE.test(String(p?.publicId))) setInvite({ publicId: p.publicId, alias: sanitizeAlias(p.alias) });
    };
    socket.on(EV.FRIEND_INCOMING, onIncoming);
    socket.on(EV.FRIEND_DECLINED, onDeclined);
    socket.on(EV.FRIEND_ADDED, onAdded);
    socket.on(EV.INVITE_INCOMING, onInvite);
    return () => {
      socket.off(EV.FRIEND_INCOMING, onIncoming);
      socket.off(EV.FRIEND_DECLINED, onDeclined);
      socket.off(EV.FRIEND_ADDED, onAdded);
      socket.off(EV.INVITE_INCOMING, onInvite);
    };
  }, [socket]);

  // Consultar disponibilidad de amigos
  const idsKey = useMemo(() => friends.map((f) => f.publicId).join(","), [friends]);
  useEffect(() => {
    if (!socket || !idsKey) {
      setAvailable(new Set());
      return;
    }
    const poll = () =>
      socket.emit(EV.FRIENDS_STATUS, { ids: idsKey.split(",") }, (res: FriendsStatusAck) => {
        if (Array.isArray(res?.available)) setAvailable(new Set(res.available.map(String)));
      });
    poll();
    const t = setInterval(poll, 15000);
    return () => clearInterval(t);
  }, [socket, idsKey, status]);

  const requestFriend = useCallback(() => {
    if (!socket || requestState !== "none") return;
    socket.emit(EV.FRIEND_REQUEST);
    setRequestState("sent");
  }, [socket, requestState]);

  const respondFriend = useCallback(
    (accept: boolean) => {
      if (!socket) return;
      socket.emit(EV.FRIEND_RESPOND, { accept });
      if (!accept) setRequestState("none");
    },
    [socket]
  );

  const removeFriend = useCallback((publicId: string) => {
    setFriends((prev) => prev.filter((f) => f.publicId !== publicId));
  }, []);

  const inviteFriend = useCallback(
    (publicId: string) => socket?.emit(EV.INVITE, { publicId }),
    [socket]
  );

  const respondInvite = useCallback(
    (accept: boolean) => {
      if (!socket || !invite) return;
      socket.emit(EV.INVITE_RESPOND, { publicId: invite.publicId, accept });
      setInvite(null);
    },
    [socket, invite]
  );

  const list = friends.map((f) => ({ ...f, available: available.has(f.publicId) }));

  return { friends: list, requestState, invite, requestFriend, respondFriend, removeFriend, inviteFriend, respondInvite };
}