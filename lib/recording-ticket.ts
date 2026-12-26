/**
 * A recording's ticket for the relay (rec-relay/): sealed so that only the relay
 * can read it. It names one Drive video, carries a Google pass that
 * dies within the hour, and has its own end time. The student's browser holds the
 * sealed text and nothing else.
 */
export interface TicketBody {
  /** Drive file id. */
  f: string;
  /** Google access token (never lives longer than an hour). */
  t: string;
  /** Over at (ms). */
  x: number;
}

/** A little under Google's hour, so the ticket always ends before the pass inside it. */
export const TICKET_MS = 50 * 60_000;

/** The relay's own video address. Set NEXT_PUBLIC_REC_RELAY to "" to turn the portal's player off: classes then open in Google's, as before. */
export const REC_RELAY = (process.env.NEXT_PUBLIC_REC_RELAY ?? "https://ht-recordings.hamzateaches.workers.dev").replace(/\/$/, "");

/** The relay's lock (not a secret). Anyone can close a ticket with it; only the relay holds the key that opens one, and it never leaves Cloudflare. */
const RELAY_LOCK = "BMUeQc8ea1gFqrBYvD0MMLh_TqLjgEUUVVgy_ngGHf9w9fvb8q3eGvtRZSrcqreXxGgCQ_x6BU6Bk9mgKH4YQOk";

export async function sealTicket(body: TicketBody, lock = RELAY_LOCK): Promise<string> {
  const curve = { name: "ECDH", namedCurve: "P-256" } as const;
  const theirs = await crypto.subtle.importKey("raw", Buffer.from(lock, "base64url"), curve, false, []);
  const once = await crypto.subtle.generateKey(curve, false, ["deriveBits"]);
  const mine = new Uint8Array(await crypto.subtle.exportKey("raw", once.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: theirs }, once.privateKey, 256));
  const key = await crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", Buffer.concat([shared, mine])), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(body))));
  return Buffer.concat([mine, iv, sealed]).toString("base64url");
}
