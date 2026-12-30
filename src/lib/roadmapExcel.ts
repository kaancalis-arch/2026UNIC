import * as XLSX from 'xlsx';
import type { RoadmapGuide } from '../types';

export type RoadmapImportEntry = {
  guide: RoadmapGuide;
  existing: boolean;
  expectedUpdatedAt: string | null;
};
export type RoadmapCatalog = { countries: string[]; programTypes: string[]; departments: string[] };
type Row = Record<string, unknown>;

export const normalizeRoadmap = (value: unknown) => String(value ?? '').trim().normalize('NFC').toLocaleLowerCase('tr-TR');
const text = (value: unknown) => String(value ?? '').trim();
const key = (country: string, programType: string, department: string) =>
  JSON.stringify([country, programType, department].map(normalizeRoadmap));
const cleanLines = (value: unknown) => text(value).split(/\r?\n/).map(v => v.trim()).filter(Boolean);
const rows = (workbook: XLSX.WorkBook, name: string, required = true): Row[] => {
  const sheet = workbook.Sheets[name];
  if (!sheet) {
    if (!required) return [];
    throw new Error(`Excel dosyasında "${name}" sayfası bulunamadı.`);
  }
  const result = XLSX.utils.sheet_to_json<Row>(sheet, { defval: '', raw: true, blankrows: false });
  if (result.length > 15000) throw new Error(`"${name}" sayfasında çok fazla satır var.`);
  return result;
};
const dateText = (value: unknown) => {
  if (value instanceof Date && !Number.isNaN(value.valueOf())) return value.toLocaleDateString('tr-TR');
  if (typeof value === 'number') {
    const date = XLSX.SSF.parse_date_code(value);
    if (date) return [date.d, date.m].map(v => String(v).padStart(2, '0')).join('.') + '.' + date.y;
  }
  return text(value);
};
const canonical = (value: unknown, options: string[], field: string, allowEmpty = false) => {
  const trimmed = text(value);
  if (!trimmed && allowEmpty) return '';
  const found = options.find(option => normalizeRoadmap(option) === normalizeRoadmap(trimmed));
  if (!found) throw new Error(`"${trimmed}" sistemde tanımlı bir ${field} değil.`);
  return found;
};
const programOptions = (catalog: RoadmapCatalog) =>
  [...new Set([...catalog.programTypes, 'Lisans', 'Yüksek Lisans', 'Yaz Okulu', 'Dil Okulu'])];
const sortGroup = (group: Row[]) => {
  const used = new Set<number>();
  for (const row of group) {
    const position = Number(row['Sıra']);
    if (!Number.isInteger(position) || position < 1 || used.has(position)) throw new Error('Alt sayfalarda sıra numarası pozitif ve benzersiz olmalıdır.');
    used.add(position);
  }
  return [...group].sort((a, b) => Number(a['Sıra']) - Number(b['Sıra']));
};
const groupRows = (input: Row[], column: string, valid: Set<string>, label: string) => {
  const grouped = new Map<string, Row[]>();
  for (const row of input) {
    const code = normalizeRoadmap(row[column]);
    if (!code || !valid.has(code)) throw new Error(`"${label}" sayfasında ana kaydı olmayan satır: ${text(row[column]) || '(boş)'}.`);
    grouped.set(code, [...(grouped.get(code) || []), row]);
  }
  return (value: unknown) => sortGroup(grouped.get(normalizeRoadmap(value)) || []);
};

