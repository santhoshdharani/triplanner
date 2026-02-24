// API Service for Backend Communication
// All geographic data comes from Google Maps APIs via the backend (no hallucination).
// Exchange rates come from open.er-api.com (live).
// SOS alerts dispatched via Twilio SMS/WhatsApp/Call + SMTP email.
import axios from "axios";
import { ErrorHandler } from "../utils/errors.jsx";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000, // 30 second timeout
});

// Request interceptor for adding auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("authToken");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Add request ID for tracking
    config.headers["X-Request-ID"] =
      crypto.randomUUID?.() || Date.now().toString();

    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => {
    // Log successful responses for debugging
    console.debug("API Response:", response.config.url, response.data);
    return response;
  },
  (error) => {
    const status = error.response?.status;

    // 503 means an optional backend service (e.g. Firebase) is temporarily
    // unavailable. Callers like loadUserPrefs already handle this silently,
    // so we skip the global error toast and only log to the console.
    if (status === 503) {
      console.warn(
        "Service temporarily unavailable (503):",
        error.config?.url,
        "– degraded mode active, non-critical features may be limited.",
      );
      return Promise.reject(error);
    }

    // Callers can set { skipToast: true } in their axios request config
    // to suppress the global error toast and handle the error themselves.
    if (error.config?.skipToast) {
      return Promise.reject(error);
    }

    // Check if we're offline
    if (!navigator.onLine) {
      console.warn("Offline: API request failed due to no connection");
    } else {
      // Use the centralized error handler for all other errors
      ErrorHandler.handleApiError(error);
      console.error(
        "API Error:",
        error.response?.data || error.message || error,
      );
    }

    return Promise.reject(error);
  },
);

// Itinerary API
export const itineraryApi = {
  generate: async (data) => {
    const response = await api.post("/generate-itinerary", data);
    return response.data;
  },

  replan: async (data) => {
    const response = await api.post("/replan", data);
    return response.data;
  },

  getSafetyInfo: async (city) => {
    const response = await api.get(`/safety-info/${encodeURIComponent(city)}`);
    return response.data;
  },

  getCulturalTips: async (destination) => {
    const response = await api.get(
      `/cultural-tips/${encodeURIComponent(destination)}`,
    );
    return response.data;
  },
};

// Plans API
export const plansApi = {
  save: async (data) => {
    const response = await api.post("/save-plan", data);
    return response.data;
  },

  get: async (tripId) => {
    const response = await api.get(`/get-plan/${tripId}`);
    return response.data;
  },

  getUserPlans: async (userId) => {
    const response = await api.get(`/user-plans/${userId}`);
    return response.data;
  },

  delete: async (tripId) => {
    const response = await api.delete(`/delete-plan/${tripId}`);
    return response.data;
  },
};

// Notes API
export const notesApi = {
  create: async (data) => {
    const response = await api.post("/notes", data);
    return response.data;
  },

  getByTrip: async (tripId) => {
    const response = await api.get(`/notes/${tripId}`);
    return response.data;
  },

  delete: async (noteId) => {
    const response = await api.delete(`/notes/${noteId}`);
    return response.data;
  },

  summarize: async (data) => {
    const response = await api.post("/notes/summarize", data);
    return response.data;
  },

  getByUser: async (userId, tripId = null) => {
    let url = `/notes/user/${userId}`;
    if (tripId) {
      url += `?trip_id=${encodeURIComponent(tripId)}`;
    }
    const response = await api.get(url);
    return response.data;
  },

  getByLocation: async (lat, lng) => {
    const response = await api.get(`/notes/location?lat=${lat}&lng=${lng}`);
    return response.data;
  },

  getByTag: async (tag, userId = null) => {
    let url = `/notes/tag/${encodeURIComponent(tag)}`;
    if (userId) {
      url += `?user_id=${userId}`;
    }
    const response = await api.get(url);
    return response.data;
  },

  export: async (data) => {
    const response = await api.post("/notes/export", data);
    return response.data;
  },
};

