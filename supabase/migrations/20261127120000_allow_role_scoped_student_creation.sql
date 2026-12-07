BEGIN;

CREATE OR REPLACE FUNCTION public.core_actor_can_read_student(
  target_branch_id uuid,
  target_counselor_id uuid,
  target_representative_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.system_users AS actor
    WHERE actor.id = auth.uid()
      AND actor.status = 'active'
      AND (
        actor.role IN ('Super Admin', 'Admin')
        OR (
          actor.role = 'Şube Müdürü'
          AND actor.branch_id = target_branch_id
          AND EXISTS (
            SELECT 1 FROM public.branches AS branch
            WHERE branch.id = actor.branch_id AND branch.status = 'active'
          )
        )
        OR (
          actor.role IN ('Danışman', 'Temsilci', 'Öğrenci Temsilci', 'Öğrenci Temsilcisi')
          AND actor.branch_id = target_branch_id
          AND actor.id IN (target_counselor_id, target_representative_id)
          AND EXISTS (
            SELECT 1 FROM public.branches AS branch
            WHERE branch.id = actor.branch_id AND branch.status = 'active'
          )
        )
      )
  );
$$;

ALTER FUNCTION public.core_actor_can_read_student(uuid, uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.core_actor_can_read_student(uuid, uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.core_actor_can_read_student(uuid, uuid, uuid)
  TO authenticated;

DROP POLICY IF EXISTS student_profiles_select_scoped ON public.student_profiles;
CREATE POLICY student_profiles_select_scoped
ON public.student_profiles
FOR SELECT
TO authenticated
USING (public.core_actor_can_read_student(branch_id, counselor_id, representative_id));

DROP POLICY IF EXISTS student_profiles_update_scoped ON public.student_profiles;
CREATE POLICY student_profiles_update_scoped
ON public.student_profiles
FOR UPDATE
TO authenticated
USING (public.core_actor_can_read_student(branch_id, counselor_id, representative_id))
WITH CHECK (public.core_actor_can_read_student(branch_id, counselor_id, representative_id));

CREATE OR REPLACE FUNCTION public.core_actor_can_insert_student(
  target_branch_id uuid,
  target_counselor_id uuid,
  target_representative_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.system_users AS actor
    JOIN public.branches AS actor_branch
      ON actor_branch.id = actor.branch_id
     AND actor_branch.status = 'active'
    JOIN public.system_users AS counselor
      ON counselor.id = target_counselor_id
     AND counselor.status = 'active'
     AND counselor.role IN ('Şube Müdürü', 'Danışman')
     AND counselor.branch_id = target_branch_id
    WHERE actor.id = auth.uid()
      AND actor.status = 'active'
      AND actor.branch_id = target_branch_id
      AND (
        actor.role = 'Şube Müdürü'
        OR (actor.role = 'Danışman' AND target_counselor_id = actor.id)
        OR (
          actor.role IN ('Temsilci', 'Öğrenci Temsilci', 'Öğrenci Temsilcisi')
          AND target_counselor_id = actor.parent_user_id
          AND target_representative_id = actor.id
        )
      )
  );
$$;

ALTER FUNCTION public.core_actor_can_insert_student(uuid, uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.core_actor_can_insert_student(uuid, uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.core_actor_can_insert_student(uuid, uuid, uuid)
  TO authenticated;

DROP POLICY IF EXISTS student_profiles_insert_scoped ON public.student_profiles;
CREATE POLICY student_profiles_insert_scoped
ON public.student_profiles
FOR INSERT
TO authenticated
WITH CHECK (
  public.core_actor_can_insert_student(branch_id, counselor_id, representative_id)
);

CREATE OR REPLACE FUNCTION public.require_student_assignment_rpc()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
  IF current_user = 'postgres' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' AND (
    public.core_actor_is_active_global_admin()
    OR public.core_actor_can_insert_student(
      NEW.branch_id,
      NEW.counselor_id,
      NEW.representative_id
    )
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'ASSIGNMENT_RPC_REQUIRED';
END;
$$;

ALTER FUNCTION public.require_student_assignment_rpc() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.require_student_assignment_rpc()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.validate_student_responsible_user()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  responsible public.system_users%ROWTYPE;
BEGIN
  IF NEW.counselor_id IS NULL THEN RETURN NEW; END IF;

  SELECT * INTO responsible
  FROM public.system_users
  WHERE id = NEW.counselor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Seçilen sorumlu kullanıcı bulunamadı.';
  END IF;
  IF responsible.role NOT IN ('Şube Müdürü', 'Danışman') THEN
    RAISE EXCEPTION 'Öğrenci yalnızca Şube Müdürü veya Danışmana atanabilir.';
  END IF;
  IF responsible.status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Öğrenci yalnızca aktif bir kullanıcıya atanabilir.';
  END IF;
  IF NEW.branch_id IS NULL OR NEW.branch_id IS DISTINCT FROM responsible.branch_id THEN
    RAISE EXCEPTION 'Öğrenci ile sorumlu kullanıcı aynı şubede olmalıdır.';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
