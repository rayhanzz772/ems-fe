"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ApiError,
  getMe,
  logout as apiLogout,
  type AuthUser,
} from "@/lib/api";
import { canPermission, getPermissions } from "@/lib/rbac";
import { clearQueryCache } from "@/lib/offline-cache";

const AUTH_STORAGE_KEY = "ems-auth-user-v1";

function readStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function writeStoredUser(user: AuthUser) {
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Storage penuh tidak boleh menghalangi sesi online.
  }
}

function clearStoredUser() {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
}

type AuthContextValue = {
  user: AuthUser | null;
  permissions: readonly string[];
  loading: boolean;
  can: (permission: string) => boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setLoading(true);
    try {
      const currentUser = await getMe();
      if (currentRequestId === requestId.current) {
        const stored = readStoredUser();
        if (stored && stored.id !== currentUser.id) queryClient.clear();
        setUser(currentUser);
        writeStoredUser(currentUser);
      }
    } catch (error) {
      if (currentRequestId !== requestId.current) return;
      if (error instanceof ApiError && error.status === 401) {
        queryClient.clear();
        clearStoredUser();
        clearQueryCache();
        setUser(null);
      } else {
        // Offline atau backend tidak terjangkau: pakai sesi terakhir.
        setUser(readStoredUser());
      }
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [queryClient]);

  useEffect(() => {
    const handle = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(handle);
  }, [refresh]);

  const logout = useCallback(async () => {
    requestId.current += 1;
    setUser(null);
    setLoading(false);
    clearStoredUser();
    queryClient.clear();
    clearQueryCache();
    try {
      await apiLogout();
    } catch {
      // Offline logout tetap mengakhiri sesi lokal.
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({
      user,
      permissions: getPermissions(user),
      loading,
      can: (permission: string) => canPermission(user, permission),
      refresh,
      logout,
    }),
    [loading, logout, refresh, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
