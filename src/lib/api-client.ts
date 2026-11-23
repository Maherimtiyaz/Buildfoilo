/** Typed fetch helper for client components. Throws ApiClientError with the server's safe message. */
export class ApiClientError extends Error {
  constructor(public status: number, public code: string, message: string, public issues?: { path: (string | number)[]; message: string }[]) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(path, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiClientError(0, "network_error", "You appear to be offline. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { code: string; message: string; issues?: never } } | null;
  if (!res.ok || !body || body.error) {
    if (res.status === 401 && typeof window !== "undefined") {
      // Full navigation on purpose: the session is gone, drop all client state.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
    throw new ApiClientError(res.status, body?.error?.code ?? "error", body?.error?.message ?? "Something went wrong. Please try again.", body?.error?.issues);
  }
  return body.data as T;
}
