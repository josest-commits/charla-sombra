export const MAX_MESSAGE_LENGTH = 500;
export const ALIAS_RE = /^Sombra-[A-Z0-9]{4}$/;

// Caracteres de control (se conserva \n = U+000A)
const CONTROL = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;
// Direccionales, zero-width, separadores y marcas invisibles
const BIDI = /[\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB]/g;
// Etiquetas HTML / comentarios
const TAGS_RE = /<\/?[a-zA-Z!?][^>]*>/g;
// Apilado excesivo de marcas combinantes (texto "Zalgo")
const ZALGO = /(\p{M}{2})\p{M}+/gu;

function clean(input: unknown, max: number, multiline: boolean): string {
  if (typeof input !== "string") return "";
  let s = input.slice(0, max * 4); // acota el trabajo antes de aplicar regex
  s = s.normalize("NFC").replace(/\r\n?/g, "\n");
  s = s.replace(CONTROL, "").replace(BIDI, "");
  s = s.replace(TAGS_RE, "").replace(/[<>]/g, "");
  s = s.replace(ZALGO, "$1");
  s = multiline
    ? s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
    : s.replace(/\s+/g, " ");
  s = s.trim();
  return Array.from(s).slice(0, max).join("");
}

export function sanitizeMessage(input: unknown): string {
  return clean(input, MAX_MESSAGE_LENGTH, true);
}

export function randomAlias(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return `Sombra-${out}`;
}

export function sanitizeAlias(input: unknown): string {
  const s = clean(input, 12, false);
  return ALIAS_RE.test(s) ? s : "Sombra-0000";
}