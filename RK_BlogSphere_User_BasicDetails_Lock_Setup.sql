-- RK BlogSphere: Non-Editable User Basic Details (Name, DOB, Gender, State, District)
-- Run in Supabase SQL Editor

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS dob date,
  ADD COLUMN IF NOT EXISTS gender text,
  ADD COLUMN IF NOT EXISTS state text,
  ADD COLUMN IF NOT EXISTS district text;

-- Enforce immutability of locked basic identity fields on normal profile updates
-- (once set to a non-empty value, regular updates cannot overwrite them)
CREATE OR REPLACE FUNCTION public.rk_enforce_locked_basic_details()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF OLD.full_name IS NOT NULL AND btrim(OLD.full_name) <> '' AND NEW.full_name IS DISTINCT FROM OLD.full_name THEN
    NEW.full_name := OLD.full_name;
  END IF;
  IF OLD.dob IS NOT NULL AND NEW.dob IS DISTINCT FROM OLD.dob THEN
    NEW.dob := OLD.dob;
  END IF;
  IF OLD.gender IS NOT NULL AND btrim(OLD.gender) <> '' AND NEW.gender IS DISTINCT FROM OLD.gender THEN
    NEW.gender := OLD.gender;
  END IF;
  IF OLD.state IS NOT NULL AND btrim(OLD.state) <> '' AND NEW.state IS DISTINCT FROM OLD.state THEN
    NEW.state := OLD.state;
  END IF;
  IF OLD.district IS NOT NULL AND btrim(OLD.district) <> '' AND NEW.district IS DISTINCT FROM OLD.district THEN
    NEW.district := OLD.district;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rk_enforce_locked_basic_details ON public.profiles;
CREATE TRIGGER trg_rk_enforce_locked_basic_details
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.rk_enforce_locked_basic_details();
