-- RK BlogSphere: Super-Admin-Only Editable Basic Info + Instagram-style @username
-- Run in Supabase SQL Editor

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username text,
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS dob date,
  ADD COLUMN IF NOT EXISTS gender text,
  ADD COLUMN IF NOT EXISTS state text,
  ADD COLUMN IF NOT EXISTS district text;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (lower(btrim(username)))
  WHERE username IS NOT NULL AND btrim(username) <> '';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_username_format_chk;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_username_format_chk
  CHECK (
    username IS NULL
    OR username ~ '^[a-z0-9](?:[a-z0-9._]{1,28}[a-z0-9])?$'
  );

CREATE OR REPLACE FUNCTION public.rk_is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND lower(coalesce(p.role, '')) IN ('super_admin', 'superadmin')
  );
$$;

CREATE OR REPLACE FUNCTION public.rk_enforce_super_admin_basic_details()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_super boolean := public.rk_is_super_admin();
  v_is_service boolean := (auth.role() = 'service_role');
BEGIN
  IF NEW.username IS NOT NULL THEN
    NEW.username := lower(btrim(regexp_replace(NEW.username, '^@+', '')));
    IF NEW.username = '' THEN
      NEW.username := NULL;
    END IF;
  END IF;

  IF v_is_service OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT v_is_super THEN
    IF NEW.full_name IS DISTINCT FROM OLD.full_name THEN
      RAISE EXCEPTION 'Only Super Admin can edit Full Name';
    END IF;
    IF NEW.dob IS DISTINCT FROM OLD.dob THEN
      RAISE EXCEPTION 'Only Super Admin can edit Date of Birth';
    END IF;
    IF NEW.gender IS DISTINCT FROM OLD.gender THEN
      RAISE EXCEPTION 'Only Super Admin can edit Gender';
    END IF;
    IF NEW.state IS DISTINCT FROM OLD.state THEN
      RAISE EXCEPTION 'Only Super Admin can edit State';
    END IF;
    IF NEW.district IS DISTINCT FROM OLD.district THEN
      RAISE EXCEPTION 'Only Super Admin can edit District';
    END IF;
    IF OLD.username IS NOT NULL AND btrim(OLD.username) <> '' AND NEW.username IS DISTINCT FROM OLD.username THEN
      RAISE EXCEPTION 'Only Super Admin can change an existing username';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rk_enforce_locked_basic_details ON public.profiles;
DROP TRIGGER IF EXISTS trg_rk_enforce_super_admin_basic_details ON public.profiles;

CREATE TRIGGER trg_rk_enforce_super_admin_basic_details
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.rk_enforce_super_admin_basic_details();
