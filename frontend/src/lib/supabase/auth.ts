import type { AuthError, Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/env";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { UserProfile } from "@/types";

export interface AuthActionResult<T = null> {
  data: T | null;
  error: string | null;
}

function formatAuthError(error: AuthError | Error | unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: string }).message);
  }
  return "An unexpected authentication error occurred. Please try again.";
}

const NOT_CONFIGURED_MESSAGE =
  "Authentication is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local.";

export function mapSupabaseUserToProfile(user: User): UserProfile {
  return {
    id: user.id,
    email: user.email ?? "",
    fullName:
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split("@")[0] ||
      "Workspace User",
    phone: (user.user_metadata?.phone as string | undefined) ?? undefined,
    organizationRole:
      (user.user_metadata?.organization_role as string | undefined) ?? undefined,
    organizationName:
      (user.user_metadata?.organization_name as string | undefined) ?? undefined,
    createdAt: user.created_at,
  };
}

export async function getCurrentSession(): Promise<
  AuthActionResult<{
    session: Session | null;
    user: UserProfile | null;
  }>
> {
  if (!isSupabaseConfigured()) {
    return { data: { session: null, user: null }, error: null };
  }

  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      return { data: null, error: formatAuthError(error) };
    }
    const supaUser = data.session?.user ?? null;
    return {
      data: {
        session: data.session,
        user: supaUser ? mapSupabaseUserToProfile(supaUser) : null,
      },
      error: null,
    };
  } catch (err) {
    return { data: null, error: formatAuthError(err) };
  }
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
}): Promise<
  AuthActionResult<{ user: UserProfile | null; needsEmailVerification: boolean }>
> {
  if (!isSupabaseConfigured()) {
    return { data: null, error: NOT_CONFIGURED_MESSAGE };
  }

  try {
    const supabase = getSupabaseClient();
    const emailRedirectTo =
      typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;

    const { data, error } = await supabase.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        emailRedirectTo,
        data: {
          full_name: params.fullName.trim(),
        },
      },
    });

    if (error) {
      return { data: null, error: formatAuthError(error) };
    }

    return {
      data: {
        user: data.user ? mapSupabaseUserToProfile(data.user) : null,
        needsEmailVerification: !data.session,
      },
      error: null,
    };
  } catch (err) {
    return { data: null, error: formatAuthError(err) };
  }
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<
  AuthActionResult<{ session: Session | null; user: UserProfile | null }>
> {
  if (!isSupabaseConfigured()) {
    return { data: null, error: NOT_CONFIGURED_MESSAGE };
  }

  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: params.email.trim(),
      password: params.password,
    });

    if (error) {
      return { data: null, error: formatAuthError(error) };
    }

    return {
      data: {
        session: data.session,
        user: data.user ? mapSupabaseUserToProfile(data.user) : null,
      },
      error: null,
    };
  } catch (err) {
    return { data: null, error: formatAuthError(err) };
  }
}

export async function requestPasswordReset(
  email: string
): Promise<AuthActionResult<null>> {
  if (!isSupabaseConfigured()) {
    return { data: null, error: NOT_CONFIGURED_MESSAGE };
  }

  try {
    const supabase = getSupabaseClient();
    const redirectTo =
      typeof window !== "undefined"
        ? `${window.location.origin}/forgot-password?mode=reset`
        : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });

    if (error) {
      return { data: null, error: formatAuthError(error) };
    }

    return { data: null, error: null };
  } catch (err) {
    return { data: null, error: formatAuthError(err) };
  }
}

export async function updateUserPassword(
  newPassword: string
): Promise<AuthActionResult<null>> {
  if (!isSupabaseConfigured()) {
    return { data: null, error: NOT_CONFIGURED_MESSAGE };
  }

  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      return { data: null, error: formatAuthError(error) };
    }

    return { data: null, error: null };
  } catch (err) {
    return { data: null, error: formatAuthError(err) };
  }
}

export async function signOutUser(): Promise<AuthActionResult<null>> {
  if (!isSupabaseConfigured()) {
    return { data: null, error: null };
  }

  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      return { data: null, error: formatAuthError(error) };
    }
    return { data: null, error: null };
  } catch (err) {
    return { data: null, error: formatAuthError(err) };
  }
}
