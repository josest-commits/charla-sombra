export const EV = {
  STATUS: "status",
  SEARCH: "search",
  NEXT: "next",
  LEAVE: "leave",
  MATCHED: "matched",
  MESSAGE: "message",
  TYPING: "typing",
  PARTNER_LEFT: "partner:left",
  NOTICE: "notice",
  FRIEND_REQUEST: "friend:request",
  FRIEND_INCOMING: "friend:incoming",
  FRIEND_RESPOND: "friend:respond",
  FRIEND_ADDED: "friend:added",
  FRIEND_DECLINED: "friend:declined",
  FRIENDS_STATUS: "friends:status",
  INVITE: "invite",
  INVITE_INCOMING: "invite:incoming",
  INVITE_RESPOND: "invite:respond",
} as const;

export const LANGUAGES = [
  { value: "any", label: "Cualquiera" },
  { value: "es", label: "Español" },
  { value: "en", label: "English" },
  { value: "pt", label: "Português" },
  { value: "fr", label: "Français" },
  { value: "de", label: "Deutsch" },
  { value: "it", label: "Italiano" },
] as const;

// "" = sin etiqueta (compatible con cualquiera)
export const TAGS = [
  { value: "", label: "Sin etiqueta" },
  { value: "casual", label: "Charla casual" },
  { value: "musica", label: "Música" },
  { value: "juegos", label: "Juegos" },
  { value: "tecnologia", label: "Tecnología" },
  { value: "cine", label: "Cine y series" },
  { value: "deportes", label: "Deportes" },
  { value: "anime", label: "Anime" },
] as const;

export const LANG_VALUES: ReadonlySet<string> = new Set(LANGUAGES.map((l) => l.value));
export const TAG_VALUES: ReadonlySet<string> = new Set(TAGS.map((t) => t.value));

export interface Filters {
  lang: string;
  tag: string;
}

/** Lo único que un usuario ve de otro: alias + id público (hash, no la sesión real). */
export interface PeerInfo {
  alias: string;
  publicId: string;
}

export interface WireMessage {
  id: string;
  text: string;
  ts: number;
}

export interface MessageAck {
  ok: boolean;
  message?: WireMessage;
}

export interface FriendsStatusAck {
  available: string[];
}