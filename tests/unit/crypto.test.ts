import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, safeEqual } from "@/lib/security/crypto";
import { sniffImageType } from "@/lib/storage";

describe("token encryption", () => {
  it("round-trips and never stores plaintext", () => {
    const token = "gho_exampletoken1234567890";
    const enc = encryptSecret(token);
    expect(enc).not.toContain(token);
    expect(enc.startsWith("v2.")).toBe(true);
    expect(decryptSecret(enc)).toBe(token);
    expect(encryptSecret(token)).not.toBe(enc); // random IV
  });

  it("detects tampering", () => {
    const enc = encryptSecret("secret");
    const parts = enc.split(".");
    parts[4] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });

  it("compares in constant time", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("upload validation", () => {
  it("sniffs real image bytes and rejects everything else (incl. SVG)", () => {
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime).toBe("image/png");
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
    expect(sniffImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("GIF89a"))?.ext).toBe("gif");
  });
});

import { createCipheriv, randomBytes } from "node:crypto";
import { needsReencryption } from "@/lib/security/crypto";
import { __resetEnvForTests } from "@/lib/env";

describe("encryption key rotation", () => {
  const keyA = Buffer.alloc(32, 7).toString("base64"); // the test setup's key
  const keyB = Buffer.alloc(32, 9).toString("base64");
  const setKeys = (current: string, previous?: string) => {
    process.env.ENCRYPTION_KEY = current;
    if (previous) process.env.ENCRYPTION_KEYS_PREVIOUS = previous;
    else delete process.env.ENCRYPTION_KEYS_PREVIOUS;
    __resetEnvForTests();
  };

  it("reads secrets from previous keys, flags them for re-encryption, and fails once the old key is removed", () => {
    setKeys(keyA);
    const underA = encryptSecret("gho_secret");
    expect(underA.split(".")[0]).toBe("v2");
    expect(needsReencryption(underA)).toBe(false);

    setKeys(keyB, keyA); // rotated: B current, A previous
    expect(decryptSecret(underA)).toBe("gho_secret");
    expect(needsReencryption(underA)).toBe(true);
    const underB = encryptSecret(decryptSecret(underA));
    expect(needsReencryption(underB)).toBe(false);

    setKeys(keyB); // old key retired
    expect(decryptSecret(underB)).toBe("gho_secret");
    expect(() => decryptSecret(underA)).toThrow(/no longer configured/);
    setKeys(keyA);
  });

  it("still reads legacy v1 envelopes with any configured key", () => {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", Buffer.from(keyA, "base64"), iv);
    const ct = Buffer.concat([cipher.update("legacy-token", "utf8"), cipher.final()]);
    const v1 = ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
    setKeys(keyB, keyA);
    expect(decryptSecret(v1)).toBe("legacy-token");
    expect(needsReencryption(v1)).toBe(true);
    setKeys(keyA);
  });
});
