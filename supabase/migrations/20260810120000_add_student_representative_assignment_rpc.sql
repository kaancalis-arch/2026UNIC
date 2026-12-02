BEGIN;

ALTER TABLE public.student_assignment_audit
  ADD COLUMN IF NOT EXISTS old_representative_user_id uuid,
  ADD COLUMN IF NOT EXISTS new_representative_user_id uuid;

CREATE OR REPLACE FUNCTION public.apply_student_representative_assignments(
  p_actor_user_id uuid,
  p_student_ids uuid[],
  p_representative_user_id uuid
)
RETURNS TABLE (changed_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  actor public.system_users%ROWTYPE;
  representative public.system_users%ROWTYPE;
  target_count integer;
  audit_count integer;
BEGIN
  IF p_actor_user_id IS NULL
     OR p_student_ids IS NULL
     OR cardinality(p_student_ids) NOT BETWEEN 1 AND 100
     OR array_position(p_student_ids, NULL) IS NOT NULL
     OR (SELECT count(DISTINCT student_id) FROM unnest(p_student_ids) AS student_id)
        <> cardinality(p_student_ids) THEN
    RAISE EXCEPTION 'ASSIGNMENT_INVALID_PAYLOAD';
  END IF;

  SELECT system_actor.* INTO actor
  FROM public.system_users AS system_actor
  WHERE system_actor.id = p_actor_user_id
  FOR SHARE;

  IF NOT FOUND OR actor.status IS DISTINCT FROM 'active'
     OR actor.role NOT IN ('Super Admin', 'Admin', 'Şube Müdürü') THEN
    RAISE EXCEPTION 'ASSIGNMENT_FORBIDDEN';
  END IF;

  PERFORM student.id
  FROM public.student_profiles AS student
  WHERE student.id = ANY (p_student_ids)
  ORDER BY student.id
  FOR UPDATE;
  GET DIAGNOSTICS target_count = ROW_COUNT;

  IF target_count <> cardinality(p_student_ids) THEN
    RAISE EXCEPTION 'ASSIGNMENT_STUDENT_NOT_FOUND';
  END IF;

  IF actor.role = 'Şube Müdürü' AND (
    actor.branch_id IS NULL OR EXISTS (
      SELECT 1 FROM public.student_profiles AS student
      WHERE student.id = ANY (p_student_ids)
        AND student.branch_id IS DISTINCT FROM actor.branch_id
    )
  ) THEN
    RAISE EXCEPTION 'ASSIGNMENT_FORBIDDEN';
  END IF;

  IF p_representative_user_id IS NOT NULL THEN
    SELECT candidate.* INTO representative
    FROM public.system_users AS candidate
    WHERE candidate.id = p_representative_user_id
    FOR SHARE;

    IF NOT FOUND OR representative.status IS DISTINCT FROM 'active'
       OR representative.role NOT IN ('Temsilci', 'Öğrenci Temsilci')
       OR representative.branch_id IS NULL OR EXISTS (
         SELECT 1 FROM public.student_profiles AS student
         WHERE student.id = ANY (p_student_ids)
           AND student.branch_id IS DISTINCT FROM representative.branch_id
       ) THEN
      RAISE EXCEPTION 'ASSIGNMENT_BRANCH_MISMATCH';
    END IF;
  END IF;

  WITH desired AS MATERIALIZED (
    SELECT student.id, student.branch_id, student.counselor_id,
      student.representative_id AS old_representative_user_id
    FROM public.student_profiles AS student
    WHERE student.id = ANY (p_student_ids)
  ), changed AS (
    UPDATE public.student_profiles AS student
    SET representative_id = p_representative_user_id
    FROM desired
    WHERE student.id = desired.id
      AND student.representative_id IS DISTINCT FROM p_representative_user_id
    RETURNING student.id, desired.branch_id, desired.counselor_id,
      desired.old_representative_user_id,
      student.representative_id AS new_representative_user_id
  )
  INSERT INTO public.student_assignment_audit (
    student_id, actor_user_id, old_branch_id, new_branch_id,
    old_assigned_user_id, new_assigned_user_id,
    old_representative_user_id, new_representative_user_id
  )
  SELECT changed.id, p_actor_user_id, changed.branch_id, changed.branch_id,
    changed.counselor_id, changed.counselor_id,
    changed.old_representative_user_id, changed.new_representative_user_id
  FROM changed;

  GET DIAGNOSTICS audit_count = ROW_COUNT;
  RETURN QUERY SELECT audit_count;
END;
$$;

ALTER FUNCTION public.apply_student_representative_assignments(uuid, uuid[], uuid)
  OWNER TO postgres;
REVOKE ALL ON FUNCTION public.apply_student_representative_assignments(uuid, uuid[], uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.apply_student_representative_assignments(uuid, uuid[], uuid)
  TO service_role;

COMMIT;
