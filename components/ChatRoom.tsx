"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { MAX_MESSAGE_LENGTH } from "@/lib/sanitize";
import type { PeerInfo } from "@/lib/protocol";
import type { ChatMessage } from "@/lib/useChat";
import type { RequestState } from "@/lib/useFriends";

interface Props {
  status: "chatting" | "ended";
  partner: PeerInfo | null;
  messages: ChatMessage[];
  partnerTyping: boolean;
  onSend: (text: string) => void;
  onTyping: () => void;
  onNext: () => void;
  onLeave: () => void;
  friendState: RequestState;
  onFriendRequest: () => void;
  onFriendRespond: (accept: boolean) => void;
}

export default function ChatRoom(p: Props) {
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const active = p.status === "chatting";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [p.messages, p.partnerTyping]);

  const submit = () => {
    if (!text.trim() || !active) return;
    p.onSend(text);
    setText("");
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const btn = "rounded-lg px-3 py-1.5 text-sm font-medium transition";

  return (
    <div className="flex h-[75vh] flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
        <div>
          <div className="font-semibold">{p.partner?.alias ?? "Desconocido"}</div>
          <div className="h-4 text-xs text-violet-300">
            {active && p.partnerTyping ? "escribiendo..." : !active ? "desconectado" : ""}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {active && p.friendState === "none" && (
            <button onClick={p.onFriendRequest} className={`${btn} border border-zinc-700 hover:bg-zinc-800`}>
              + Amigo
            </button>
          )}
          {active && p.friendState === "sent" && <span className="text-xs text-zinc-400">Solicitud enviada</span>}
          {active && p.friendState === "incoming" && (
            <span className="flex items-center gap-1 text-xs">
              Quiere ser tu amigo
              <button onClick={() => p.onFriendRespond(true)} className={`${btn} bg-emerald-600 hover:bg-emerald-500`}>
                Aceptar
              </button>
              <button onClick={() => p.onFriendRespond(false)} className={`${btn} border border-zinc-700 hover:bg-zinc-800`}>
                No
              </button>
            </span>
          )}
          {p.friendState === "added" && <span className="text-xs text-emerald-400">Amigo temporal ✓</span>}

          <button onClick={p.onNext} className={`${btn} bg-violet-600 hover:bg-violet-500`}>
            Siguiente
          </button>
          <button onClick={p.onLeave} className={`${btn} border border-red-500/50 text-red-300 hover:bg-red-500/10`}>
            Salir
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {p.messages.map((m) =>
          m.from === "system" ? (
            <div key={m.id} className="text-center text-xs text-zinc-500">{m.text}</div>
          ) : (
            <div key={m.id} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                  m.from === "me" ? "rounded-br-sm bg-violet-600" : "rounded-bl-sm bg-zinc-800"
                }`}
              >
                {m.text}
              </div>
            </div>
          )
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-zinc-800 p-3">
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            disabled={!active}
            placeholder={active ? "Escribe un mensaje..." : "La conversación terminó"}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value) p.onTyping();
            }}
            onKeyDown={onKey}
            className="max-h-32 flex-1 resize-none rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-violet-500 disabled:opacity-50"
          />
          <button
            onClick={submit}
            disabled={!active || !text.trim()}
            className={`${btn} bg-violet-600 py-2 hover:bg-violet-500 disabled:opacity-40`}
          >
            Enviar
          </button>
        </div>
        <div className="mt-1 text-right text-[11px] text-zinc-500">
          {text.length}/{MAX_MESSAGE_LENGTH}
        </div>
      </div>
    </div>
  );
}