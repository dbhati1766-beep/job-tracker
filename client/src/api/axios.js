import axios from "axios";

// Trim trailing slashes so both https://api.example.com and https://api.example.com/api work
const rawApiUrl = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");

// Local dev omits VITE_API_URL and uses Vite's proxy for both /api and /socket.io
export const API_BASE_URL = rawApiUrl
  ? rawApiUrl.endsWith("/api")
    ? rawApiUrl
    : `${rawApiUrl}/api`
  : "/api";

export const SOCKET_URL = rawApiUrl
  ? rawApiUrl.endsWith("/api")
    ? rawApiUrl.slice(0, -4)
    : rawApiUrl
  : undefined;

let unauthorizedHandler = null;

export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Automatically attach the saved JWT token to every outgoing request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Clear expired/invalid sessions automatically on 401 (except login/register attempts)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || "";
    const isAuthAttempt = url.includes("/auth/login") || url.includes("/auth/register");

    if (status === 401 && !isAuthAttempt && typeof unauthorizedHandler === "function") {
      unauthorizedHandler();
    }

    return Promise.reject(error);
  }
);

export const getApiErrorMessage = (error, fallback = "Something went wrong.") => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.message === "Network Error") {
    return "Unable to reach the server. Please check your connection and try again.";
  }
  return fallback;
};

export default api;
