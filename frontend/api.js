/**
 * Campus Hustle API client.
 * The UI consumes only data returned by the active FastAPI routes.
 */
const REMOTE_BACKEND_URL = "https://campus-cdti.onrender.com";
const API_BASE = ["localhost", "127.0.0.1"].includes(window.location.hostname)
  ? `${REMOTE_BACKEND_URL}/api/v1`
  : "/api/v1";
const HEALTH_URL = ["localhost", "127.0.0.1"].includes(window.location.hostname)
  ? `${REMOTE_BACKEND_URL}/health`
  : "/health";

const TOKEN_KEY = "campus_hustle_access_token";
const REFRESH_KEY = "campus_hustle_refresh_token";
const USER_KEY = "campus_hustle_user";

class CampusAPI {
  constructor() {
    this.token = localStorage.getItem(TOKEN_KEY);
    this.refreshToken = localStorage.getItem(REFRESH_KEY);
    this.user = this.loadStoredUser();
    this.backendAlive = false;
    this.latencyMs = 0;
    this.refreshing = null;
  }

  loadStoredUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || "null");
    } catch {
      return null;
    }
  }

  setSession(tokens, user = null) {
    if (tokens?.access_token) {
      this.token = tokens.access_token;
      localStorage.setItem(TOKEN_KEY, tokens.access_token);
    }
    if (tokens?.refresh_token) {
      this.refreshToken = tokens.refresh_token;
      localStorage.setItem(REFRESH_KEY, tokens.refresh_token);
    }
    if (user) {
      this.user = user;
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    }
  }

  clearSession() {
    this.token = null;
    this.refreshToken = null;
    this.user = null;
    [TOKEN_KEY, REFRESH_KEY, USER_KEY].forEach(key => localStorage.removeItem(key));
  }

  async checkHealth() {
    const startedAt = performance.now();
    try {
      const response = await fetch(HEALTH_URL, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`Health check failed (${response.status})`);
      this.backendAlive = true;
      this.latencyMs = Math.round(performance.now() - startedAt);
      return { ok: true, latency: this.latencyMs };
    } catch (error) {
      this.backendAlive = false;
      this.latencyMs = 0;
      return { ok: false, latency: 0, error: error.message };
    }
  }

  async readError(response) {
    const payload = await response.json().catch(() => ({}));
    const detail = payload.detail;
    if (Array.isArray(detail)) {
      return detail.map(item => item.msg || JSON.stringify(item)).join(", ");
    }
    return typeof detail === "string" ? detail : `Request failed (${response.status})`;
  }

  async request(endpoint, options = {}, retryAuth = true) {
    const headers = {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;

    let response;
    try {
      response = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
    } catch (error) {
      throw new Error("Cannot reach the Campus Hustle API. Check your connection and try again.");
    }

    const refreshExcluded = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"].some(path => endpoint.startsWith(path));
    if (response.status === 401 && retryAuth && this.refreshToken && !refreshExcluded) {
      const refreshed = await this.refreshAuth();
      if (refreshed) {
        headers.Authorization = `Bearer ${this.token}`;
        response = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
      }
    }
    return response;
  }

  async refreshAuth() {
    if (!this.refreshToken) return false;
    if (this.refreshing) return this.refreshing;

    this.refreshing = (async () => {
      try {
        const url = `${API_BASE}/auth/refresh?refresh_token=${encodeURIComponent(this.refreshToken)}`;
        const response = await fetch(url, { method: "POST", headers: { Accept: "application/json" } });
        if (!response.ok) {
          this.clearSession();
          return false;
        }
        this.setSession(await response.json());
        return true;
      } catch {
        this.clearSession();
        return false;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  async register(email, password, fullName, campusName) {
    const response = await this.request("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        full_name: fullName.trim(),
        campus_name: campusName.trim()
      })
    });
    if (!response.ok) throw new Error(await this.readError(response));
    return response.json();
  }

  async login(email, password) {
    const response = await this.request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase(), password })
    });
    if (!response.ok) throw new Error(await this.readError(response));

    const tokens = await response.json();
    this.setSession(tokens);
    try {
      const user = await this.getMe();
      return { tokens, user };
    } catch (error) {
      this.clearSession();
      throw new Error(`Signed in, but the user profile could not be loaded: ${error.message}`);
    }
  }

  async logout() {
    const refreshToken = this.refreshToken;
    try {
      if (refreshToken) {
        await this.request(`/auth/logout?refresh_token=${encodeURIComponent(refreshToken)}`, {
          method: "POST"
        }, false);
      }
    } finally {
      this.clearSession();
    }
  }

  async getMe() {
    const response = await this.request("/auth/me");
    if (!response.ok) throw new Error(await this.readError(response));
    const user = await response.json();
    this.setSession(null, user);
    return user;
  }

  normalizeListing(item) {
    return {
      ...item,
      price: Number(item.price),
      price_unit: item.price_unit || "/item",
      seller_name: this.user?.id === item.seller_id ? "You" : "Campus member",
      seller_avatar: null,
      seller_rating: null,
      seller_deals: null,
      seller_campus: null,
      verified_seller: false,
      condition: null,
      time_ago: null,
      distance: null,
      images: []
    };
  }

  async getListings(category = null) {
    const params = new URLSearchParams({ limit: "50", offset: "0" });
    if (category && category !== "all") params.set("category", category);
    const response = await this.request(`/listings?${params.toString()}`);
    if (!response.ok) throw new Error(await this.readError(response));
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("The listings API returned an unexpected response.");
    return data.map(item => this.normalizeListing(item));
  }

  async getListing(id) {
    const response = await this.request(`/listings/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error(await this.readError(response));
    return this.normalizeListing(await response.json());
  }

  async createListing(data) {
    if (!this.token) throw new Error("Please sign in before publishing a listing.");
    const payload = {
      title: String(data.title || "").trim(),
      description: String(data.description || "").trim(),
      category: String(data.category || "").trim(),
      price: Number(data.price),
      price_unit: data.price_unit || "/item",
      pickup_location: String(data.pickup_location || "").trim(),
      quantity: Number.parseInt(data.quantity, 10) || 1
    };
    const response = await this.request("/listings", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error(await this.readError(response));
    return this.normalizeListing(await response.json());
  }

  async updateListing(id, data) {
    if (!this.token) throw new Error("Please sign in before editing a listing.");
    const payload = {
      title: String(data.title || "").trim(),
      description: String(data.description || "").trim(),
      category: String(data.category || "").trim(),
      price: Number(data.price),
      price_unit: data.price_unit || "/item",
      pickup_location: String(data.pickup_location || "").trim(),
      quantity: Number.parseInt(data.quantity, 10) || 1
    };
    const response = await this.request(`/listings/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error(await this.readError(response));
    return this.normalizeListing(await response.json());
  }

  async deleteListing(id) {
    if (!this.token) throw new Error("Please sign in before deleting a listing.");
    const response = await this.request(`/listings/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!response.ok) throw new Error(await this.readError(response));
    return true;
  }
}

window.campusApi = new CampusAPI();
