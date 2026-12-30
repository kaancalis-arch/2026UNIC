import type { RoadmapGuide } from '../types';
import { supabase } from './supabaseClient';
import type { RoadmapImportEntry } from '../lib/roadmapExcel';

export const DEFAULT_ROADMAP_GUIDES: RoadmapGuide[] = [
  {
    id: '5be7f6e9-467c-4c68-b27d-b51698cf7df0',
    country: 'İtalya',
    programType: 'Lisans',
    department: 'Tıp',
    overview: 'İtalya\'da tıp eğitimi (Medicine and Surgery), uluslararası öğrenciler için oldukça popülerdir. Eğitim süresi 6 yıldır ve genellikle IMAT (International Medical Admissions Test) sınavı ile öğrenci kabul edilir.',
    requirements: ['Lise Diploması', 'YKS Barajını Geçmek (Tıp için yeterli puan)', 'IMAT Sınav Puanı', 'İngilizce Dil Belgesi (En az B2 - IELTS 6.0+)', 'Üniversite Ön Kayıt (Universitaly)'],
    deadlines: [
      { label: 'Universitaly Ön Başvuru', date: 'Mayıs - Temmuz' },
      { label: 'IMAT Sınav Kaydı', date: 'Temmuz' },
      { label: 'IMAT Sınav Tarihi', date: 'Eylül' },
      { label: 'Vize Başvurusu', date: 'Ağustos - Eylül' },
    ],
    steps: [
      { title: 'Hazırlık Aşaması', description: 'İngilizce dil yeterliliği alınmalı ve IMAT sınavına hazırlık başlanmalı.' },
      { title: 'Universitaly Kaydı', description: 'Seçilen üniversite için portal üzerinden ön kayıt oluşturulmalı.' },
      { title: 'Sınav Girişi', description: 'Belirlenen merkezlerde IMAT sınavına girilmeli.' },
      { title: 'Denklik ve Vize', description: 'DOV (Declaration of Value) veya CIMEA belgesi alınmalı ve vize başvurusu yapılmalı.' },
    ],
    tuitionInfo: 'Devlet üniversitelerinde harçlar aile gelirine göre 156€ ile 4000€ arasında değişmektedir.',
    isActive: true,
  },
  {
    id: 'd3123d4f-b155-4ab0-bc60-43e128dcb454',
    country: 'İtalya',
    programType: 'Lisans',
    department: 'Mühendislik',
    overview: 'Politecnico di Milano ve Politecnico di Torino gibi okullar dünyada ilk sıralardadır. Giriş için genellikle TOLC-I veya okulun kendi sınavı (TIL) gerekir.',
    requirements: ['Lise Diploması', 'TOLC-I Sınavı', 'B2 İngilizce', 'YKS Barajı'],
    deadlines: [{ label: 'Başvuru Dönemi', date: 'Şubat - Haziran' }],
    steps: [{ title: 'Sınav', description: 'TOLC sınavına online veya merkezde girilir.' }],
    tuitionInfo: 'Yıllık 2500€ - 3800€ arası.',
    isActive: true,
  },
];

const mapRow = (row: any): RoadmapGuide => ({
  id: row.id,
  country: row.country,
  programType: row.program_type,
  department: row.department,
  overview: row.overview || '',
  requirements: Array.isArray(row.requirements) ? row.requirements : [],
  deadlines: Array.isArray(row.deadlines) ? row.deadlines : [],
  steps: Array.isArray(row.steps) ? row.steps : [],
  tuitionInfo: row.tuition_info || '',
  isActive: row.is_active !== false,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toRow = (guide: RoadmapGuide) => ({
  id: guide.id,
  country: guide.country.trim(),
  program_type: guide.programType.trim(),
  department: guide.department.trim(),
  overview: guide.overview.trim(),
  requirements: guide.requirements.map(value => value.trim()).filter(Boolean),
  deadlines: guide.deadlines.filter(item => item.label.trim() || item.date.trim()),
  steps: guide.steps.filter(item => item.title.trim() || item.description.trim()),
  tuition_info: guide.tuitionInfo.trim(),
  is_active: guide.isActive,
});

export const roadmapGuideService = {
  async getAll(): Promise<RoadmapGuide[]> {
    if (!supabase) return DEFAULT_ROADMAP_GUIDES;

    const { data, error } = await supabase
      .from('roadmap_guides')
      .select('*')
      .order('country')
      .order('program_type')
      .order('department');

    if (error) {
      throw error;
    }
    return (data || []).map(mapRow);
  },

  async upsert(guide: RoadmapGuide): Promise<RoadmapGuide> {
    const { data, error } = await supabase
      .from('roadmap_guides')
      .upsert(toRow(guide), { onConflict: 'id' })
      .select()
      .single();
    if (error) throw error;
    return mapRow(data);
  },

  async upsertMany(entries: RoadmapImportEntry[]): Promise<number> {
    if (entries.length === 0) return 0;
    const { data, error } = await supabase.rpc('import_roadmap_guides_admin', {
      p_rows: entries.map(entry => ({ ...toRow(entry.guide), expected_updated_at: entry.expectedUpdatedAt })),
    });
    if (error) throw error;
    if (data !== entries.length) throw new Error('İçe aktarılan kayıt sayısı doğrulanamadı.');
    return data;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('roadmap_guides').delete().eq('id', id);
    if (error) throw error;
  },
};
