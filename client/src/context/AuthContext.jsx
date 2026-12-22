import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/axios.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [authLoading, setAuthLoading] = useState(Boolean(localStorage.getItem("token")));

  const clearSession = useCallback(() => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
  }, []);

  const saveSession = useCallback((newToken, newUser) => {
    localStorage.setItem("token", newToken);
    setToken(newToken);
    setUser(newUser);
  }, []);

  // Verify the saved token on initial page load using GET /api/auth/me
  useEffect(() => {
    let cancelled = false;

    const verifyToken = async () => {
      if (!token) {
        setAuthLoading(false);
        return;
      }

      // Skip extra /auth/me request right after login/register already returned user
      if (user) {
        setAuthLoading(false);
        return;
      }

      try {
        const res = await api.get("/auth/me");
        if (!cancelled) {
          setUser(res.data.user);
        }
      } catch {
        if (!cancelled) {
          clearSession();
        }
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    };

    verifyToken();

    return () => {
      cancelled = true;
    };
  }, [token, user, clearSession]);

  const register = useCallback(
    async ({ name, email, password }) => {
      const res = await api.post("/auth/register", { name, email, password });
      saveSession(res.data.token, res.data.user);
      return res.data;
    },
    [saveSession]
  );

  const login = useCallback(
    async ({ email, password }) => {
      const res = await api.post("/auth/login", { email, password });
      saveSession(res.data.token, res.data.user);
      return res.data;
    },
    [saveSession]
  );

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(token && user),
    authLoading,
    register,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return context;
}
