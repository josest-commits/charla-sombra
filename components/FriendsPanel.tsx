"use client";

import type { PeerInfo } from "@/lib/protocol";

interface FriendView {
  publicId: string;
  alias: string;
  available: boolean;
}

interface Props {
  friends: FriendView[];
  invite: PeerInfo | null;
  canInvite: boolean;
  onInvite: (publicId: string) => void;
  onRemove: (publicId: string) => void;
  onRespondInvite: (accept: boolean) => void;
}

export default function FriendsPanel({ friends, invite, canInvite, onInvite, onRemove, onRespondInvite }: Props) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <h2 className="text-lg font-semibold">Amigos temporales</h2>
      <p className="mb-3 text-xs text-zinc-500">Solo duran lo que dure esta pestaña.</p>

      {invite && (
        <div className="mb-3 rounded-lg border border-violet-500/40 bg-violet-500/10 p-3 text-sm">
          <div className="mb-2">
            <b>{invite.alias}</b> te invita a chatear.
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => onRespondInvite(true)}
              className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-medium hover:bg-emerald-500"
            >
              Aceptar
            </button>
            <button
              onClick={() => onRespondInvite(false)}
              className="rounded-md border border-zinc-700 px-3 py-1 text-xs hover:bg-zinc-800"
            >
              Rechazar
            </button>
          </div>
        </div>
      )}

      {friends.length === 0 ? (
        <p className="text-sm text-zinc-500">
          Aún no tienes amigos. Durante un chat pulsa «+ Amigo»; ambos deben aceptar.
        </p>
      ) : (
        <ul className="space-y-2">
          {friends.map((f) => (
            <li key={f.publicId} className="flex items-center justify-between rounded-lg bg-zinc-800/60 px-3 py-2">
              <div className="flex items-center gap-2 text-sm">
                <span className={`h-2 w-2 rounded-full ${f.available ? "bg-emerald-400" : "bg-zinc-600"}`} />
                {f.alias}
              </div>
              <div className="flex gap-1">
                <button
                  disabled={!f.available || !canInvite}
                  onClick={() => onInvite(f.publicId)}
                  className="rounded-md bg-violet-600 px-2 py-1 text-xs hover:bg-violet-500 disabled:opacity-30"
                >
                  Chatear
                </button>
                <button
                  onClick={() => onRemove(f.publicId)}
                  aria-label={`Quitar a ${f.alias}`}
                  className="rounded-md border border-zinc-700 px-2 py-1 text-xs hover:bg-zinc-700"
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}