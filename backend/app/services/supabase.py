from functools import lru_cache
from urllib.parse import urlparse

from supabase import Client, create_client

from app.core.config import settings


def _get_validated_supabase_config() -> tuple[str, str]:
    """Validate and return backend Supabase credentials without exposing secrets."""
    supabase_url = (settings.supabase_url or "").strip()
    supabase_key = (settings.supabase_key or "").strip()

    missing: list[str] = []
    if not supabase_url:
        missing.append("SUPABASE_URL")
    if not supabase_key:
        missing.append("SUPABASE_KEY")

    if missing:
        raise RuntimeError(
            f"Missing required backend Supabase environment variable(s): {', '.join(missing)}. "
            "Configure them in backend/.env before initializing the Supabase client."
        )

    parsed = urlparse(supabase_url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError(
            "Invalid SUPABASE_URL: expected a valid http(s) URL (for example, https://your-project-ref.supabase.co)."
        )

    return supabase_url, supabase_key


def create_supabase_client() -> Client:
    """Create a new Supabase client using backend-only environment configuration."""
    supabase_url, supabase_key = _get_validated_supabase_config()
    return create_client(supabase_url, supabase_key)


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    """Return a cached reusable Supabase client instance for backend services."""
    return create_supabase_client()
