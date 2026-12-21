-- 0001_helpers_and_extensions.sql
-- Shared extensions and trigger utility functions for LICENTRA.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Automatically update updated_at timestamp on row modification.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at := pg_catalog.now();
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