// Guides API
export const guidesApi = {
  getByCity: async (city) => {
    const response = await api.get(`/guides/${encodeURIComponent(city)}`);
    return response.data;
  },

  register: async (data) => {
    const response = await api.post("/guides/register", data);
    return response.data;
  },

  getProfile: async (guideId) => {
    const response = await api.get(`/guides/profile/${guideId}`);
    return response.data;
  },

  getCities: async () => {
    const response = await api.get("/guides/cities");
    return response.data;
  },
};

// Hidden Gems API
export const hiddenGemsApi = {
  getByCity: async (city, limit = 20) => {
    const response = await api.get(
      `/hidden-gems/${encodeURIComponent(city)}?limit=${limit}`,
    );
    return response.data;
  },

  submit: async (data) => {
    const response = await api.post("/hidden-gems", data);
    return response.data;
  },

  getCategories: async () => {
    const response = await api.get("/hidden-gems/categories");
    return response.data;
  },

  getFeatured: async () => {
    const response = await api.get("/hidden-gems/featured");
    return response.data;
  },

  review: async (id, data) => {
    const response = await api.post(`/hidden-gems/${id}/review`, data);
    return response.data;
  },

  getReviews: async (id) => {
    const response = await api.get(`/hidden-gems/${id}/reviews`);
    return response.data;
  },

  vote: async (id, userId) => {
    const response = await api.post(`/hidden-gems/${id}/upvote`, {
      user_id: userId,
    });
    return response.data;
  },

  getAiSummary: async (id, name, city) => {
    const response = await api.get(
      `/hidden-gems/${id}/ai-summary?place_name=${encodeURIComponent(name)}&city=${encodeURIComponent(city)}`,
    );
    return response.data;
  },
};

// Chatbot API
export const chatApi = {
  send: async (data) => {
    const response = await api.post("/chat", data);
    return response.data;
  },

  quickAction: async (action, tripId) => {
    const response = await api.post(
      `/chat/quick-action?action=${action}&trip_id=${tripId}`,
    );
    return response.data;
  },

  getSuggestions: async () => {
    const response = await api.get("/chat/suggestions");
    return response.data;
  },
};

// Budget API – live exchange rates from open.er-api.com
export const budgetApi = {
  /**
   * Estimate trip cost with live currency conversion.
   * Returns USD, user preferred currency, and local destination currency.
   */
  estimate: async ({
    destination,
    duration,
    budget_mode,
    travelers,
    user_currency = "USD",
  }) => {
    const response = await api.post("/budget/estimate", {
      destination,
      duration,
      budget_mode,
      travelers,
      user_currency,
    });
    return response.data;
  },

  /**
   * Get live exchange rate between two currencies.
   * Data from open.er-api.com – no stale/hardcoded rates.
   */
  exchangeRate: async (from, to, amount = 1) => {
    const response = await api.get("/budget/exchange-rate", {
      params: { from_currency: from, to_currency: to, amount },
    });
    return response.data;
  },

  /**
   * Recalculate remaining budget from logged expenses.
   */
  recalculate: async ({ current_budget, expenses }) => {
    const response = await api.post("/budget/recalculate", {
      current_budget,
      expenses,
    });
    return response.data;
  },

  /**
   * List all supported currencies with live USD exchange rates.
   */
  getCurrencies: async () => {
    const response = await api.get("/budget/currencies");
    return response.data;
  },

  /**
   * Get local currency for a destination city.
   */
  getDestinationCurrency: async (destination) => {
    const response = await api.get(
      `/budget/destination-currency/${encodeURIComponent(destination)}`,
    );
    return response.data;
  },

  /**
   * AI-powered budget estimate using Claude MCP tools (real exchange rates + geocoding).
   */
  aiEstimate: async ({
    destination,
    duration,
    budget_mode,
    travelers,
    user_currency = "USD",
    daily_budget_usd,
  }) => {
    const response = await api.post("/budget/ai-estimate", {
      destination,
      duration,
      budget_mode,
      travelers,
      user_currency,
      daily_budget_usd,
    });
    return response.data;
  },
};

