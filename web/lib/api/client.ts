import { ApiError, type ErrorDetail } from "./error";
import { getAccessToken, setAccessToken } from "./token";

type ErrorBody = {
  error?: {
    code: string;
    message: string;
    details?: ErrorDetail[];
    requestId?: string;
  };
};

let onSessionExpired: () => void = () => {};
/** The app (AuthProvider) decides what "session expired" means; the client knows nothing about React. */
export function setSessionExpiredHandler(fn: () => void) {
  onSessionExpired = fn;
}

let refreshInFlight: Promise<string | null> | null = null;

async function requestRefresh(retried: boolean): Promise<string | null> {
  const res = await fetch("/api/auth/refresh", { method: "POST" });
  if (res.ok) {
    const { accessToken } = (await res.json()) as { accessToken: string };
    setAccessToken(accessToken);
    return accessToken;
  }
  if (!retried && res.status === 401) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    if (body?.error?.code === "REFRESH_TOKEN_ROTATED") return requestRefresh(true);
  }
  setAccessToken(null);
  return null;
}

export function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = requestRefresh(false)
    .catch(() => {
      setAccessToken(null);
      return null;
    })
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

type ApiOptions = { method?: string; body?: unknown; retry?: boolean };

// 401 on these means "wrong credentials" or "no session", not "access token expired".
const NO_REFRESH = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

export async function api<T>(
  path: string,
  { method = "GET", body, retry = true }: ApiOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 401 && retry && !NO_REFRESH.includes(path)) {
    const fresh = await refreshAccessToken();
    if (fresh) return api<T>(path, { method, body, retry: false });
    // refresh failed: the session is over. Tell the app, then throw the 401 below.
    onSessionExpired();
  }

  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as ErrorBody | null;
    const e = data?.error;
    throw new ApiError(
      res.status,
      e?.code ?? "NETWORK_ERROR",
      e?.message ?? res.statusText,
      e?.details,
      e?.requestId,
    );
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
