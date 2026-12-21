-- Prepared manually; do not apply automatically.
-- Grants authenticated users INSERT access only to their own avatar folder:
--   footly-images/avatars/<auth.uid()>/<unique>.webp
--
-- Before applying in Supabase Dashboard / SQL editor:
--   1. Review existing storage.objects policies for bucket "footly-images".
--   2. Confirm the bucket is public (public read already serves team/player assets)
--      and keep its existing public-read configuration unchanged.
--   3. Confirm no existing update/delete policy is required by this feature.
--      Avatar uploads use unique filenames and never overwrite or delete old files.
--
-- This migration intentionally does not change buckets, public read policies,
-- existing policies, or add broad upload access.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'footly_avatars_insert_own'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY "footly_avatars_insert_own"
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'footly-images'
        AND name ~ ('^avatars/' || auth.uid()::text || '/[A-Za-z0-9._-]+\.webp$')
        AND coalesce(metadata->>'mimetype', '') = 'image/webp'
      )
    $policy$;
  END IF;
END $$;
