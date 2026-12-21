-- 2026-12-10 - point teams.logo_url at the Supabase Storage copies.
--
-- OPTIONAL. Run only after backend/scripts/verify-team-crests.mjs reports 30/30 ok.
-- The original CDN URLs are copied into teams_backup_20261210_logo first.
-- Nothing is deleted and no other column is touched.

BEGIN;

CREATE TABLE IF NOT EXISTS teams_backup_20261210_logo AS
SELECT id, logo_url FROM teams;

UPDATE teams AS t
SET logo_url = v.url
FROM (VALUES
  ('ac-milan', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/ac-milan.png'),
  ('arsenal', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/arsenal.png'),
  ('athletic', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/athletic.png'),
  ('atletico', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/atletico.png'),
  ('barcelona', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/barcelona.png'),
  ('bayern', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/bayern.png'),
  ('chelsea', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/chelsea.png'),
  ('dortmund', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/dortmund.png'),
  ('eintracht', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/eintracht.png'),
  ('inter', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/inter.png'),
  ('juventus', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/juventus.png'),
  ('lazio', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/lazio.png'),
  ('leverkusen', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/leverkusen.png'),
  ('lille', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/lille.png'),
  ('liverpool', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/liverpool.png'),
  ('lyon', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/lyon.png'),
  ('man-city', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/man-city.png'),
  ('marseille', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/marseille.png'),
  ('monaco', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/monaco.png'),
  ('napoli', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/napoli.png'),
  ('newcastle', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/newcastle.png'),
  ('nice', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/nice.png'),
  ('psg', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/psg.png'),
  ('rb-leipzig', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/rb-leipzig.png'),
  ('real-madrid', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/real-madrid.png'),
  ('real-sociedad', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/real-sociedad.png'),
  ('roma', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/roma.png'),
  ('sevilla', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/sevilla.png'),
  ('stuttgart', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/stuttgart.png'),
  ('tottenham', 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images/teams/tottenham.png')
) AS v(id, url)
WHERE t.id = v.id
  AND t.logo_url IS DISTINCT FROM v.url;

COMMIT;
