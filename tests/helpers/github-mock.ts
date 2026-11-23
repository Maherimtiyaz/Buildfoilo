import { vi } from "vitest";

type Route = { match: RegExp; status?: number; body: unknown; headers?: Record<string, string> };

/** Minimal fetch mock for https://api.github.com. Unmatched requests return 404. */
export function mockGitHub(routes: Route[]) {
  const calls: string[] = [];
  const fn = vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    if (!url.startsWith("https://api.github.com/")) throw new Error(`Unexpected outbound request: ${url}`);
    const path = url.slice("https://api.github.com".length);
    const route = routes.find((r) => r.match.test(path));
    if (!route) return new Response(JSON.stringify({ message: "Not Found" }), { status: 404, headers: { "content-type": "application/json" } });
    const isText = typeof route.body === "string";
    return new Response(isText ? (route.body as string) : JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { "content-type": isText ? "text/plain" : "application/json", ...(route.headers ?? {}) },
    });
  });
  vi.stubGlobal("fetch", fn);
  return { fn, calls };
}
