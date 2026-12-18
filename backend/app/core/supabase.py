from functools import lru_cache
from urllib.parse import urlparse

from supabase import Client, create_client

from app.core.config import settings


def _validate_supabase_credentials() -> tuple[str, str]:
    """Validate backend Supabase URL and key without exposing secrets."""
    supabase_url = (settings.supabase_url or "").strip()
    supabase_key = (settings.supabase_key or "").strip()

    missing_vars: list[str] = []
    if not supabase_url:
        missing_vars.append("SUPABASE_URL")
    if not supabase_key:
        missing_vars.append("SUPABASE_KEY")

    if missing_vars:
        raise RuntimeError(
            f"Missing required Supabase configuration: {', '.join(missing_vars)}. "
            "Set these values in backend/.env before creating a Supabase client."
        )

    parsed_url = urlparse(supabase_url)
    if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
        raise ValueError(
            "Invalid SUPABASE_URL configuration: expected a valid http(s) URL "
            "(for example, https://your-project-ref.supabase.co)."
        )

    return supabase_url, supabase_key


def create_supabase_client() -> Client:
    """Create and return a Supabase client configured from backend settings."""
    supabase_url, supabase_key = _validate_supabase_credentials()
    return create_client(supabase_url, supabase_key)


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    """Return a cached reusable Supabase client instance."""
    return create_supabase_client()
