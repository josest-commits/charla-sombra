// Token bucket en memoria: capacidad = ráfaga permitida, refill = tokens por segundo.
export const RULES = {
  message: { capacity: 5, refillPerSec: 1 }, // ~5 mensajes de ráfaga, luego 1/s
  typing: { capacity: 8, refillPerSec: 2 },
  action: { capacity: 5, refillPerSec: 0.5 }, // buscar / siguiente / salir / amigos / invitar
  query: { capacity: 3, refillPerSec: 0.3 }, // consulta de estado de amigos
} as const;

export type Action = keyof typeof RULES;

interface Bucket {
  tokens: number;
  last: number;
}

export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  take(key: string, action: Action): { ok: boolean; retryMs: number } {
    const rule = RULES[action];
    const id = `${key}:${action}`;
    const now = Date.now();
    const b = this.buckets.get(id) ?? { tokens: rule.capacity, last: now };

    b.tokens = Math.min(rule.capacity, b.tokens + ((now - b.last) / 1000) * rule.refillPerSec);
    b.last = now;

    if (b.tokens >= 1) {
      b.tokens -= 1;
      this.buckets.set(id, b);
      return { ok: true, retryMs: 0 };
    }
    this.buckets.set(id, b);
    return { ok: false, retryMs: Math.ceil(((1 - b.tokens) / rule.refillPerSec) * 1000) };
  }

  clear(key: string): void {
    for (const k of this.buckets.keys()) if (k.startsWith(`${key}:`)) this.buckets.delete(k);
  }
}