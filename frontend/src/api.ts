import type { Listing, ListingPayload, RegisterPayload, TokenResponse, User } from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const ACCESS_KEY = "campus_hustle_access_token";
const REFRESH_KEY = "campus_hustle_refresh_token";

let accessToken = localStorage.getItem(ACCESS_KEY);
let refreshToken = localStorage.getItem(REFRESH_KEY);
let refreshPromise: Promise<boolean> | null = null;

function saveTokens(tokens: TokenResponse) {
  accessToken = tokens.access_token;
  refreshToken = tokens.refresh_token;
  localStorage.setItem(ACCESS_KEY, tokens.access_token);
  localStorage.setItem(REFRESH_KEY, tokens.refresh_token);
}

export function clearSession() {
  accessToken = null;
  refreshToken = null;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export function hasSession() {
  return Boolean(accessToken || refreshToken);
}

async function errorMessage(response: Response): Promise<string> {
  const payload = await response.json().catch(() => null) as { detail?: unknown } | null;
  if (Array.isArray(payload?.detail)) {
    return payload.detail.map((item: { msg?: string }) => item.msg ?? "Invalid input").join(", ");
  }
  if (typeof payload?.detail === "string") return payload.detail;
  return `Request failed (${response.status})`;
}

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshToken) return false;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE}/api/v1/auth/refresh?refresh_token=${encodeURIComponent(refreshToken!)}`, {
        method: "POST",
        headers: { Accept: "application/json" }
      });
      if (!response.ok) {
        clearSession();
        return false;
      }
      saveTokens(await response.json() as TokenResponse);
      return true;
    } catch {
      clearSession();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new Error("Unable to reach Campus Hustle. Check your connection and try again.");
  }

  const authRoute = path.startsWith("/api/v1/auth/login")
    || path.startsWith("/api/v1/auth/register")
    || path.startsWith("/api/v1/auth/refresh")
    || path.startsWith("/api/v1/auth/logout");

  if (response.status === 401 && retry && !authRoute && refreshToken) {
    if (await refreshAccessToken()) {
      headers.set("Authorization", `Bearer ${accessToken}`);
      response = await fetch(`${API_BASE}${path}`, { ...init, headers });
    }
  }

  if (!response.ok) throw new Error(await errorMessage(response));
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  async health(): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE}/health`, { headers: { Accept: "application/json" } });
      return response.ok;
    } catch {
      return false;
    }
  },

  register(payload: RegisterPayload) {
    return request<User>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  async login(email: string, password: string): Promise<User> {
    const tokens = await request<TokenResponse>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    saveTokens(tokens);
    try {
      return await this.me();
    } catch (error) {
      clearSession();
      throw error;
    }
  },

  me() {
    return request<User>("/api/v1/auth/me");
  },

  async logout(): Promise<void> {
    const currentRefresh = refreshToken;
    try {
      if (currentRefresh) {
        await request<void>(`/api/v1/auth/logout?refresh_token=${encodeURIComponent(currentRefresh)}`, {
          method: "POST"
        }, false);
      }
    } finally {
      clearSession();
    }
  },

  listings(category?: string) {
    const params = new URLSearchParams({ limit: "50", offset: "0" });
    if (category && category !== "All") params.set("category", category);
    return request<Listing[]>(`/api/v1/listings?${params.toString()}`);
  },

  listing(id: string) {
    return request<Listing>(`/api/v1/listings/${encodeURIComponent(id)}`);
  },

  createListing(payload: ListingPayload) {
    return request<Listing>("/api/v1/listings", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  deleteListing(id: string) {
    return request<void>(`/api/v1/listings/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
};

export interface AdminOverview {
  total_users: number;
  active_users: number;
  total_listings: number;
  active_listings: number;
  open_reports: number;
  total_reports: number;
}
export interface AdminUser {
  id: string; full_name: string; email: string; campus_name: string; role: string;
  campus_verified: boolean; is_active: boolean; is_banned: boolean; created_at: string;
}
export interface AdminListing {
  id: string; seller_id: string; seller_name: string; seller_email: string; title: string;
  description: string; category: string; price: string; status: string; quantity: number; created_at: string;
}
export interface AdminReport {
  id: string; reporter_name: string; reporter_email: string; reported_user_id: string | null;
  listing_id: string | null; reason: string; details: string | null; status: string; created_at: string;
}
export interface AdminAuditEvent {
  id: string; actor_name: string; action: string; entity_type: string | null;
  entity_id: string | null; ip_address: string | null; metadata: Record<string, unknown> | null; created_at: string;
}
export interface AdminPage<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export const adminApi = {
  overview: () => request<AdminOverview>("/api/v1/admin/overview"),
  users: (search = "", offset = 0) => request<AdminPage<AdminUser>>(
    \`/api/v1/admin/users?limit=25&offset=\${offset}&search=\${encodeURIComponent(search)}\`
  ),
  updateUser: (id: string, payload: { is_active?: boolean; is_banned?: boolean }) =>
    request<{ id: string; is_active: boolean; is_banned: boolean }>(
      \`/api/v1/admin/users/\${encodeURIComponent(id)}/status\`,
      { method: "PATCH", body: JSON.stringify(payload) }
    ),
  listings: (status = "", search = "", offset = 0) => {
    const params = new URLSearchParams({ limit: "25", offset: String(offset) });
    if (status) params.set("status", status);
    if (search) params.set("search", search);
    return request<AdminPage<AdminListing>>(\`/api/v1/admin/listings?\${params.toString()}\`);
  },
  updateListing: (id: string, status: "active" | "deleted") =>
    request<{ id: string; status: string }>(
      \`/api/v1/admin/listings/\${encodeURIComponent(id)}/status\`,
      { method: "PATCH", body: JSON.stringify({ status }) }
    ),
  reports: (status = "", offset = 0) => {
    const params = new URLSearchParams({ limit: "25", offset: String(offset) });
    if (status) params.set("status", status);
    return request<AdminPage<AdminReport>>(\`/api/v1/admin/reports?\${params.toString()}\`);
  },
  updateReport: (id: string, status: "open" | "reviewing" | "resolved" | "dismissed") =>
    request<{ id: string; status: string }>(
      \`/api/v1/admin/reports/\${encodeURIComponent(id)}/status\`,
      { method: "PATCH", body: JSON.stringify({ status }) }
    ),
  auditLogs: (offset = 0) => request<AdminPage<AdminAuditEvent>>(
    \`/api/v1/admin/audit-logs?limit=30&offset=\${offset}\`
  )
};
