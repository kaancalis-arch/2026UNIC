CREATE OR REPLACE FUNCTION public.import_roadmap_guides_admin(p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE n integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.system_users actor
    WHERE actor.id = auth.uid() AND actor.status = 'active' AND actor.role IN ('Admin', 'Super Admin')
  ) THEN RAISE EXCEPTION 'ROADMAP_IMPORT_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN RAISE EXCEPTION 'ROADMAP_IMPORT_INVALID'; END IF;
  n := jsonb_array_length(p_rows);
  IF n NOT BETWEEN 1 AND 500 OR octet_length(p_rows::text) > 4000000 THEN RAISE EXCEPTION 'ROADMAP_IMPORT_LIMIT'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(id uuid, country text, program_type text, department text, overview text, requirements jsonb, deadlines jsonb, steps jsonb, tuition_info text, is_active boolean, expected_updated_at timestamptz)
    WHERE x.id IS NULL OR x.country IS NULL OR x.program_type IS NULL OR x.department IS NULL OR x.overview IS NULL OR btrim(x.overview) = ''
      OR x.is_active IS NULL OR x.tuition_info IS NULL
      OR jsonb_typeof(x.requirements) IS DISTINCT FROM 'array' OR jsonb_typeof(x.deadlines) IS DISTINCT FROM 'array' OR jsonb_typeof(x.steps) IS DISTINCT FROM 'array'
      OR NOT EXISTS (SELECT 1 FROM public.countries c WHERE c.name = x.country)
      OR NOT (x.program_type IN ('Lisans','Yüksek Lisans','Yaz Okulu','Dil Okulu') OR EXISTS (SELECT 1 FROM public.interested_programs p WHERE p.name = x.program_type))
      OR (x.department <> '' AND NOT EXISTS (SELECT 1 FROM public.programs p WHERE p.name = x.department))
  ) THEN RAISE EXCEPTION 'ROADMAP_IMPORT_INVALID'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(id uuid, country text, program_type text, department text)
    GROUP BY id HAVING count(*) > 1
  ) OR EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(country text, program_type text, department text)
    GROUP BY country, program_type, department HAVING count(*) > 1
  ) THEN RAISE EXCEPTION 'ROADMAP_IMPORT_DUPLICATE'; END IF;
  PERFORM 1 FROM public.roadmap_guides g
  JOIN jsonb_to_recordset(p_rows) AS x(id uuid) ON g.id = x.id
  ORDER BY g.id FOR UPDATE OF g;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(id uuid, country text, program_type text, department text, expected_updated_at timestamptz)
    LEFT JOIN public.roadmap_guides g ON g.id = x.id
    WHERE (x.expected_updated_at IS NULL AND g.id IS NOT NULL)
      OR (x.expected_updated_at IS NOT NULL AND (g.id IS NULL OR g.updated_at IS DISTINCT FROM x.expected_updated_at OR (g.country,g.program_type,g.department) IS DISTINCT FROM (x.country,x.program_type,x.department)))
  ) THEN RAISE EXCEPTION 'ROADMAP_IMPORT_STALE'; END IF;
  INSERT INTO public.roadmap_guides(id,country,program_type,department,overview,requirements,deadlines,steps,tuition_info,is_active)
  SELECT id,country,program_type,department,overview,requirements,deadlines,steps,tuition_info,is_active
  FROM jsonb_to_recordset(p_rows) AS x(id uuid,country text,program_type text,department text,overview text,requirements jsonb,deadlines jsonb,steps jsonb,tuition_info text,is_active boolean)
  ON CONFLICT (id) DO UPDATE SET
    overview=excluded.overview, requirements=excluded.requirements, deadlines=excluded.deadlines,
    steps=excluded.steps, tuition_info=excluded.tuition_info, is_active=excluded.is_active;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.import_roadmap_guides_admin(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_roadmap_guides_admin(jsonb) TO authenticated;
