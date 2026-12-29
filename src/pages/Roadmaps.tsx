import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  Loader2,
  Map,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useAuth } from '../auth/AuthContext';
import { countryService } from '../services/countryService';
import { interestedProgramService } from '../services/interestedProgramService';
import { mainDegreeService } from '../services/mainDegreeService';
import { roadmapGuideService } from '../services/roadmapGuideService';
import type { RoadmapGuide, Student } from '../types';
import { UserRole } from '../types';
import { getCountryCode, getFlagEmoji } from '../utils/countryUtils';

type GuideForm = {
  id: string;
  country: string;
  programType: string;
  department: string;
  overview: string;
  requirements: string;
  deadlines: string;
  steps: string;
  tuitionInfo: string;
  isActive: boolean;
};

const EMPTY_FORM: GuideForm = {
  id: '',
  country: '',
  programType: '',
  department: '',
  overview: '',
  requirements: '',
  deadlines: '',
  steps: '',
  tuitionInfo: '',
  isActive: true,
};

const degreeLabels: Record<string, string> = {
  Undergraduate: 'Lisans',
  Master: 'Yüksek Lisans',
  'Summer Course': 'Yaz Okulu',
  'Language Course': 'Dil Okulu',
};

const MANAGER_ROLES = new Set<UserRole>([UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER]);
const normalize = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase('tr-TR');
const uniqueSorted = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'tr'));
const splitLines = (value: string) => value.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
const splitPair = (value: string) => {
  const separatorIndex = value.indexOf('|');
  return separatorIndex < 0
    ? [value.trim(), ''] as const
    : [value.slice(0, separatorIndex).trim(), value.slice(separatorIndex + 1).trim()] as const;
};
const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const guideToForm = (guide: RoadmapGuide): GuideForm => ({
  id: guide.id,
  country: guide.country,
  programType: guide.programType,
  department: guide.department,
  overview: guide.overview,
  requirements: guide.requirements.join('\n'),
  deadlines: guide.deadlines.map(item => `${item.label} | ${item.date}`).join('\n'),
  steps: guide.steps.map(item => `${item.title} | ${item.description}`).join('\n'),
  tuitionInfo: guide.tuitionInfo,
  isActive: guide.isActive,
});

const formToGuide = (form: GuideForm): RoadmapGuide => ({
  id: form.id || crypto.randomUUID(),
  country: form.country.trim(),
  programType: form.programType.trim(),
  department: form.department.trim(),
  overview: form.overview.trim(),
  requirements: splitLines(form.requirements),
  deadlines: splitLines(form.deadlines).map(line => {
    const [label, date] = splitPair(line);
    return { label, date };
  }),
  steps: splitLines(form.steps).map(line => {
    const [title, description] = splitPair(line);
    return { title, description };
  }),
  tuitionInfo: form.tuitionInfo.trim(),
  isActive: form.isActive,
});

const readSheet = (workbook: XLSX.WorkBook, name: string) => {
  const sheet = workbook.Sheets[name];
  return sheet ? XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' }) : [];
};

