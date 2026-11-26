import { headers } from "next/headers";
import { Providers } from "@/components/providers";

/**
 * Providers for dynamically rendered areas: passes the per-request CSP nonce
 * (set by proxy.ts) to next-themes' inline script. Reading headers() makes the
 * area dynamic, which nonces require anyway.
 */
export async function NoncedProviders({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <Providers nonce={nonce}>{children}</Providers>;
}
