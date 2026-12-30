import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Loader2 } from 'lucide-react';
import type { StudentProfileNote } from '../types';
import type { AIAdvisorReport } from '../services/aiAdvisorService';
import { studentProfileNoteService } from '../services/studentProfileNoteService';
import { findFollowUp, followUpChoices, followUpText, FOLLOW_UP_LIMIT, saveFollowUp } from '../lib/aiAdvisorFollowUp';

export default function AIAdvisorFollowUp({ report, studentId, notes, loading, disabled, onNoteSaved }: {
  report: AIAdvisorReport; studentId: string; notes: StudentProfileNote[]; loading: boolean;
  disabled: boolean; onNoteSaved: (note: StudentProfileNote) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const active = useRef(true);
  const saving = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const choices = followUpChoices(report, studentId);
  const choice = choices.find(item => item.index === selected);
  const alreadySaved = choice && findFollowUp(notes, studentId, choice);
  const maxLength = choice ? FOLLOW_UP_LIMIT - choice.reference.length - 1 : FOLLOW_UP_LIMIT;
  const save = async () => {
    if (!choice || disabled || busy || loading || alreadySaved || saving.current) return;
    saving.current = true;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      followUpText(choice, text);
      const task = () => saveFollowUp(studentProfileNoteService, report, studentId, choice.index, text, () => active.current);
      // Serialize identical saves across tabs on browsers supporting Web Locks.
      const result = typeof navigator.locks !== 'undefined'
        ? await navigator.locks.request(`unic-follow-up-${report.id}-${choice.index}`, task)
        : await task();
      onNoteSaved(result.note);
      if (!active.current) return;
      setMessage(result.created ? 'Hatırlatma notu öğrenci profiline kaydedildi.' : 'Bu takip adımı zaten aktarılmış. Yeni kayıt açılmadı.');
      setSelected(null);
      setText('');
    } catch (error) {
      if (active.current) {
        setFailed(true);
        setMessage(error instanceof Error ? error.message : 'Not kaydedilemedi. Tekrar deneyin.');
      }
    } finally {
      saving.current = false;
      if (active.current) setBusy(false);
    }
  };
  if (!choices.length) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 print:hidden">
      <h4 className="flex items-center gap-2 text-sm font-black text-teal-900"><ClipboardCheck className="h-4 w-4" /> Takip notları oluştur</h4>
      <p className="text-xs leading-5 text-slate-600">Onaylı rapordaki adımlardan birini seçin. Metni danışman olarak düzenleyip kaydettiğinizde öğrenci profilindeki Notlar bölümüne tamamlanabilir hatırlatma olarak eklenir. Rapor değişmez, bildirim veya yeni AI çağrısı yapılmaz.</p>
      {loading && <p className="text-xs text-slate-500">Mevcut notlar yükleniyor…</p>}
      {choices.map(item => {
        const existing = findFollowUp(notes, studentId, item);
        return <div key={item.index} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-100 bg-white p-3">
          <p className="min-w-0 flex-1 break-words text-xs text-slate-700">{item.text}</p>
          {existing ? <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700"><CheckCircle2 className="h-4 w-4" />{existing.completed ? 'Tamamlandı' : 'Aktarıldı'}</span>
            : <button type="button" disabled={disabled || busy || loading} aria-pressed={selected === item.index}
              onClick={() => { setSelected(item.index); setText(item.text); setMessage(''); }}
              className="rounded-lg border border-teal-300 px-3 py-2 text-xs font-bold text-teal-800 disabled:opacity-50">Takip notuna aktar</button>}
        </div>;
      })}
      {choice && !alreadySaved && <div className="space-y-2 rounded-xl border border-teal-300 bg-white p-3">
        <label className="block text-xs font-bold text-slate-700">Hatırlatma notu önizlemesi
          <textarea value={text} maxLength={maxLength} rows={3} disabled={disabled || busy}
            onChange={event => setText(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </label>
        <p className="break-all text-[10px] text-slate-500">Kaynak: {choice.reference}</p>
        <p className="text-xs text-slate-500">Bu işlem yalnızca notu kaydeder; tarih ve sorumlu ataması yapmaz.</p>
        <div className="flex gap-2">
          <button type="button" disabled={disabled || busy || loading || !text.trim() || text.trim().length > maxLength}
            onClick={() => void save()} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Hatırlatma notu kaydet
          </button>
          <button type="button" disabled={busy} onClick={() => { setSelected(null); setText(''); setMessage(''); }} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">Vazgeç</button>
        </div>
      </div>}
      {message && <p role={failed ? 'alert' : 'status'} className={`text-xs font-semibold ${failed ? 'text-rose-700' : 'text-teal-800'}`}>{message}</p>}
    </section>
  );
}