// Safety API
export const safetyApi = {
  getReport: async (city) => {
    const response = await api.get(
      `/safety/report/${encodeURIComponent(city)}`,
    );
    return response.data;
  },

  getEmergencyNumbers: async (country) => {
    const response = await api.get(
      `/safety/emergency/${encodeURIComponent(country)}`,
    );
    return response.data;
  },

  /**
   * Send a REAL emergency SOS alert.
   * @param {Object} data
   * @param {string} [data.uid]              - Firebase UID (fetches guardian from Firestore)
   * @param {string} [data.user_name]        - Traveler's name
   * @param {string} [data.user_phone]       - Traveler's phone
   * @param {string} [data.message]          - Custom SOS message
   * @param {Object} [data.location]         - { lat, lng, address }
   * @param {string[]} [data.channels]       - ["sms","whatsapp","email","call"]
   * @param {Object[]} [data.contacts]       - Manual contacts override
   * @param {string} [data.blood_group]
   * @param {string} [data.medical_conditions]
   */
  sendSOS: async (data) => {
    const response = await api.post("/safety/sos", data);
    return response.data;
  },

  getWeather: async (city) => {
    const response = await api.get(
      `/safety/weather/${encodeURIComponent(city)}`,
    );
    return response.data;
  },

  getHeatMap: async (city) => {
    const response = await api.get(
      `/safety/heatmap/${encodeURIComponent(city)}`,
    );
    return response.data;
  },

  getAdvisories: async (city) => {
    const response = await api.get(
      `/safety/advisories/${encodeURIComponent(city)}`,
    );
    return response.data;
  },

  getRiskLevel: async (city) => {
    const response = await api.get(
      `/safety/risk-level/${encodeURIComponent(city)}`,
    );
    return response.data;
  },

  getRealTimeAlerts: async (city) => {
    const response = await api.get(
      `/safety/real-time-alerts/${encodeURIComponent(city)}`,
    );
    return response.data;
  },
};

// Geo API – all data from Google Maps APIs (no hallucination)
export const geoApi = {
  /**
   * Get real distance & duration between two locations (single mode).
   */
  getDistance: async (origin, destination, mode = "driving") => {
    const response = await api.get("/geo/distance", {
      params: { origin, destination, mode },
    });
    return response.data;
  },

  /**
   * Get distance & duration for all travel modes at once + recommended mode.
   */
  getMultiModeDistance: async (origin, destination) => {
    const response = await api.get("/geo/distance/multi-mode", {
      params: { origin, destination },
    });
    return response.data;
  },

  /**
   * Get turn-by-turn route steps.
   */
  getRoute: async (origin, destination, mode = "driving", waypoints = null) => {
    const params = { origin, destination, mode };
    if (waypoints) params.waypoints = waypoints.join(",");
    const response = await api.get("/geo/route", { params });
    return response.data;
  },

  /**
   * Full trip route summary: distance (all modes) + recommended mode +
   * popular real places at destination + geocoded coordinates.
   * Used by PlanGenerator before generating an itinerary.
   */
  getTripSummary: async (origin, destination, interests = []) => {
    const params = { origin, destination };
    if (interests.length) params.interests = interests.join(",");

    // Fail fast: trip-summary is non-critical enrichment data.
    // Use a 10 s per-attempt timeout (overrides the global 30 s) and
    // retry up to 2 times with exponential back-off on transient failures
    // (timeouts, 502/503/504).  Any other error is rethrown immediately.
    const TIMEOUT_MS = 10_000;
    const MAX_RETRIES = 2;

    let lastError;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const response = await api.get("/geo/trip-summary", {
          params,
          skipToast: true,
          timeout: TIMEOUT_MS, // per-request override
        });
        return response.data;
      } catch (err) {
        lastError = err;

        const isTimeout =
          err.code === "ECONNABORTED" || err.message?.includes("timeout");
        const httpStatus = err.response?.status;
        const isRetryable =
          isTimeout ||
          httpStatus === 502 ||
          httpStatus === 503 ||
          httpStatus === 504;

        if (isRetryable && attempt < MAX_RETRIES) {
          // Exponential back-off: 1 s after attempt 0, 2 s after attempt 1
          await new Promise((resolve) =>
            setTimeout(resolve, 1_000 * (attempt + 1)),
          );
          continue;
        }

        // Non-retryable error or retries exhausted — bubble up
        throw err;
      }
    }

    // Should never reach here, but satisfy linters
    throw lastError;
  },

  /**
   * Find real nearby places via Google Maps Places API.
   */
  getNearbyPlaces: async (
    lat,
    lng,
    radius = 5000,
    placeType = "tourist_attraction",
    keyword = null,
  ) => {
    const params = { lat, lng, radius, place_type: placeType };
    if (keyword) params.keyword = keyword;
    const response = await api.get("/geo/places/nearby", { params });
    return response.data;
  },

  /**
   * Free-text place search.
   */
  searchPlaces: async (query, region = null) => {
    const params = { query };
    if (region) params.region = region;
    // skipToast: autocomplete errors are handled inline in LocationAutocomplete
    const response = await api.get("/geo/places/search", {
      params,
      skipToast: true,
    });
    return response.data;
  },

  /**
   * Detailed info for a specific Google Maps place_id.
   */
  getPlaceDetails: async (placeId) => {
    const response = await api.get(
      `/geo/places/${encodeURIComponent(placeId)}`,
    );
    return response.data;
  },

  /**
   * Convert address/place name to lat/lng.
   */
  geocode: async (address) => {
    // skipToast: geocode errors are handled inline by the caller
    const response = await api.get("/geo/geocode", {
      params: { address },
      skipToast: true,
    });
    return response.data;
  },

  /**
   * Convert lat/lng to human-readable address.
   */
  reverseGeocode: async (lat, lng) => {
    const response = await api.get("/geo/reverse-geocode", {
      params: { lat, lng },
    });
    return response.data;
  },
};

