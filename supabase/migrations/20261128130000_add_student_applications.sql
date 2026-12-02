BEGIN;

ALTER TABLE public.student_profiles
  ADD COLUMN IF NOT EXISTS applications jsonb NOT NULL DEFAULT '[]'::jsonb;

UPDATE public.student_profiles
SET applications = '[]'::jsonb
WHERE applications IS NULL;

COMMENT ON COLUMN public.student_profiles.applications IS
  'Öğrencinin üniversite başvuruları, durumları ve başvuru notları.';

NOTIFY pgrst, 'reload schema';

COMMIT;
