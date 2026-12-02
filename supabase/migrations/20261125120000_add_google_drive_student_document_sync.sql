BEGIN;

ALTER TABLE public.student_documents
  ADD COLUMN IF NOT EXISTS google_drive_file_id text,
  ADD COLUMN IF NOT EXISTS google_drive_folder_id text;

CREATE UNIQUE INDEX IF NOT EXISTS student_documents_google_drive_file_id_idx
  ON public.student_documents (google_drive_file_id)
  WHERE google_drive_file_id IS NOT NULL;

COMMENT ON COLUMN public.student_documents.google_drive_file_id
  IS 'Server-side Google Drive copy identifier; never accepted from browser clients.';
COMMENT ON COLUMN public.student_documents.google_drive_folder_id
  IS 'Google Drive student folder containing the synchronized copy.';

COMMIT;
