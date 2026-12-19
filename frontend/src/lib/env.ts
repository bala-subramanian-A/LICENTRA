/**
 * Public frontend environment configuration.
 * Never place secret keys or Supabase service-role keys in NEXT_PUBLIC_* variables.
 */
export function getApiBaseUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !key) return false;

  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      !key.startsWith("sb_secret_")
    );
  } catch {
    return false;
  }
}
