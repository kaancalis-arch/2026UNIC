import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle, ChevronLeft, ChevronRight, Download, Loader2, Mic, MicOff, Play, RotateCcw } from 'lucide-react';
import { AnalysisReport, InterviewAdvice, InterviewNote } from '../types';
import { InterviewValueType, parseInterviewValue } from '../lib/interview';
import { useLocalTurkishTranscription } from '../hooks/useLocalTurkishTranscription';

export type InterviewSection = 'contact' | 'language' | 'academic' | 'citizenship' | 'preferences' | 'languageProgramPreference' | 'highSchoolProgramPreference' | 'social' | 'budget';

interface InterviewQuestion {
  id: string;
  section: InterviewSection;
  label: string;
  target: string;
  type: InterviewValueType;
  options?: string[];
  visible?: boolean;
}

interface InterviewFillProps {
  section: InterviewSection;
  editForm: AnalysisReport;
  contactInfo: Record<string, string>;
  academicInfo: Record<string, string>;
  gpaScale: '100' | '4.0';
  targetDegree?: string;
  countries: string[];
  programs: string[];
  budgetRanges: string[];
  onApply: (target: string, value: string | boolean | string[]) => void;
  onApproveAdvice: (questionId: string, advice?: InterviewAdvice) => void;
  onUpdateNote: (questionId: string, note?: InterviewNote) => void;
  onPendingChange: (pending: boolean) => void;
}

const SECTION_LABELS: Record<InterviewSection, string> = {
  contact: 'İletişim Bilgileri',
  language: 'Dil Yeterliliği',
  academic: 'Akademik Durum',
  citizenship: 'Vatandaşlık',
  preferences: 'Akademik Tercih',
  languageProgramPreference: 'Dil Eğitimi Tercihleri',
  highSchoolProgramPreference: 'Lise Programı Tercihi',
  social: 'Sosyal & Spor',
  budget: 'Eğitim Bütçesi',
};

const PARENT_RELATIONSHIPS = ['Anne', 'Baba', 'Vasi', 'Diğer'];
const valueAsText = (value: unknown) => Array.isArray(value) ? value.join(', ') : typeof value === 'boolean' ? (value ? 'Evet' : 'Hayır') : String(value ?? '');
const readPath = (root: Record<string, any>, path: string) => path.split('.').reduce<any>((value, key) => value?.[key], root);

