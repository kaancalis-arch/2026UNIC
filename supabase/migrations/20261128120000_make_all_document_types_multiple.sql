BEGIN;

ALTER TABLE public.document_types
  ALTER COLUMN allow_multiple SET DEFAULT true;

UPDATE public.document_types
SET allow_multiple = true
WHERE allow_multiple IS DISTINCT FROM true;

COMMIT;
