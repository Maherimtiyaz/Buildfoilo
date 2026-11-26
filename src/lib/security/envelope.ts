/**
 * Framework-free AES-256-GCM envelope with key ids (used by the app through
 * crypto.ts and by scripts/rotate-keys.ts directly).
 *
 *   v2.<kid>.<iv>.<tag>.<ciphertext>   (current; kid identifies the key)
 *   v1.<iv>.<tag>.<ciphertext>         (legacy, no key id; still readable)
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export type KeyRing = { current: { id: string; bytes: Buffer }; all: { id: string; bytes: Buffer }[] };

export function parseKey(raw: string): Buffer {
  const value = raw.trim();
  const buf = /^[0-9a-fA-F]{64}$/.test(value) ? Buffer.from(value, "hex") : Buffer.from(value, "base64");
  if (buf.length !== 32) throw new Error("Encryption keys must decode to exactly 32 bytes");
  return buf;
}

export function keyId(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex").slice(0, 8);
}

/** Build a key ring from the current key and a comma-separated list of previous keys. */
export function keyRing(current: string, previous?: string): KeyRing {
  const make = (raw: string) => {
    const bytes = parseKey(raw);
    return { id: keyId(bytes), bytes };
  };
  const cur = make(current);
  const prev = (previous ?? "").split(",").map((k) => k.trim()).filter(Boolean).map(make);
  return { current: cur, all: [cur, ...prev] };
}

export function seal(ring: KeyRing, plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", ring.current.bytes, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v2", ring.current.id, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
}

function open(key: Buffer, iv: string, tag: string, ciphertext: string): string {
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
}

export function unseal(ring: KeyRing, payload: string): string {
  const parts = payload.split(".");
  if (parts[0] === "v2" && parts.length === 5) {
    const [, kid, iv, tag, ciphertext] = parts as [string, string, string, string, string];
    const key = ring.all.find((k) => k.id === kid);
    if (!key) throw new Error("Secret was encrypted with a key that is no longer configured");
    return open(key.bytes, iv, tag, ciphertext);
  }
  if (parts[0] === "v1" && parts.length === 4) {
    const [, iv, tag, ciphertext] = parts as [string, string, string, string];
    // Legacy envelopes carry no key id: try each key (GCM authentication rejects wrong ones).
    for (const key of ring.all) {
      try {
        return open(key.bytes, iv, tag, ciphertext);
      } catch {
        /* next key */
      }
    }
    throw new Error("Secret could not be decrypted with any configured key");
  }
  throw new Error("Unsupported secret format");
}

export function isCurrent(ring: KeyRing, payload: string): boolean {
  const [version, kid] = payload.split(".");
  return version === "v2" && kid === ring.current.id;
}
