CREATE TABLE IF NOT EXISTS public.roadmap_guides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country text NOT NULL CHECK (btrim(country) <> ''),
  program_type text NOT NULL CHECK (btrim(program_type) <> ''),
  department text NOT NULL DEFAULT '',
  overview text NOT NULL DEFAULT '',
  requirements jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(requirements) = 'array'),
  deadlines jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(deadlines) = 'array'),
  steps jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(steps) = 'array'),
  tuition_info text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.system_users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by uuid REFERENCES public.system_users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT roadmap_guides_unique_target UNIQUE (country, program_type, department)
);

CREATE INDEX IF NOT EXISTS roadmap_guides_active_target_idx
  ON public.roadmap_guides (is_active, country, program_type, department);

CREATE OR REPLACE FUNCTION public.set_roadmap_guide_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_roadmap_guide_updated_at_trigger ON public.roadmap_guides;
CREATE TRIGGER set_roadmap_guide_updated_at_trigger
BEFORE UPDATE ON public.roadmap_guides
FOR EACH ROW EXECUTE FUNCTION public.set_roadmap_guide_updated_at();

ALTER TABLE public.roadmap_guides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS roadmap_guides_select_authenticated ON public.roadmap_guides;
CREATE POLICY roadmap_guides_select_authenticated
ON public.roadmap_guides
FOR SELECT TO authenticated
USING (
  is_active
  OR EXISTS (
    SELECT 1 FROM public.system_users actor
    WHERE actor.id = auth.uid()
      AND actor.status = 'active'
      AND actor.role IN ('Super Admin', 'Admin', 'Şube Müdürü')
  )
);

DROP POLICY IF EXISTS roadmap_guides_manage_authorized ON public.roadmap_guides;
CREATE POLICY roadmap_guides_manage_authorized
ON public.roadmap_guides
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.system_users actor
    WHERE actor.id = auth.uid()
      AND actor.status = 'active'
      AND actor.role IN ('Super Admin', 'Admin', 'Şube Müdürü')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.system_users actor
    WHERE actor.id = auth.uid()
      AND actor.status = 'active'
      AND actor.role IN ('Super Admin', 'Admin', 'Şube Müdürü')
  )
);

REVOKE ALL ON TABLE public.roadmap_guides FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.roadmap_guides TO authenticated;
GRANT ALL ON TABLE public.roadmap_guides TO service_role;

INSERT INTO public.roadmap_guides (
  id, country, program_type, department, overview, requirements, deadlines, steps, tuition_info, is_active
)
VALUES
  (
    '5be7f6e9-467c-4c68-b27d-b51698cf7df0',
    'İtalya', 'Lisans', 'Tıp',
    'İtalya''da tıp eğitimi (Medicine and Surgery), uluslararası öğrenciler için oldukça popülerdir. Eğitim süresi 6 yıldır ve genellikle IMAT (International Medical Admissions Test) sınavı ile öğrenci kabul edilir.',
    '["Lise Diploması", "YKS Barajını Geçmek (Tıp için yeterli puan)", "IMAT Sınav Puanı", "İngilizce Dil Belgesi (En az B2 - IELTS 6.0+)", "Üniversite Ön Kayıt (Universitaly)"]'::jsonb,
    '[{"label":"Universitaly Ön Başvuru","date":"Mayıs - Temmuz"},{"label":"IMAT Sınav Kaydı","date":"Temmuz"},{"label":"IMAT Sınav Tarihi","date":"Eylül"},{"label":"Vize Başvurusu","date":"Ağustos - Eylül"}]'::jsonb,
    '[{"title":"Hazırlık Aşaması","description":"İngilizce dil yeterliliği alınmalı ve IMAT sınavına hazırlık başlanmalı."},{"title":"Universitaly Kaydı","description":"Seçilen üniversite için portal üzerinden ön kayıt oluşturulmalı."},{"title":"Sınav Girişi","description":"Belirlenen merkezlerde IMAT sınavına girilmeli."},{"title":"Denklik ve Vize","description":"DOV (Declaration of Value) veya CIMEA belgesi alınmalı ve vize başvurusu yapılmalı."}]'::jsonb,
    'Devlet üniversitelerinde harçlar aile gelirine göre 156€ ile 4000€ arasında değişmektedir.', true
  ),
  (
    'd3123d4f-b155-4ab0-bc60-43e128dcb454',
    'İtalya', 'Lisans', 'Mühendislik',
    'Politecnico di Milano ve Politecnico di Torino gibi okullar dünyada ilk sıralardadır. Giriş için genellikle TOLC-I veya okulun kendi sınavı (TIL) gerekir.',
    '["Lise Diploması", "TOLC-I Sınavı", "B2 İngilizce", "YKS Barajı"]'::jsonb,
    '[{"label":"Başvuru Dönemi","date":"Şubat - Haziran"}]'::jsonb,
    '[{"title":"Sınav","description":"TOLC sınavına online veya merkezde girilir."}]'::jsonb,
    'Yıllık 2500€ - 3800€ arası.', true
  )
ON CONFLICT (id) DO NOTHING;
