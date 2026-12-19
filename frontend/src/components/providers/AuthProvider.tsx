"use client";

import * as React from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/env";
import {
  getCurrentSession,
  mapSupabaseUserToProfile,
  signOutUser,
} from "@/lib/supabase/auth";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { UserProfile } from "@/types";

interface AuthContextValue {
  user: UserProfile | null;
  session: Session | null;
  isLoading: boolean;
  isConfigured: boolean;
  refreshSession: () => Promise<void>;
  updateLocalUser: (patch: Partial<UserProfile>) => void;
  signOut: () => Promise<string | null>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();

  const [user, setUser] = React.useState<UserProfile | null>(null);
  const [session, setSession] = React.useState<Session | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(configured);

  const refreshSession = React.useCallback(async () => {
    if (!configured) {
      setSession(null);
      setUser(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const result = await getCurrentSession();
    setSession(result.data?.session ?? null);
    setUser(result.data?.user ?? null);
    setIsLoading(false);
  }, [configured]);

  React.useEffect(() => {
    if (!configured) {
      return;
    }

    let mounted = true;

    getCurrentSession().then((result) => {
      if (!mounted) return;
      setSession(result.data?.session ?? null);
      setUser(result.data?.user ?? null);
      setIsLoading(false);
    });

    const supabase = getSupabaseClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(
        nextSession?.user ? mapSupabaseUserToProfile(nextSession.user) : null
      );
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [configured]);

  const updateLocalUser = React.useCallback((patch: Partial<UserProfile>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const signOut = React.useCallback(async (): Promise<string | null> => {
    const result = await signOutUser();
    if (!result.error) {
      setSession(null);
      setUser(null);
    }
    return result.error;
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      isLoading,
      isConfigured: configured,
      refreshSession,
      updateLocalUser,
      signOut,
    }),
    [user, session, isLoading, configured, refreshSession, updateLocalUser, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