// User Profile API – Firebase profile storage & fetching for AI recommendations
export const userApi = {
  /**
   * Save (or overwrite) the full user profile in Firestore.
   * Called at the end of onboarding.
   */
  saveProfile: async (profileData) => {
    const response = await api.post("/user/profile", profileData);
    return response.data;
  },

  /**
   * Fetch the full user profile + recommendation_context by Firebase UID.
   */
  getProfile: async (uid) => {
    const response = await api.get(`/user/profile/${uid}`);
    return response.data;
  },

  /**
   * Partially update specific profile fields.
   */
  updateProfile: async (uid, updates) => {
    const response = await api.put(`/user/profile/${uid}`, updates);
    return response.data;
  },

  /**
   * Fetch only travel preferences + recommendation_context (lightweight).
   * Used by the itinerary generator.
   */
  getPreferences: async (uid) => {
    const response = await api.get(`/user/preferences/${uid}`);
    return response.data;
  },

  /**
   * Fetch guardian/emergency contact details for SOS.
   */
  getGuardianInfo: async (uid) => {
    const response = await api.get(`/user/guardian/${uid}`);
    return response.data;
  },

  /**
   * Update the user's live location in Firestore (for guardian location sharing).
   */
  updateLiveLocation: async (uid, lat, lng, address = "") => {
    const response = await api.post(`/user/location/${uid}`, {
      lat,
      lng,
      address,
      timestamp: new Date().toISOString(),
    });
    return response.data;
  },

  /**
   * Delete user profile (GDPR).
   */
  deleteProfile: async (uid) => {
    const response = await api.delete(`/user/profile/${uid}`);
    return response.data;
  },
};

// Rewards API
export const rewardsApi = {
  get: async (userId) => {
    const response = await api.get(`/rewards/${userId}`);
    return response.data;
  },

  award: async (userId, action) => {
    const response = await api.post("/rewards/award", {
      user_id: userId,
      action,
    });
    return response.data;
  },

  getLeaderboard: async () => {
    const response = await api.get("/rewards/leaderboard");
    return response.data;
  },
};

export default api;
