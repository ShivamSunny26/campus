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
  return \`Request failed (\${response.status})\`;
}

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshToken) return false;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch(\`\${API_BASE}/api/v1/auth/refresh?refresh_token=\${encodeURIComponent(refreshToken!)}\`, {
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
  if (accessToken) headers.set("Authorization", \`Bearer \${accessToken}\`);

  let response: Response;
  try {
    response = await fetch(\`\${API_BASE}\${path}\`, { ...init, headers });
  } catch {
    throw new Error("Unable to reach Campus Hustle. Check your connection and try again.");
  }

  const authRoute = path.startsWith("/api/v1/auth/login")
    || path.startsWith("/api/v1/auth/register")
    || path.startsWith("/api/v1/auth/refresh")
    || path.startsWith("/api/v1/auth/logout");

  if (response.status === 401 && retry && !authRoute && refreshToken) {
    if (await refreshAccessToken()) {
      headers.set("Authorization", \`Bearer \${accessToken}\`);
      response = await fetch(\`\${API_BASE}\${path}\`, { ...init, headers });
    }
  }

  if (!response.ok) throw new Error(await errorMessage(response));
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  async health(): Promise<boolean> {
    try {
      const response = await fetch(\`\${API_BASE}/health\`, { headers: { Accept: "application/json" } });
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
        await request<void>(\`/api/v1/auth/logout?refresh_token=\${encodeURIComponent(currentRefresh)}\`, {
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
    return request<Listing[]>(\`/api/v1/listings?\${params.toString()}\`);
  },

  listing(id: string) {
    return request<Listing>(\`/api/v1/listings/\${encodeURIComponent(id)}\`);
  },

  createListing(payload: ListingPayload) {
    return request<Listing>("/api/v1/listings", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  deleteListing(id: string) {
    return request<void>(\`/api/v1/listings/\${encodeURIComponent(id)}\`, { method: "DELETE" });
  }
};