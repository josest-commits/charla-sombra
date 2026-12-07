"use client";

import { useState } from "react";
import ChatRoom from "@/components/ChatRoom";
import FriendsPanel from "@/components/FriendsPanel";
import { LANGUAGES, TAGS, type Filters } from "@/lib/protocol";
import { useChat } from "@/lib/useChat";
import { useFriends } from "@/lib/useFriends";

export default function Home() {
  const chat = useChat();
  const friends = useFriends(chat.socket, chat.partner, chat.status);
  const [filters, setFilters] = useState<Filters>({ lang: "any", tag: "" });

  const inChat = chat.status === "chatting" || chat.status === "ended";
  const selectCls =
    "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-violet-500";

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">
          Charla <span className="text-violet-400">Sombra</span>
        </h1>
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <span className={`h-2 w-2 rounded-full ${chat.connected ? "bg-emerald-400" : "bg-red-500"}`} />
          {chat.me ? chat.me.alias : "..."}
        </div>
      </header>

      {chat.notice && (
        <div role="status" className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-sm">
          {chat.notice}
        </div>
      )}

      <main className="grid flex-1 gap-4 lg:grid-cols-[1fr_320px]">
        <section className="min-h-[60vh]">
          {chat.status === "idle" && (
            <div className="flex h-full flex-col items-center justify-center gap-6 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
              <div>
                <h2 className="text-3xl font-semibold">Habla con alguien al azar</h2>
                <p className="mt-2 text-zinc-400">Anónimo, sin registro. Tu alias cambia en cada sesión.</p>
              </div>

              <div className="grid w-full max-w-md gap-3 text-left sm:grid-cols-2">
                <label className="text-sm">
                  <span className="mb-1 block text-zinc-400">Idioma</span>
                  <select
                    className={selectCls}
                    value={filters.lang}
                    onChange={(e) => setFilters({ ...filters, lang: e.target.value })}
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.value} value={l.value}>{l.label}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block text-zinc-400">Etiqueta</span>
                  <select
                    className={selectCls}
                    value={filters.tag}
                    onChange={(e) => setFilters({ ...filters, tag: e.target.value })}
                  >
                    {TAGS.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                onClick={() => chat.search(filters)}
                disabled={!chat.connected}
                className="rounded-xl bg-violet-600 px-8 py-3 text-lg font-semibold shadow-lg shadow-violet-900/40 transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Buscar chat aleatorio
              </button>
            </div>
          )}

          {chat.status === "searching" && (
            <div className="flex h-full flex-col items-center justify-center gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-zinc-700 border-t-violet-500" />
              <p className="text-zinc-300">Buscando a alguien en las sombras...</p>
              <button
                onClick={chat.leave}
                className="rounded-lg border border-zinc-700 px-4 py-2 text-sm hover:bg-zinc-800"
              >
                Cancelar
              </button>
            </div>
          )}

          {inChat && (
            <ChatRoom
              status={chat.status as "chatting" | "ended"}
              partner={chat.partner}
              messages={chat.messages}
              partnerTyping={chat.partnerTyping}
              onSend={chat.send}
              onTyping={chat.notifyTyping}
              onNext={() => chat.next(filters)}
              onLeave={chat.leave}
              friendState={friends.requestState}
              onFriendRequest={friends.requestFriend}
              onFriendRespond={friends.respondFriend}
            />
          )}
        </section>

        <aside>
          <FriendsPanel
            friends={friends.friends}
            invite={friends.invite}
            canInvite={chat.status !== "chatting"}
            onInvite={friends.inviteFriend}
            onRemove={friends.removeFriend}
            onRespondInvite={friends.respondInvite}
          />
        </aside>
      </main>
    </div>
  );
}