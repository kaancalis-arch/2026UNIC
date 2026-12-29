BEGIN;

ALTER TABLE public.student_profile_notes
  ADD COLUMN note_type text NOT NULL DEFAULT 'reminder';

ALTER TABLE public.student_profile_notes
  ADD CONSTRAINT student_profile_notes_note_type_check
  CHECK (note_type IN ('reminder', 'information'));

-- Keep the existing three-argument RPC available during frontend/edge rollout.

CREATE OR REPLACE FUNCTION public.create_student_profile_note_secure(
  p_actor_user_id uuid,
  p_student_id uuid,
  p_text text,
  p_note_type text
)
RETURNS SETOF public.student_profile_notes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  actor_name text;
  inserted_note public.student_profile_notes%ROWTYPE;
BEGIN
  PERFORM public.assert_student_profile_note_access(p_actor_user_id, p_student_id);
  IF p_text IS NULL OR p_text IS DISTINCT FROM btrim(p_text)
     OR char_length(p_text) NOT BETWEEN 1 AND 2000
     OR p_note_type IS NULL OR p_note_type NOT IN ('reminder', 'information') THEN
    RAISE EXCEPTION 'PROFILE_NOTES_INVALID_TEXT';
  END IF;

  SELECT actor.full_name INTO actor_name
  FROM public.system_users AS actor
  WHERE actor.id = p_actor_user_id AND actor.status = 'active';
  IF actor_name IS NULL OR btrim(actor_name) = '' THEN RAISE EXCEPTION 'PROFILE_NOTES_FORBIDDEN'; END IF;

  INSERT INTO public.student_profile_notes (student_id, text, note_type, author_id, author_name)
  VALUES (p_student_id, p_text, p_note_type, p_actor_user_id, actor_name)
  RETURNING * INTO inserted_note;
  RETURN NEXT inserted_note;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_student_profile_note_completed_secure(
  p_actor_user_id uuid,
  p_student_id uuid,
  p_note_id uuid,
  p_completed boolean
)
RETURNS SETOF public.student_profile_notes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  updated_note public.student_profile_notes%ROWTYPE;
BEGIN
  PERFORM public.assert_student_profile_note_access(p_actor_user_id, p_student_id);
  IF p_completed IS NULL THEN RAISE EXCEPTION 'PROFILE_NOTES_INVALID_COMPLETION'; END IF;

  UPDATE public.student_profile_notes
  SET completed = p_completed,
      completed_at = CASE WHEN p_completed THEN now() ELSE NULL END,
      completed_by = CASE WHEN p_completed THEN p_actor_user_id ELSE NULL END
  WHERE id = p_note_id
    AND student_id = p_student_id
  RETURNING * INTO updated_note;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_NOTES_NOTE_NOT_FOUND'; END IF;
  RETURN NEXT updated_note;
END;
$$;

-- The old Edge Function remains usable, including its legacy information-note marker.
CREATE OR REPLACE FUNCTION public.create_student_profile_note_secure(
  p_actor_user_id uuid, p_student_id uuid, p_text text
)
RETURNS SETOF public.student_profile_notes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  legacy_prefix constant text := '[[BILGI_NOTU]] ';
  information boolean := left(p_text, length(legacy_prefix)) = legacy_prefix;
BEGIN
  RETURN QUERY SELECT * FROM public.create_student_profile_note_secure(
    p_actor_user_id,
    p_student_id,
    CASE WHEN information THEN substring(p_text FROM length(legacy_prefix) + 1) ELSE p_text END,
    CASE WHEN information THEN 'information' ELSE 'reminder' END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_student_profile_note_secure(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_student_profile_note_secure(uuid, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.create_student_profile_note_secure(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_student_profile_note_secure(uuid, uuid, text, text) TO service_role;

COMMIT;
