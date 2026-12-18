import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

function readSupabaseConfig(): { supabaseUrl: string; supabaseKey: string } {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const legacyAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const supabaseKey = publishableKey || legacyAnonKey;

  const missingVars: string[] = [];

  if (!supabaseUrl) {
    missingVars.push("NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!supabaseKey) {
    missingVars.push(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or legacy NEXT_PUBLIC_SUPABASE_ANON_KEY)"
    );
  }

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required Supabase environment variable(s): ${missingVars.join(", ")}. ` +
        "Set them in frontend/.env.local before using the Supabase client."
    );
  }

  const resolvedUrl = supabaseUrl as string;
  const resolvedKey = supabaseKey as string;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(resolvedUrl);
  } catch {
    throw new Error(
      "Invalid NEXT_PUBLIC_SUPABASE_URL: expected a valid http(s) URL (for example, https://your-project-ref.supabase.co)."
    );
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(
      "Invalid NEXT_PUBLIC_SUPABASE_URL protocol: expected http: or https:."
    );
  }

  if (resolvedKey.startsWith("sb_secret_")) {
    throw new Error(
      "Invalid client Supabase key: never use a secret or service-role key in frontend NEXT_PUBLIC_* variables."
    );
  }

  return {
    supabaseUrl: resolvedUrl,
    supabaseKey: resolvedKey,
  };
}

/**
 * Create a new Supabase client instance using public frontend environment variables.
 */
export function createSupabaseClient(): SupabaseClient {
  const { supabaseUrl, supabaseKey } = readSupabaseConfig();
  return createClient(supabaseUrl, supabaseKey);
}

/**
 * Return a reusable singleton Supabase client instance for the frontend.
 */
export function getSupabaseClient(): SupabaseClient {
  if (!browserClient) {
    browserClient = createSupabaseClient();
  }
  return browserClient;
}
