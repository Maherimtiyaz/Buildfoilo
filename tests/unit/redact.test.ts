import { describe, expect, it } from "vitest";
import { redactSecrets, truncate } from "@/features/analysis/redact";

describe("redactSecrets", () => {
  it.each([
    ["AKIAABCDEFGHIJKLMNOP", "AWS"],
    ["ghp_" + "a".repeat(36), "GITHUB"],
    ["sk-ant-api03-" + "x".repeat(30), "API KEY"],
    ["sk_live_" + "9".repeat(24), "STRIPE"],
    ["eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U", "JWT"],
  ])("redacts %s", (secret, label) => {
    const out = redactSecrets(`const key = ${secret};`);
    expect(out).not.toContain(secret);
    expect(out).toContain(label);
  });

  it("redacts private keys, connection-string passwords and secret assignments", () => {
    const text = [
      "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----",
      "DATABASE_URL=postgres://admin:hunter2pass@db.example.com/app",
      'const password = "correct-horse-battery"',
    ].join("\n");
    const out = redactSecrets(text);
    expect(out).not.toContain("hunter2pass");
    expect(out).not.toContain("correct-horse-battery");
    expect(out).not.toContain("BEGIN RSA PRIVATE KEY-----\nabc");
  });

  it("leaves ordinary code alone", () => {
    const code = "export function add(a: number, b: number) { return a + b; }";
    expect(redactSecrets(code)).toBe(code);
  });
});

describe("truncate", () => {
  it("cuts on a line boundary and flags truncation", () => {
    const text = Array.from({ length: 100 }, (_, i) => `line ${i}`).join("\n");
    const { text: out, truncated } = truncate(text, 100);
    expect(truncated).toBe(true);
    expect(out.length).toBeLessThan(130);
    expect(out).toContain("[truncated]");
  });
});
