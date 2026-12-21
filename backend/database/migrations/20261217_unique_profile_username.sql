-- Case-insensitive unique usernames for public profiles.
-- Prepared only; do not apply until duplicates have been checked and the
-- migration has been approved:
--
--   SELECT lower(username), count(*)
--   FROM public.profiles
--   WHERE username IS NOT NULL
--   GROUP BY 1
--   HAVING count(*) > 1;
--
BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower_unique
  ON public.profiles (lower(username))
  WHERE username IS NOT NULL;

COMMIT;