const Roadmaps: React.FC<{ student?: Student }> = ({ student }) => {
  const { currentUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [guides, setGuides] = useState<RoadmapGuide[]>([]);
  const [systemCountries, setSystemCountries] = useState<string[]>([]);
  const [systemProgramTypes, setSystemProgramTypes] = useState<string[]>([]);
  const [systemDepartments, setSystemDepartments] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showManagement, setShowManagement] = useState(false);
  const [form, setForm] = useState<GuideForm | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedCountry, setSelectedCountry] = useState(() => student?.targetCountries?.[0] || student?.analysis?.preferences?.country1 || '');
  const [selectedProgram, setSelectedProgram] = useState(() => degreeLabels[student?.targetDegree || ''] || '');
  const [selectedDept, setSelectedDept] = useState(() => student?.analysis?.preferences?.program1 || '');

  const canManage = !!currentUser && MANAGER_ROLES.has(currentUser.role);

  const loadGuides = async () => {
    setIsLoading(true);
    try {
      setGuides(await roadmapGuideService.getAll());
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadGuides();
    void Promise.all([
      countryService.getAll(),
      interestedProgramService.getAll(),
      mainDegreeService.getAll(),
    ]).then(([countryRecords, programRecords, departmentRecords]) => {
      setSystemCountries(uniqueSorted(countryRecords.map(item => item.name)));
      setSystemProgramTypes(uniqueSorted(programRecords.map(item => item.name)));
      setSystemDepartments(uniqueSorted(departmentRecords.map(item => item.name)));
    }).catch(error => {
      console.error('Kılavuz seçim tanımları yüklenemedi.', error);
    });
  }, []);

  const activeGuides = useMemo(() => guides.filter(guide => guide.isActive), [guides]);
  const countries = useMemo(() => uniqueSorted(activeGuides.map(guide => guide.country)), [activeGuides]);
  const programTypes = useMemo(() => uniqueSorted(activeGuides
    .filter(guide => !selectedCountry || guide.country === selectedCountry)
    .map(guide => guide.programType)), [activeGuides, selectedCountry]);
  const departments = useMemo(() => uniqueSorted(activeGuides
    .filter(guide => (!selectedCountry || guide.country === selectedCountry) && (!selectedProgram || guide.programType === selectedProgram))
    .map(guide => guide.department)), [activeGuides, selectedCountry, selectedProgram]);
  const hasGeneralGuide = useMemo(() => activeGuides.some(guide =>
    guide.country === selectedCountry && guide.programType === selectedProgram && !guide.department
  ), [activeGuides, selectedCountry, selectedProgram]);
  const formCountryOptions = useMemo(() => uniqueSorted([...systemCountries, ...guides.map(guide => guide.country)]), [guides, systemCountries]);
  const formProgramTypeOptions = useMemo(() => uniqueSorted([...systemProgramTypes, ...guides.map(guide => guide.programType)]), [guides, systemProgramTypes]);
  const formDepartmentOptions = useMemo(() => uniqueSorted([...systemDepartments, ...guides.map(guide => guide.department)]), [guides, systemDepartments]);

  const activeGuide = useMemo(() => activeGuides.find(guide =>
    guide.country === selectedCountry && guide.programType === selectedProgram && guide.department === selectedDept
  ), [activeGuides, selectedCountry, selectedProgram, selectedDept]);

  const saveGuide = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    const guide = formToGuide(form);
    if (!guide.country || !guide.programType || !guide.overview) {
      setFeedback({ type: 'error', text: 'Ülke, program türü ve genel bilgilendirme alanları zorunludur.' });
      return;
    }

    const duplicate = guides.find(item => item.id !== guide.id
      && normalize(item.country) === normalize(guide.country)
      && normalize(item.programType) === normalize(guide.programType)
      && normalize(item.department) === normalize(guide.department));
    if (duplicate) {
      setFeedback({ type: 'error', text: 'Bu ülke, program türü ve bölüm için zaten bir kılavuz bulunuyor.' });
      return;
    }

    setIsSaving(true);
    try {
      await roadmapGuideService.upsert(guide);
      await loadGuides();
      setForm(null);
      setFeedback({ type: 'success', text: 'Kılavuz başarıyla kaydedildi.' });
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Kılavuz kaydedilemedi.' });
    } finally {
      setIsSaving(false);
    }
  };

  const deleteGuide = async (guide: RoadmapGuide) => {
    if (!window.confirm(`${guide.country} - ${guide.department} kılavuzu silinecek. Devam edilsin mi?`)) return;
    try {
      await roadmapGuideService.delete(guide.id);
      await loadGuides();
      setFeedback({ type: 'success', text: 'Kılavuz silindi.' });
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Kılavuz silinemedi.' });
    }
  };

  const exportExcel = () => {
    const workbook = XLSX.utils.book_new();
    const mainRows = guides.map(guide => ({
      'Kılavuz Kodu': guide.id,
      'Kayıt ID': guide.id,
      'Ülke': guide.country,
      'Program Türü': guide.programType,
      'Bölüm': guide.department,
      'Genel Bilgilendirme': guide.overview,
      'Maliyet Bilgisi': guide.tuitionInfo,
      'Durum': guide.isActive ? 'Aktif' : 'Pasif',
    }));
    const requirementRows = guides.flatMap(guide => guide.requirements.map((requirement, index) => ({
      'Kılavuz Kodu': guide.id, 'Sıra': index + 1, 'Kabul Şartı': requirement,
    })));
    const deadlineRows = guides.flatMap(guide => guide.deadlines.map((deadline, index) => ({
      'Kılavuz Kodu': guide.id, 'Sıra': index + 1, 'Başlık': deadline.label, 'Tarih': deadline.date,
    })));
    const stepRows = guides.flatMap(guide => guide.steps.map((step, index) => ({
      'Kılavuz Kodu': guide.id, 'Sıra': index + 1, 'Başlık': step.title, 'Açıklama': step.description,
    })));
    const instructions = [
      { 'Alan': 'Kılavuz Kodu', 'Açıklama': 'Dosya içindeki sayfaları birbirine bağlayan benzersiz kod. Yeni kayıtta örneğin ITALYA-TIP-01 yazabilirsiniz.' },
      { 'Alan': 'Kayıt ID', 'Açıklama': 'Mevcut kaydı güncellemek için kullanılır. Yeni kayıtta boş bırakılabilir.' },
      { 'Alan': 'Alt sayfalar', 'Açıklama': 'Kabul Şartları, Kritik Tarihler ve İşlem Basamakları sayfalarında aynı Kılavuz Kodu kullanılmalıdır.' },
      { 'Alan': 'Durum', 'Açıklama': 'Aktif veya Pasif yazın.' },
    ];

    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(mainRows), 'Kılavuzlar');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(requirementRows), 'Kabul Şartları');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(deadlineRows), 'Kritik Tarihler');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(stepRows), 'İşlem Basamakları');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(instructions), 'Açıklama');
    XLSX.writeFile(workbook, `Kilavuzlar_Yol_Haritalari_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const importExcel = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setIsImporting(true);
    setFeedback(null);

    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const mainRows = readSheet(workbook, 'Kılavuzlar');
      if (mainRows.length === 0) throw new Error('Excel dosyasında “Kılavuzlar” sayfası veya kayıt bulunamadı. Önce Excel İndir ile şablonu alabilirsiniz.');
      if (mainRows.length > 500) throw new Error('Tek seferde en fazla 500 kılavuz yüklenebilir.');

      const requirementRows = readSheet(workbook, 'Kabul Şartları');
      const deadlineRows = readSheet(workbook, 'Kritik Tarihler');
      const stepRows = readSheet(workbook, 'İşlem Basamakları');
      const seenCodes = new Set<string>();

      const importedGuides = mainRows.map((row, index): RoadmapGuide => {
        const code = String(row['Kılavuz Kodu'] || '').trim();
        if (!code) throw new Error(`Kılavuzlar sayfasında ${index + 2}. satırın Kılavuz Kodu boş.`);
        if (seenCodes.has(normalize(code))) throw new Error(`“${code}” Kılavuz Kodu birden fazla kullanılmış.`);
        seenCodes.add(normalize(code));

        const country = String(row['Ülke'] || '').trim();
        const programType = String(row['Program Türü'] || '').trim();
        const department = String(row['Bölüm'] || '').trim();
        const overview = String(row['Genel Bilgilendirme'] || '').trim();
        if (!country || !programType || !overview) {
          throw new Error(`${code} kaydında Ülke, Program Türü veya Genel Bilgilendirme eksik.`);
        }

        const recordId = String(row['Kayıt ID'] || '').trim();
        const existing = guides.find(guide => guide.id === recordId) || guides.find(guide =>
          normalize(guide.country) === normalize(country)
          && normalize(guide.programType) === normalize(programType)
          && normalize(guide.department) === normalize(department));
        const rowsForCode = (rows: Record<string, unknown>[]) => rows
          .filter(item => normalize(item['Kılavuz Kodu']) === normalize(code))
          .sort((a, b) => Number(a['Sıra'] || 0) - Number(b['Sıra'] || 0));

        return {
          id: existing?.id || (isUuid(recordId) ? recordId : crypto.randomUUID()),
          country,
          programType,
          department,
          overview,
          tuitionInfo: String(row['Maliyet Bilgisi'] || '').trim(),
          isActive: !['pasif', 'hayır', 'hayir', 'false', '0'].includes(normalize(row['Durum'])),
          requirements: rowsForCode(requirementRows).map(item => String(item['Kabul Şartı'] || '').trim()).filter(Boolean),
          deadlines: rowsForCode(deadlineRows).map(item => ({
            label: String(item['Başlık'] || '').trim(),
            date: String(item['Tarih'] || '').trim(),
          })).filter(item => item.label || item.date),
          steps: rowsForCode(stepRows).map(item => ({
            title: String(item['Başlık'] || '').trim(),
            description: String(item['Açıklama'] || '').trim(),
          })).filter(item => item.title || item.description),
        };
      });

      if (!window.confirm(`${importedGuides.length} kılavuz Excel dosyasından kaydedilecek. Devam edilsin mi?`)) return;
      await roadmapGuideService.upsertMany(importedGuides);
      await loadGuides();
      setFeedback({ type: 'success', text: `${importedGuides.length} kılavuz başarıyla içe aktarıldı.` });
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Excel dosyası içe aktarılamadı.' });
    } finally {
      setIsImporting(false);
    }
  };

  const isSelectionComplete = selectedCountry && selectedProgram && (selectedDept || hasGeneralGuide);

  if (isLoading && guides.length === 0) {
    return <div className="flex h-80 items-center justify-center gap-3 text-slate-500"><Loader2 className="h-6 w-6 animate-spin text-indigo-600" /> Kılavuzlar yükleniyor...</div>;
  }

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold uppercase tracking-tight text-slate-800">{student ? 'Yol Haritam' : 'Kılavuzlar & Yol Haritaları'}</h2>
          <p className="font-medium text-slate-500">{student ? 'Profilinizdeki tercihlerle başlayan kişisel eğitim rehberiniz.' : 'Hedef ülkeye ve bölüme göre süreci planlayın.'}</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-2 text-sm font-bold text-indigo-700">
          <Map className="h-4 w-4" /> Global Roadmap Module
        </div>
      </div>

      {canManage && !student && (
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <button
            type="button"
            onClick={() => setShowManagement(previous => !previous)}
            className="flex w-full items-center justify-between gap-4 bg-slate-950 px-6 py-5 text-left text-white"
          >
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-indigo-500/20 p-2.5 text-indigo-300"><FileSpreadsheet className="h-5 w-5" /></span>
              <div><h3 className="font-black">Kılavuz Giriş ve Excel Yükleme Modülü</h3><p className="mt-0.5 text-xs text-slate-400">Genel bilgilendirme kayıtlarını tek tek veya toplu yönetin.</p></div>
            </div>
            <ChevronDown className={`h-5 w-5 transition ${showManagement ? 'rotate-180' : ''}`} />
          </button>

          {showManagement && (
            <div className="space-y-6 p-5 sm:p-6">
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => setForm({ ...EMPTY_FORM })} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"><Plus className="h-4 w-4" /> Yeni Kılavuz</button>
                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isImporting} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{isImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4 text-indigo-600" />} Excel Yükle</button>
                <button type="button" onClick={exportExcel} className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-700 hover:bg-emerald-100"><Download className="h-4 w-4" /> Excel İndir</button>
                <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={importExcel} className="hidden" />
              </div>

              {feedback && <div className={`rounded-xl border px-4 py-3 text-sm font-semibold ${feedback.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{feedback.text}</div>}

              {form && (
                <form onSubmit={saveGuide} className="space-y-5 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5">
                  <div className="flex items-center justify-between"><h4 className="font-black text-slate-800">{form.id ? 'Kılavuzu Düzenle' : 'Yeni Kılavuz Girişi'}</h4><button type="button" onClick={() => setForm(null)} className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-slate-700"><X className="h-4 w-4" /></button></div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <label className="space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Ülke</span><select required value={form.country} onChange={event => setForm({ ...form, country: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"><option value="">Ülke seçin...</option>{formCountryOptions.map(country => <option key={country} value={country}>{getFlagEmoji(country)} {country}</option>)}</select></label>
                    <label className="space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Program Türü</span><select required value={form.programType} onChange={event => setForm({ ...form, programType: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"><option value="">Program türü seçin...</option>{formProgramTypeOptions.map(programType => <option key={programType} value={programType}>{programType}</option>)}</select></label>
                    <label className="space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Bölüm <span className="normal-case tracking-normal text-slate-400">(isteğe bağlı)</span></span><select value={form.department} onChange={event => setForm({ ...form, department: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"><option value="">Genel / Bölüm seçilmedi</option>{formDepartmentOptions.map(department => <option key={department} value={department}>{department}</option>)}</select></label>
                  </div>
                  <label className="block space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Genel Bilgilendirme</span><textarea required rows={4} value={form.overview} onChange={event => setForm({ ...form, overview: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" /></label>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <label className="block space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Kabul Şartları</span><textarea rows={7} value={form.requirements} onChange={event => setForm({ ...form, requirements: event.target.value })} placeholder="Her satıra bir şart" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6 outline-none focus:border-indigo-400" /></label>
                    <label className="block space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Kritik Tarihler</span><textarea rows={7} value={form.deadlines} onChange={event => setForm({ ...form, deadlines: event.target.value })} placeholder={'Başlık | Tarih\nIMAT Kaydı | Temmuz'} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6 outline-none focus:border-indigo-400" /></label>
                    <label className="block space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">İşlem Basamakları</span><textarea rows={7} value={form.steps} onChange={event => setForm({ ...form, steps: event.target.value })} placeholder={'Başlık | Açıklama\nHazırlık | Sınava hazırlanılır.'} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6 outline-none focus:border-indigo-400" /></label>
                  </div>
                  <label className="block space-y-1.5"><span className="text-xs font-black uppercase tracking-wider text-slate-500">Maliyet Bilgisi</span><textarea rows={2} value={form.tuitionInfo} onChange={event => setForm({ ...form, tuitionInfo: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400" /></label>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-700"><input type="checkbox" checked={form.isActive} onChange={event => setForm({ ...form, isActive: event.target.checked })} className="h-4 w-4 rounded border-slate-300 text-indigo-600" /> Aktif olarak yayınla</label>
                    <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">{isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Kaydet</button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Ülke</th><th className="px-4 py-3">Program</th><th className="px-4 py-3">Bölüm</th><th className="px-4 py-3">Durum</th><th className="px-4 py-3 text-right">İşlemler</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {guides.map(guide => <tr key={guide.id} className="hover:bg-slate-50"><td className="px-4 py-3 font-bold text-slate-800">{getFlagEmoji(guide.country)} {guide.country}</td><td className="px-4 py-3 text-slate-600">{guide.programType}</td><td className="px-4 py-3 text-slate-600">{guide.department || 'Genel'}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase ${guide.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{guide.isActive ? 'Aktif' : 'Pasif'}</span></td><td className="px-4 py-3"><div className="flex justify-end gap-2"><button type="button" onClick={() => setForm(guideToForm(guide))} className="rounded-lg border border-slate-200 p-2 text-indigo-600 hover:bg-indigo-50" title="Düzenle"><Pencil className="h-4 w-4" /></button><button type="button" onClick={() => void deleteGuide(guide)} className="rounded-lg border border-slate-200 p-2 text-rose-500 hover:bg-rose-50" title="Sil"><Trash2 className="h-4 w-4" /></button></div></td></tr>)}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/50">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <label className="space-y-2"><span className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400"><Globe className="h-3.5 w-3.5" /> Ülke Seçimi</span><select value={selectedCountry} onChange={event => { setSelectedCountry(event.target.value); setSelectedProgram(''); setSelectedDept(''); }} className="w-full cursor-pointer appearance-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-medium text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"><option value="">Seçiniz...</option>{countries.map(country => <option key={country} value={country}>{getFlagEmoji(country)} {country}</option>)}</select></label>
          <label className="space-y-2"><span className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400"><GraduationCap className="h-3.5 w-3.5" /> Program Türü</span><select value={selectedProgram} onChange={event => { setSelectedProgram(event.target.value); setSelectedDept(''); }} className="w-full cursor-pointer appearance-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-medium text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"><option value="">Seçiniz...</option>{programTypes.map(program => <option key={program} value={program}>{program}</option>)}</select></label>
          <label className="space-y-2"><span className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400"><BookOpen className="h-3.5 w-3.5" /> Bölüm Seçimi</span><select value={selectedDept} onChange={event => setSelectedDept(event.target.value)} className="w-full cursor-pointer appearance-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-medium text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"><option value="">{hasGeneralGuide ? 'Genel Bilgilendirme' : 'Seçiniz...'}</option>{departments.map(department => <option key={department} value={department}>{department}</option>)}</select></label>
        </div>
      </div>

      {!isSelectionComplete ? (
        <div className="space-y-4 rounded-3xl border-2 border-dashed border-slate-200 bg-slate-100/50 p-16 text-center"><div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-sm"><Search className="h-8 w-8 text-slate-300" /></div><div><h3 className="text-lg font-bold uppercase text-slate-700">Yol Haritası Gösterilmeye Hazır</h3><p className="mx-auto max-w-sm text-slate-500">Süreci görüntülemek için yukarıdaki seçimleri tamamlayın.</p></div></div>
      ) : activeGuide ? (
        <div className="grid grid-cols-1 gap-8 animate-slide-up lg:grid-cols-3">
          <div className="space-y-8 lg:col-span-2">
            <div className="rounded-3xl border border-l-8 border-slate-200 border-l-indigo-600 bg-white p-8 shadow-sm"><div className="flex items-center gap-3">{getCountryCode(activeGuide.country) ? <img src={`https://flagcdn.com/w40/${getCountryCode(activeGuide.country).toLowerCase()}.png`} alt={activeGuide.country} className="h-10 w-10 rounded-full border-2 border-white object-cover shadow-xl ring-2 ring-indigo-100" /> : <span className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-100 bg-white text-xl shadow-sm">{getFlagEmoji(activeGuide.country)}</span>}<h3 className="text-xl font-bold uppercase tracking-wider text-slate-800">{activeGuide.country} {activeGuide.department || activeGuide.programType} Rehberi</h3></div><p className="mt-5 text-lg italic leading-relaxed text-slate-600">“{activeGuide.overview}”</p></div>
            <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm"><div className="mb-8 flex items-center gap-3"><div className="rounded-xl bg-amber-50 p-2.5"><Clock className="h-6 w-6 text-amber-600" /></div><h3 className="text-xl font-bold uppercase tracking-wider text-slate-800">İşlem Basamakları</h3></div><div className="relative space-y-6"><div className="absolute bottom-4 left-[23px] top-4 hidden w-0.5 bg-slate-100 md:block" />{activeGuide.steps.map((step, index) => <div key={`${step.title}-${index}`} className="group relative flex gap-6"><div className="z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-slate-100 bg-white font-bold text-slate-400 shadow-sm transition-all group-hover:border-indigo-600 group-hover:text-indigo-600">{index + 1}</div><div className="flex-1 border-b border-slate-50 pb-6 group-last:border-none"><h4 className="mb-2 text-lg font-bold text-slate-800">{step.title}</h4><p className="leading-relaxed text-slate-500">{step.description}</p></div></div>)}{activeGuide.steps.length === 0 && <p className="text-sm italic text-slate-400">İşlem basamağı girilmemiş.</p>}</div></div>
          </div>
          <div className="space-y-6">
            <div className="rounded-3xl bg-indigo-900 p-8 text-white shadow-xl shadow-indigo-200"><h3 className="mb-6 flex items-center gap-2 text-lg font-bold uppercase tracking-wider"><ClipboardList className="h-5 w-5 text-indigo-300" /> Kabul Şartları</h3><ul className="space-y-4">{activeGuide.requirements.map((requirement, index) => <li key={`${requirement}-${index}`} className="flex items-start gap-3 text-sm font-medium text-indigo-100"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />{requirement}</li>)}{activeGuide.requirements.length === 0 && <li className="text-sm text-indigo-200">Kabul şartı girilmemiş.</li>}</ul></div>
            <div className="rounded-3xl border border-t-8 border-slate-200 border-t-rose-500 bg-white p-8 shadow-sm"><h3 className="mb-6 flex items-center gap-2 font-bold uppercase tracking-wider text-slate-800"><AlertCircle className="h-5 w-5 text-rose-500" /> Kritik Tarihler</h3><div className="space-y-4">{activeGuide.deadlines.map((deadline, index) => <div key={`${deadline.label}-${index}`} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-3"><span className="text-xs font-bold text-slate-500">{deadline.label}</span><span className="rounded-lg bg-rose-50 px-2 py-1 text-sm font-bold text-rose-600">{deadline.date}</span></div>)}{activeGuide.deadlines.length === 0 && <p className="text-sm italic text-slate-400">Kritik tarih girilmemiş.</p>}</div></div>
            <div className="rounded-3xl bg-emerald-600 p-8 text-white shadow-lg"><div className="mb-4 flex items-center gap-3"><FileText className="h-6 w-6 text-emerald-200" /><h3 className="font-bold uppercase tracking-wider">Maliyet Bilgisi</h3></div><p className="font-medium text-emerald-50">{activeGuide.tuitionInfo || 'Maliyet bilgisi girilmemiş.'}</p></div>
          </div>
        </div>
      ) : (
        <div className="space-y-4 rounded-3xl border border-amber-100 bg-amber-50 p-16 text-center"><AlertCircle className="mx-auto h-12 w-12 text-amber-500" /><div className="mx-auto max-w-md"><h3 className="text-lg font-bold uppercase text-amber-900">Kılavuz Bulunamadı</h3><p className="mt-2 text-amber-700">Seçtiğiniz kriterler için aktif bir yol haritası bulunmuyor.</p></div></div>
      )}
    </div>
  );
};

export default Roadmaps;
