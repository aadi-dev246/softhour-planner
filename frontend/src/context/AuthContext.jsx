import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  authApi,
  clearAccessToken,
  registerUnauthorizedHandler,
  setAccessToken,
} from "../lib/apiClient";
import { useTheme } from "./ThemeContext";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { setTheme, setReducedMotion } = useTheme();
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const syncUserPreferences = useCallback(
    (userData) => {
      const prefs = userData?.preferences;
      if (!prefs) return;
      if (prefs.theme === "light" || prefs.theme === "dark") {
        setTheme(prefs.theme);
      }
      if (typeof prefs.reduced_motion === "boolean") {
        setReducedMotion(prefs.reduced_motion);
      }
    },
    [setTheme, setReducedMotion]
  );

  const clearSession = useCallback(() => {
    clearAccessToken();
    setUser(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(clearSession);
    return () => registerUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const data = await authApi.refresh();
        if (active && data?.user) {
          setUser(data.user);
          syncUserPreferences(data.user);
        }
      } catch {
        if (active) {
          clearAccessToken();
          setUser(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, [syncUserPreferences]);

  const login = useCallback(
    async ({ email, password }) => {
      const data = await authApi.login({ email, password });
      setAccessToken(data.access_token);
      setUser(data.user);
      syncUserPreferences(data.user);
      return data.user;
    },
    [syncUserPreferences]
  );

  const register = useCallback(
    async ({ name, email, password }) => {
      const data = await authApi.register({ name, email, password });
      setAccessToken(data.access_token);
      setUser(data.user);
      syncUserPreferences(data.user);
      return data.user;
    },
    [syncUserPreferences]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session state even if network/session already expired
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const setUserFromProfile = useCallback(
    (nextUser) => {
      setUser(nextUser);
      syncUserPreferences(nextUser);
    },
    [syncUserPreferences]
  );

  const setPreferencesOnUser = useCallback(
    (nextPrefs) => {
      setUser((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, preferences: nextPrefs };
        syncUserPreferences(updated);
        return updated;
      });
    },
    [syncUserPreferences]
  );

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      logout,
      clearSession,
      setUserFromProfile,
      setPreferencesOnUser,
    }),
    [
      user,
      isLoading,
      login,
      register,
      logout,
      clearSession,
      setUserFromProfile,
      setPreferencesOnUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