export function parseRoadmapExcel(workbook: XLSX.WorkBook, existing: RoadmapGuide[], catalog: RoadmapCatalog, createId: () => string = () => crypto.randomUUID()): RoadmapImportEntry[] {
  const pilot = !!workbook.Sheets['Yol Haritaları'];
  const main = rows(workbook, pilot ? 'Yol Haritaları' : 'Kılavuzlar');
  if (!main.length || main.length > 500) throw new Error('Tek seferde 1–500 kılavuz yüklenebilir.');
  const codeColumn = pilot ? 'Bölüm Seçimi' : 'Kılavuz Kodu';
  const valid = new Set<string>();
  for (const row of main) {
    const code = normalizeRoadmap(row[codeColumn]);
    if (!code || valid.has(code)) throw new Error('Ana sayfada boş veya yinelenen bölüm/kılavuz kodu var.');
    valid.add(code);
  }
  const reqs = pilot ? groupRows(rows(workbook, 'Kabul Modelleri', false), 'Bölüm', valid, 'Kabul Modelleri')
    : groupRows(rows(workbook, 'Kabul Şartları'), 'Kılavuz Kodu', valid, 'Kabul Şartları');
  const deadlines = groupRows(rows(workbook, pilot ? 'Takvim' : 'Kritik Tarihler'), pilot ? 'Bölüm' : 'Kılavuz Kodu', valid, 'Takvim');
  const steps = groupRows(rows(workbook, pilot ? 'Başvuru Adımları' : 'İşlem Basamakları'), pilot ? 'Bölüm' : 'Kılavuz Kodu', valid, 'Başvuru Adımları');
  const seenTargets = new Set<string>();
  return main.map(row => {
    const code = row[codeColumn];
    const country = canonical(row['Ülke'], catalog.countries, 'ülke');
    const programType = canonical(row[pilot ? 'Eğitim seviyesi' : 'Program Türü'], programOptions(catalog), 'program türü');
    const department = canonical(row[pilot ? 'Bölüm Seçimi' : 'Bölüm'], catalog.departments, 'bölüm', !pilot);
    if (pilot && normalizeRoadmap(row['Öğretim dili']) !== 'ingilizce') throw new Error(`${department}: İtalya pilotu yalnızca İngilizce programları kapsar.`);
    if (pilot && normalizeRoadmap(country) !== normalizeRoadmap('İtalya')) throw new Error('Pilot çalışma yalnızca İtalya içindir.');
    const target = key(country, programType, department);
    if (seenTargets.has(target)) throw new Error(`${country} / ${programType} / ${department}: aynı hedef birden fazla kez kullanılmış.`);
    seenTargets.add(target);
    const prior = existing.find(item => key(item.country, item.programType, item.department) === target);
    const recordId = pilot ? '' : text(row['Kayıt ID']);
    if (recordId && prior?.id !== recordId) throw new Error(`${code}: Kayıt ID ile ülke, program veya bölüm eşleşmiyor. Yeni kayıt için ID alanını boş bırakın.`);
    const overview = pilot
      ? [text(row['Genel bakış']), text(row['Derece / süre']) && `Derece: ${text(row['Derece / süre'])}`, 'Öğretim dili: İngilizce', text(row['İngilizce program durumu'])].filter(Boolean).join('\n')
      : text(row['Genel Bilgilendirme']);
    if (!text(row[pilot ? 'Genel bakış' : 'Genel Bilgilendirme'])) throw new Error(`${code}: genel bilgilendirme boş.`);
    const status = normalizeRoadmap(row[pilot ? 'İçerik durumu' : 'Durum']);
    if (!pilot && !['aktif', 'pasif'].includes(status)) throw new Error(`${code}: Durum alanı Aktif veya Pasif olmalıdır.`);
    const isActive = pilot ? status === 'onaylandı' : status === 'aktif';
    const requirements = pilot
      ? [...cleanLines(row['Başvuru kriterleri / belgeler']),
          ...(reqs(code).length ? reqs(code).map(item => [text(item['Kabul yolu']), text(item['Nasıl ilerlenir?']), text(item['Modelin sınırı / not'])].filter(Boolean).join(' — ')) : cleanLines(row['Kabul modelleri / sınavlar'])),
          ...[text(row['Hazırlık önerisi']) && `Hazırlık: ${text(row['Hazırlık önerisi'])}`, text(row['Özel kontrol noktası']) && `Kontrol: ${text(row['Özel kontrol noktası'])}`].filter(Boolean)]
      : reqs(code).map(item => text(item['Kabul Şartı'])).filter(Boolean);
    const guide: RoadmapGuide = {
      id: prior?.id ?? createId(), country, programType, department, overview, isActive, requirements,
      tuitionInfo: text(row[pilot ? 'Ücret ve burs' : 'Maliyet Bilgisi']),
      deadlines: deadlines(code).map(item => ({
        label: text(item[pilot ? 'Takvim aşaması' : 'Başlık']),
        date: pilot ? dateText(item['Kesin son tarih (sonradan doldur)'] || item['Önerilen zamanlama (kesin tarih değil)']) : dateText(item['Tarih']),
      })).filter(item => item.label || item.date),
      steps: steps(code).map(item => ({
        title: text(item[pilot ? 'Başvuru adımı' : 'Başlık']),
        description: pilot ? [text(item['Öğrencinin yapacağı']), text(item['Danışman kontrolü']) && `Danışman kontrolü: ${text(item['Danışman kontrolü'])}`].filter(Boolean).join('\n') : text(item['Açıklama']),
      })).filter(item => item.title || item.description),
    };
    if (prior && !prior.updatedAt) throw new Error('Mevcut kayıt sürümü doğrulanamadı. Sayfayı yenileyip tekrar deneyin.');
    return { guide, existing: !!prior, expectedUpdatedAt: prior?.updatedAt ?? null };
  });
}

export function createRoadmapWorkbook(guides: RoadmapGuide[]) {
  const workbook = XLSX.utils.book_new();
  const append = (name: string, headers: string[], body: unknown[][]) => XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers, ...body]), name);
  append('Kılavuzlar', ['Kılavuz Kodu','Kayıt ID','Ülke','Program Türü','Bölüm','Genel Bilgilendirme','Maliyet Bilgisi','Durum'], guides.map(g => [g.id,g.id,g.country,g.programType,g.department,g.overview,g.tuitionInfo,g.isActive?'Aktif':'Pasif']));
  append('Kabul Şartları',['Kılavuz Kodu','Sıra','Kabul Şartı'],guides.flatMap(g => g.requirements.map((v,i) => [g.id,i+1,v])));
  append('Kritik Tarihler',['Kılavuz Kodu','Sıra','Başlık','Tarih'],guides.flatMap(g => g.deadlines.map((v,i) => [g.id,i+1,v.label,v.date])));
  append('İşlem Basamakları',['Kılavuz Kodu','Sıra','Başlık','Açıklama'],guides.flatMap(g => g.steps.map((v,i) => [g.id,i+1,v.title,v.description])));
  append('Açıklama',['Alan','Açıklama'],[
    ['Kılavuz Kodu','Alt sayfalarda aynı benzersiz kodu kullanın.'],
    ['Kayıt ID','Mevcut kayıt için ID ve hedef alanlarını değiştirmeyin. Yeni kayıtta boş bırakın.'],
    ['Durum','Aktif veya Pasif yazın. İtalya pilot dosyasındaki Onaylandı durumu Aktif olarak alınır.'],
    ['Yetki','Excel yükleme yalnızca Admin ve Super Admin tarafından yapılabilir.']]);
  return workbook;
}
