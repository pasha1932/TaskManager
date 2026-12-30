"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  api,
  refreshAccessToken,
  setSessionExpiredHandler,
} from "../api/client";
import { setAccessToken } from "../api/token";
import { useQueryClient } from "@tanstack/react-query";

export type User = { id: string; email: string; name: string };

export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: User }
  | { status: "guest" };

type AuthResponse = { user: User; accessToken: string };

type AuthContextValue = {
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const queryClient = useQueryClient();

  const refreshUser = useCallback(async () => {
    const { user } = await api<{ user: User }>("/auth/me");
    setState({ status: "authenticated", user });
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      queryClient.clear();
      setState({ status: "guest" });
    });

    void (async () => {
      const token = await refreshAccessToken();
      if (!token) {
        setState({ status: "guest" });
        return;
      }
      try {
        await refreshUser();
      } catch {
        setState({ status: "guest" });
      }
    })();
  }, [refreshUser, queryClient]);

  const startSession = useCallback((data: AuthResponse) => {
    setAccessToken(data.accessToken);
    setState({ status: "authenticated", user: data.user });
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      startSession(
        await api<AuthResponse>("/auth/login", {
          method: "POST",
          body: { email, password },
        }),
      );
    },
    [startSession],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      startSession(
        await api<AuthResponse>("/auth/register", {
          method: "POST",
          body: { name, email, password },
        }),
      );
    },
    [startSession],
  );

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // Log out locally anyway: the user asked to leave, a network error must not keep them in.
    }
    setAccessToken(null);
    queryClient.clear();
    setState({ status: "guest" });
  }, [queryClient]);

  const value = useMemo(
    () => ({ state, login, register, logout, refreshUser }),
    [state, login, register, logout, refreshUser],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