const InterviewFill: React.FC<InterviewFillProps> = ({
  section, editForm, contactInfo, academicInfo, gpaScale, targetDegree, countries, programs, budgetRanges,
  onApply, onApproveAdvice, onUpdateNote, onPendingChange,
}) => {
  const [started, setStarted] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [consentConfirmed, setConsentConfirmed] = useState(false);

  const questions = useMemo<InterviewQuestion[]>(() => ([
    { id: 'contact-first-name', section: 'contact', label: 'Adın nedir?', target: 'contact.firstName', type: 'text' },
    { id: 'contact-last-name', section: 'contact', label: 'Soyadın nedir?', target: 'contact.lastName', type: 'text' },
    { id: 'contact-phone', section: 'contact', label: 'Telefon numaran nedir?', target: 'contact.phone', type: 'text' },
    { id: 'contact-email', section: 'contact', label: 'E-posta adresin nedir?', target: 'contact.email', type: 'text' },
    { id: 'contact-parent-name', section: 'contact', label: 'Velinin adı ve soyadı nedir?', target: 'contact.parentName', type: 'text' },
    { id: 'contact-parent-relationship', section: 'contact', label: 'Velinin yakınlık derecesi nedir?', target: 'contact.parentRelationship', type: 'single-option', options: PARENT_RELATIONSHIPS },
    { id: 'contact-parent-phone', section: 'contact', label: 'Velinin telefon numarası nedir?', target: 'contact.parentPhone', type: 'text' },
    { id: 'contact-parent-email', section: 'contact', label: 'Velinin e-posta adresi nedir?', target: 'contact.parentEmail', type: 'text' },

    { id: 'language-exam-taken', section: 'language', label: 'Dil seviyeni belirleyen bir sınava girdin mi?', target: 'analysis.language.hasTakenExam', type: 'boolean' },
    { id: 'language-exam-type', section: 'language', label: 'Hangi dil sınavına girdin?', target: 'analysis.language.examType', type: 'single-option', options: ['IELTS', 'IELTS UKVI', 'TOEFL', 'DUOLINGO', 'Diğer'], visible: editForm.language.hasTakenExam === true },
    { id: 'language-exam-score', section: 'language', label: 'Dil sınavı puanın kaç?', target: 'analysis.language.examScore', type: editForm.language.examType?.startsWith('IELTS') ? 'ielts' : 'number', visible: editForm.language.hasTakenExam === true },
    { id: 'language-exam-date', section: 'language', label: 'Dil sınavına hangi tarihte girdin?', target: 'analysis.language.pastExamDate', type: 'date', visible: editForm.language.hasTakenExam === true },
    { id: 'language-level', section: 'language', label: 'Tahmini İngilizce seviyen nedir?', target: 'analysis.language.estimatedLevel', type: 'single-option', options: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Bilinmiyor'], visible: editForm.language.hasTakenExam === false },
    { id: 'language-preparing', section: 'language', label: 'Bir dil sınavına hazırlanıyor musun?', target: 'analysis.language.isPreparingForExam', type: 'boolean' },
    { id: 'language-target-exam', section: 'language', label: 'Hedeflediğin dil sınavı hangisi?', target: 'analysis.language.targetExam', type: 'single-option', options: ['IELTS', 'IELTS UKVI', 'TOEFL', 'Diğer'], visible: editForm.language.isPreparingForExam === true },
    { id: 'language-exam-plan-date', section: 'language', label: 'Sınava ne zaman girmeyi planlıyorsun?', target: 'analysis.language.examDate', type: 'date', visible: editForm.language.isPreparingForExam === true },

    { id: 'school-status', section: 'academic', label: 'Şu anda hangi eğitim düzeyindesin?', target: 'school.educationStatus', type: 'single-option', options: ['Primary', 'High School', 'University', 'Master', 'Graduate'] },
    { id: 'school-grade', section: 'academic', label: 'Kaçıncı sınıftasın?', target: 'school.currentGrade', type: 'text' },
    { id: 'school-name', section: 'academic', label: 'Okulunun adı nedir?', target: 'school.schoolName', type: 'text' },
    { id: 'academic-field', section: 'academic', label: 'Eğitim aldığın alan veya bölüm nedir?', target: 'analysis.academic.educationField', type: 'text' },
    { id: 'academic-gpa', section: 'academic', label: 'Not ortalaman kaç?', target: 'analysis.academic.gpa', type: 'gpa' },

    { id: 'contact-dob', section: 'citizenship', label: 'Doğum tarihin nedir?', target: 'contact.dob', type: 'date' },
    { id: 'citizenship-turkish', section: 'citizenship', label: 'Türkiye Cumhuriyeti vatandaşı mısın?', target: 'analysis.citizenship.isTurkishCitizen', type: 'boolean' },
    { id: 'citizenship-green', section: 'citizenship', label: 'Yeşil pasaportun var mı?', target: 'analysis.citizenship.hasGreenPassport', type: 'boolean', visible: editForm.citizenship?.isTurkishCitizen !== false },
    { id: 'citizenship-foreign', section: 'citizenship', label: 'Başka bir ülke vatandaşlığın var mı?', target: 'analysis.citizenship.hasForeignCitizenship', type: 'boolean' },
    { id: 'citizenship-foreign-note', section: 'citizenship', label: 'Hangi ülkenin vatandaşlığına sahipsin?', target: 'analysis.citizenship.foreignCitizenshipNote', type: 'text', visible: editForm.citizenship?.hasForeignCitizenship === true },

    { id: 'preference-program1', section: 'preferences', label: 'İlk bölüm veya program tercihin nedir?', target: 'analysis.preferences.program1', type: 'single-option', options: programs, visible: targetDegree === 'Undergraduate' || targetDegree === 'Master' },
    { id: 'preference-program2', section: 'preferences', label: 'İkinci bölüm veya program tercihin nedir?', target: 'analysis.preferences.program2', type: 'single-option', options: programs, visible: targetDegree === 'Undergraduate' || targetDegree === 'Master' },
    { id: 'preference-country1', section: 'preferences', label: 'İlk ülke tercihin hangisi?', target: 'analysis.preferences.country1', type: 'single-option', options: countries },
    { id: 'preference-country2', section: 'preferences', label: 'İkinci ülke tercihin hangisi?', target: 'analysis.preferences.country2', type: 'single-option', options: countries },

    { id: 'language-program-type', section: 'languageProgramPreference', label: 'Nasıl bir dil eğitimi programı istiyorsun?', target: 'analysis.languageProgramPreference.preferredProgramType', type: 'single-option', options: ['Genel Dil Eğitimi', 'Sınav Hazırlık', 'Genel Yaz Okulu', 'Akademik Yaz Okulu'] },
    { id: 'language-program-country', section: 'languageProgramPreference', label: 'Dil eğitimi için hangi ülkeyi tercih ediyorsun?', target: 'analysis.languageProgramPreference.preferredCountry', type: 'single-option', options: countries },
    { id: 'language-program-duration', section: 'languageProgramPreference', label: 'Programın ne kadar sürmesini istiyorsun?', target: 'analysis.languageProgramPreference.duration', type: 'single-option', options: ['2-4 Hafta', '1-3 Ay', '3-6 Ay', '6+ Ay'] },
    { id: 'language-program-start', section: 'languageProgramPreference', label: 'Dil programına hangi tarihte başlamak istiyorsun?', target: 'analysis.languageProgramPreference.startDate', type: 'date' },

    { id: 'high-school-program', section: 'highSchoolProgramPreference', label: 'Hangi lise programını tercih ediyorsun?', target: 'analysis.highSchoolProgramPreference.preferredProgramType', type: 'single-option', options: ['Lise Değişimi'] },
    { id: 'high-school-country', section: 'highSchoolProgramPreference', label: 'Lise eğitimi için hangi ülkeyi tercih ediyorsun?', target: 'analysis.highSchoolProgramPreference.preferredCountry', type: 'single-option', options: countries },
    { id: 'high-school-type', section: 'highSchoolProgramPreference', label: 'Hangi okul türünü tercih ediyorsun?', target: 'analysis.highSchoolProgramPreference.schoolType', type: 'single-option', options: ['Devlet Lisesi', 'Özel Lise', 'Yatılı Lise'] },
    { id: 'high-school-duration', section: 'highSchoolProgramPreference', label: 'Program süresi ne kadar olsun?', target: 'analysis.highSchoolProgramPreference.duration', type: 'single-option', options: ['1 Dönem', '1 Yıl', '2+ Yıl'] },

    { id: 'social-sports', section: 'social', label: 'Yaptığın sporlar nelerdir?', target: 'analysis.social.sports', type: 'text' },
    { id: 'social-arts', section: 'social', label: 'Sanatsal faaliyetlerin nelerdir?', target: 'analysis.social.arts', type: 'text' },
    { id: 'social-work', section: 'social', label: 'Sosyal çalışmaların nelerdir?', target: 'analysis.social.socialWork', type: 'text' },
    { id: 'social-projects', section: 'social', label: 'Katıldığın projeler ve aldığın sertifikalar nelerdir?', target: 'analysis.social.projects', type: 'text' },
    { id: 'budget-ranges', section: 'budget', label: 'Yıllık eğitim bütçen hangi aralıkta?', target: 'analysis.budget.ranges', type: 'multi-option', options: budgetRanges },
  ] as InterviewQuestion[]).filter(question => question.section === section && question.visible !== false), [budgetRanges, countries, editForm.citizenship, editForm.language, programs, section, targetDegree]);

  useEffect(() => {
    setQuestionIndex(0);
    setStarted(false);
  }, [section]);
  useEffect(() => setQuestionIndex(index => Math.min(index, Math.max(questions.length - 1, 0))), [questions.length]);

  const question = questions[questionIndex];
  const root = { contact: contactInfo, school: academicInfo, analysis: editForm };
  const currentValue = question ? valueAsText(readPath(root, question.target)) : '';
  const answer = question ? (answers[question.id] ?? editForm.interviewNotes?.[question.id]?.answer ?? currentValue) : '';

  const saveTranscript = useCallback((item: InterviewQuestion, transcript: string, applyAutomatically: boolean) => {
    const parsed = parseInterviewValue(transcript, item.type, item.options, gpaScale);
    setAnswers(previous => ({ ...previous, [item.id]: transcript }));
    setErrors(previous => ({ ...previous, [item.id]: parsed.ok ? '' : (parsed.error || 'Yanıt forma aktarılamadı.') }));
    if (parsed.ok && parsed.value !== undefined && applyAutomatically) {
      onApply(item.target, parsed.value);
      onApproveAdvice(item.id, undefined);
    }
    onUpdateNote(item.id, {
      questionId: item.id,
      answer: transcript,
      rawNote: '',
      adviceDraft: '',
      isPrivate: false,
      transferred: Boolean(parsed.ok && applyAutomatically),
      reliable: Boolean(parsed.ok),
      updatedAt: new Date().toISOString(),
    });
    return parsed.ok;
  }, [gpaScale, onApply, onApproveAdvice, onUpdateNote]);

  const handleTranscription = useCallback((target: string, text: string) => {
    const item = questions.find(candidate => candidate.id === target);
    if (!item || !text.trim()) return;
    const previous = answers[item.id] ?? editForm.interviewNotes?.[item.id]?.answer ?? '';
    const transcript = [previous, text.trim()].filter(Boolean).join(' ').trim();
    const applied = saveTranscript(item, transcript, true);
    if (applied) setTimeout(() => setQuestionIndex(index => Math.min(index + 1, questions.length - 1)), 500);
  }, [answers, editForm.interviewNotes, questions, saveTranscript]);

  const voice = useLocalTurkishTranscription(handleTranscription);
  const hasPending = useMemo(() => Object.values(editForm.interviewNotes || {}).some(note => questions.some(item => item.id === note.questionId) && !note.transferred && !!note.answer.trim()) || voice.status === 'requesting' || voice.status === 'recording' || voice.status === 'transcribing', [editForm.interviewNotes, questions, voice.status]);
  useEffect(() => onPendingChange(hasPending), [hasPending, onPendingChange]);

  if (!question) return null;

  const beginInterview = () => {
    setStarted(true);
    if (voice.status === 'idle' || voice.status === 'error') voice.loadModel();
  };
  const applyEditedTranscript = () => saveTranscript(question, answer, true);
  const clearCurrent = () => {
    setAnswers(previous => ({ ...previous, [question.id]: '' }));
    setErrors(previous => ({ ...previous, [question.id]: '' }));
    onUpdateNote(question.id, undefined);
    onApproveAdvice(question.id, undefined);
  };
  const recordingThis = voice.status === 'recording' && voice.activeTarget === question.id;
  const answeredCount = questions.filter(item => Boolean((answers[item.id] ?? editForm.interviewNotes?.[item.id]?.answer ?? '').trim())).length;

  if (!started) {
    return (
      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-black text-indigo-950">{SECTION_LABELS[section]} görüşmesi</p>
          <p className="mt-1 text-xs text-indigo-700">Soruları sırayla sorun; kayıt yazıya çevrilip ilgili alanlara otomatik işlenir.</p>
        </div>
        <button type="button" onClick={beginInterview} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
          <Play className="h-4 w-4" /> Görüşmeyi başlat
        </button>
      </div>
    );
  }

  return (
    <div className="mb-6 space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-indigo-500">{SECTION_LABELS[section]} görüşmesi</p>
          <p className="mt-1 text-sm font-bold text-slate-800">{answeredCount} / {questions.length} yanıt kaydedildi</p>
        </div>
        {voice.status === 'loading' ? (
          <span className="inline-flex items-center gap-2 text-xs font-bold text-indigo-700"><Loader2 className="h-4 w-4 animate-spin" /> Ses modeli hazırlanıyor · %{Math.round(voice.progress)}</span>
        ) : voice.status === 'ready' || voice.status === 'requesting' || voice.status === 'recording' || voice.status === 'transcribing' ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700"><CheckCircle className="h-4 w-4" /> Ses modeli hazır</span>
        ) : (
          <button type="button" onClick={voice.loadModel} className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-700"><Download className="h-4 w-4" /> Ses modelini hazırla</button>
        )}
      </div>

      <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-600">
        <input type="checkbox" checked={consentConfirmed} onChange={event => setConsentConfirmed(event.target.checked)} className="mt-0.5" />
        Katılımcıları sesin yalnızca bu cihazda yazıya çevrileceği ve ham kaydın saklanmayacağı konusunda bilgilendirdim.
      </label>

      <div className="rounded-xl border border-white bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-indigo-500">Soru {questionIndex + 1} / {questions.length}</p>
            <h4 className="mt-1 text-base font-bold text-slate-900">{question.label}</h4>
          </div>
          {recordingThis ? (
            <button type="button" onClick={voice.stopRecording} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white"><MicOff className="h-4 w-4" /> Kaydı bitir · {voice.remaining} sn</button>
          ) : (
            <button type="button" disabled={!consentConfirmed || voice.status !== 'ready'} onClick={() => voice.startRecording(question.id)} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"><Mic className="h-4 w-4" /> Yanıtı kaydet</button>
          )}
        </div>

        {voice.status === 'transcribing' && <p className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-indigo-600"><Loader2 className="h-4 w-4 animate-spin" /> Kayıt yazıya çevriliyor ve cevap işleniyor...</p>}
        <label className="mt-4 block text-xs font-bold text-slate-600">Yanıt transkripti</label>
        <textarea value={answer} onChange={event => { setAnswers(previous => ({ ...previous, [question.id]: event.target.value })); setErrors(previous => ({ ...previous, [question.id]: '' })); onUpdateNote(question.id, { questionId: question.id, answer: event.target.value, rawNote: '', adviceDraft: '', isPrivate: false, transferred: false, reliable: false, updatedAt: new Date().toISOString() }); }} rows={3} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" placeholder="Kayıt tamamlandığında transkript burada görünür. Gerekirse elle düzeltebilirsiniz." />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={applyEditedTranscript} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"><CheckCircle className="h-4 w-4" /> Cevabı alana işle</button>
          <button type="button" onClick={clearCurrent} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600"><RotateCcw className="h-4 w-4" /> Temizle</button>
          {editForm.interviewNotes?.[question.id]?.transferred && <span className="text-xs font-bold text-emerald-700">Forma işlendi</span>}
        </div>
        {currentValue && <p className="mt-3 text-xs text-slate-500">Formdaki değer: <strong>{currentValue}</strong></p>}
        {(errors[question.id] || voice.error) && <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" /> {errors[question.id] || voice.error}</p>}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button type="button" disabled={questionIndex === 0} onClick={() => setQuestionIndex(index => index - 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Önceki</button>
        <select value={question.id} onChange={event => setQuestionIndex(questions.findIndex(item => item.id === event.target.value))} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
          {questions.map((item, index) => <option key={item.id} value={item.id}>{index + 1}. {item.label}</option>)}
        </select>
        <button type="button" disabled={questionIndex === questions.length - 1} onClick={() => setQuestionIndex(index => index + 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40">Sonraki <ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
};

export default InterviewFill;
