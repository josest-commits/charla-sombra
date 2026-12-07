export interface Candidate {
  id: string; // id del socket
  sessionId: string;
  publicId: string;
  lang: string; // "any" = cualquiera
  tag: string; // "" = cualquiera
  lastPartner?: string; // publicId de la última pareja
}

export function compatible(a: Candidate, b: Candidate): boolean {
  if (a.id === b.id || a.sessionId === b.sessionId) return false; // nunca consigo mismo
  if (a.lastPartner === b.publicId || b.lastPartner === a.publicId) return false; // no repetir pareja
  const langOk = a.lang === "any" || b.lang === "any" || a.lang === b.lang;
  const tagOk = !a.tag || !b.tag || a.tag === b.tag;
  return langOk && tagOk;
}

export class Matchmaker {
  private queue: Candidate[] = [];

  /** Devuelve una pareja compatible (la que lleva más tiempo esperando) o encola al candidato. */
  enqueue(c: Candidate): Candidate | null {
    this.remove(c.id);
    const i = this.queue.findIndex((q) => compatible(q, c));
    if (i >= 0) return this.queue.splice(i, 1)[0];
    this.queue.push(c);
    return null;
  }

  remove(id: string): void {
    this.queue = this.queue.filter((q) => q.id !== id);
  }

  get size(): number {
    return this.queue.length;
  }
}