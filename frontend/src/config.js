// ==========================================
// ARIA - CENTRAL API CONFIGURATION
// ==========================================

const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://127.0.0.1:5000"
).replace(/\/+$/, "");

// ==========================================
// BACKWARD COMPATIBILITY ALIAS
// ==========================================

const API_BASE = API_BASE_URL;

// ==========================================
// BACKEND ENDPOINTS
// ==========================================

const API_ENDPOINTS = {
  settings: `${API_BASE_URL}/api/settings`,

  resetSettings:
    `${API_BASE_URL}/api/settings/reset`,

  orders:
    `${API_BASE_URL}/api/orders`,

  history:
    `${API_BASE_URL}/api/history`,

  livekitToken:
    `${API_BASE_URL}/api/livekit/token`
};

// ==========================================
// EXPORTS
// ==========================================

export {
  API_BASE,
  API_BASE_URL,
  API_ENDPOINTS
};