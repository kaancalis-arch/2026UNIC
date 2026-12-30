ALTER TABLE public.roadmap_guides
  DROP CONSTRAINT IF EXISTS roadmap_guides_department_check;

ALTER TABLE public.roadmap_guides
  ALTER COLUMN department SET DEFAULT '';
