import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { isCurrent, keyRing, seal, unseal } from "./envelope";

/**
 * Secrets at rest (GitHub access tokens) with key rotation. See envelope.ts
 * for the format.
 *
 * Rotation: set the new key as ENCRYPTION_KEY and move the old one to
 * ENCRYPTION_KEYS_PREVIOUS (comma-separated). Everything stays readable;
 * secrets are re-encrypted with the new key on next use, or all at once with
 * `npm run keys:rotate`. Then the old key can be removed.
 */
const ring = () => keyRing(env().ENCRYPTION_KEY, env().ENCRYPTION_KEYS_PREVIOUS);

export const encryptSecret = (plaintext: string): string => seal(ring(), plaintext);
export const decryptSecret = (payload: string): string => unseal(ring(), payload);
/** True when the secret should be re-encrypted with the current key (legacy format or an old key). */
export const needsReencryption = (payload: string): boolean => !isCurrent(ring(), payload);

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
