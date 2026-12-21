import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, type AppMode, type UserProfile } from "@/lib/api";

export interface AuthContextValue {
  user: UserProfile | null;
  authenticated: boolean;
  loading: boolean;
  mode: AppMode;
  refreshAuth: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (email: string, password: string) => Promise<UserProfile>;
  loginAsGuest: () => Promise<UserProfile>;
  logout: () => Promise<void>;
  updateUsername: (username: string) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<AppMode>(() => api.getCachedMode() ?? "local");

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const detectedMode = await api.getMode();
      setMode(detectedMode);
      const result = await api.auth.checkAuth();
      if (result.authenticated && result.user) {
        setUser(result.user);
        setAuthenticated(true);
      } else {
        setUser(null);
        setAuthenticated(false);
      }
    } catch {
      setUser(null);
      setAuthenticated(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const detectedMode = await api.getMode();
        if (!active) return;
        setMode(detectedMode);

        const result = await api.auth.checkAuth();
        if (!active) return;

        if (result.authenticated && result.user) {
          setUser(result.user);
          setAuthenticated(true);
        } else {
          setUser(null);
          setAuthenticated(false);
        }
      } catch {
        if (!active) return;
        setUser(null);
        setAuthenticated(false);
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const profile = await api.auth.login(email, password);
    const detectedMode = await api.getMode();
    setMode(detectedMode);
    setUser(profile);
    setAuthenticated(true);
    return profile;
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const profile = await api.auth.register(email, password);
    const detectedMode = await api.getMode();
    setMode(detectedMode);
    setUser(profile);
    setAuthenticated(true);
    return profile;
  }, []);

  const loginAsGuest = useCallback(async () => {
    const guest = await api.auth.loginAsGuest();
    setMode("local");
    setUser(guest);
    setAuthenticated(true);
    return guest;
  }, []);

  const logout = useCallback(async () => {
    await api.auth.logout();
    setUser(null);
    setAuthenticated(false);
    const detectedMode = await api.getMode();
    setMode(detectedMode);
  }, []);

  const updateUsername = useCallback(async (username: string) => {
    const updated = await api.auth.updateProfile({ username });
    setUser((prev) =>
      prev ? { ...prev, ...updated, username: updated.username } : updated
    );
    return updated;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authenticated,
      loading,
      mode,
      refreshAuth,
      login,
      register,
      loginAsGuest,
      logout,
      updateUsername,
    }),
    [
      user,
      authenticated,
      loading,
      mode,
      refreshAuth,
      login,
      register,
      loginAsGuest,
      logout,
      updateUsername,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
