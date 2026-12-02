BEGIN;

ALTER TABLE public.document_types
  ADD COLUMN IF NOT EXISTS list_type text NOT NULL DEFAULT 'general';

ALTER TABLE public.document_types
  DROP CONSTRAINT IF EXISTS document_types_list_type_check;

ALTER TABLE public.document_types
  ADD CONSTRAINT document_types_list_type_check
  CHECK (list_type IN ('general', 'additional'));

COMMENT ON COLUMN public.document_types.list_type IS
  'Belge türünün genel listede mi yoksa ek listede mi gösterileceğini belirtir.';

COMMIT;
