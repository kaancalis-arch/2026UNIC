import { useEffect, useRef, useState } from 'react';
import { useLongMeetingTranscription } from '../hooks/useLongMeetingTranscription';
import { formatExtractedNotes, MAX_INFORMATION_NOTE, MAX_TRANSCRIPT_CHARS, meetingTime } from '../lib/meetingSession';
import { appendMeetingNote } from '../lib/aiAdvisorMeetingNotes';
import { transcriptCanBeReviewed } from '../lib/speechQuality';
import { aiAdvisorService, type AIAdvisorUsage } from '../services/aiAdvisorService';
import { studentProfileNoteService } from '../services/studentProfileNoteService';
import type { StudentProfileNote } from '../types';

export function usageLabel(usage?: AIAdvisorUsage) {
  if (!usage) return 'Gerçek token sayısı bu yanıtta alınamadı; OpenAI kullanım panelini kontrol edin.';
  const base=`${usage.model}: ${usage.input_tokens.toLocaleString('tr-TR')} giriş + ${usage.output_tokens.toLocaleString('tr-TR')} çıkış tokenı.`;
  if (usage.model !== 'gpt-5.6-luna') return base;
  const cached=Math.max(0, Math.min(usage.input_tokens,usage.cached_input_tokens||0));
  const cost=((usage.input_tokens-cached)*0.20+cached*0.02+usage.output_tokens*1.20)/1000000;
  return base + ` Standart tahmini API bedeli: $${cost.toFixed(6)} (kesin fatura değil).`;
}

export default function AIAdvisorMeetingSession({studentId,currentNotes,disabled,onBusyChange,onPendingChange,onApply,onSaved}:{
  studentId:string;currentNotes:string;disabled:boolean;onBusyChange:(busy:boolean)=>void;onPendingChange:(pending:boolean)=>void;
  onApply:(text:string)=>boolean;onSaved:(note:StudentProfileNote)=>void;
}){
  const voice=useLongMeetingTranscription();
  const [consent,setConsent]=useState(false);
  const [model,setModel]=useState<'base'|'small'>('small');
  const [transcript,setTranscript]=useState('');
  const [reviewed,setReviewed]=useState(false);
  const [notes,setNotes]=useState('');
  const [busy,setBusy]=useState(false);
  const [applied,setApplied]=useState(false);
  const [notice,setNotice]=useState('');
  const [usage,setUsage]=useState<AIAdvisorUsage>();
  const active=useRef(true);
  const saving=useRef(false);
  const sessionRef=useRef(crypto.randomUUID());
  const busyNow=busy||voice.busy;
  const pending=busyNow||(!applied&&(!!transcript.trim()||!!notes.trim()||voice.total>0));
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  useEffect(()=>{onBusyChange(busyNow);return()=>onBusyChange(false);},[busyNow,onBusyChange]);
  useEffect(()=>{onPendingChange(pending);return()=>onPendingChange(false);},[pending,onPendingChange]);
  useEffect(()=>{
    if(voice.transcript){setTranscript(voice.transcript);setReviewed(false);setApplied(false);}
  },[voice.transcript]);
  const clear=()=>{
    if(busyNow)return;
    if((transcript||notes)&&!window.confirm('Bu oturumun kaydedilmemiş metni temizlensin mi?'))return;
    voice.reset();setTranscript('');setNotes('');setReviewed(false);setApplied(false);setNotice('');setUsage(undefined);sessionRef.current=crypto.randomUUID();
  };
  const extract=async()=>{
    if(saving.current||disabled||busyNow||!reviewed||!transcriptCanBeReviewed(transcript)||transcript.length>MAX_TRANSCRIPT_CHARS||applied)return;
    if(!window.confirm('Gözden geçirdiğiniz metin OpenAI API hizmetine gönderilecek. Bu işlem bir ücretli metin isteği kullanır. Onaylıyor musunuz?'))return;
    saving.current=true;setBusy(true);setNotice('');
    try{
      const result=await aiAdvisorService.extractMeetingNotes(studentId,transcript,true);
      if(!active.current)return;
      setNotes(formatExtractedNotes(result.content));setUsage(result.usage);setReviewed(false);
      setNotice('Not taslağı hazır. Bilgileri kontrol edip düzenleyin.');
    }catch(error){
      if(active.current){setNotice((error instanceof Error?error.message:'Not çıkarılamadı.')+' Yeni istekten önce kullanım panelini kontrol edin.');setReviewed(false);}
    }finally{saving.current=false;if(active.current)setBusy(false);}
  };
  const header='Görüşme notu ['+sessionRef.current+']\n';
  const save=async()=>{
    const content=notes.trim(), text=header+content;
    if(saving.current||disabled||busyNow||!content||text.length>MAX_INFORMATION_NOTE||applied)return;
    const combined=appendMeetingNote(currentNotes,content);
    if(!combined.ok){setNotice('Rapor notunda yeterli yer yok veya aynı not zaten var. Önce mevcut rapor metnini düzenleyin.');return;}
    saving.current=true;setBusy(true);setNotice('');
    try{
      const existing=(await studentProfileNoteService.list(studentId)).find(item=>item.studentId===studentId&&item.noteType==='information'&&item.text.startsWith(header));
      if(!active.current)return;
      const saved=existing||await studentProfileNoteService.create(studentId,text,'information');
      onSaved(saved);
      if(!active.current)return;
      const savedContent=saved.text.slice(header.length);
      setNotes(savedContent);
      const appended=onApply(savedContent);
      setApplied(true);
      setNotice(appended?'Bilgi notu öğrenci profiline kaydedildi ve rapor alanına aktarıldı. Rapor oluşturmak için alttaki metni kontrol edin.':'Bilgi notu kaydedildi. Rapor alanına kaydedilmiş bilgi notları listesinden ekleyebilirsiniz.');
    }catch(error){if(active.current)setNotice(error instanceof Error?error.message:'Not kaydedilemedi.');}
    finally{saving.current=false;if(active.current)setBusy(false);}
  };
  const canExtract=!disabled&&!busyNow&&!applied&&transcriptCanBeReviewed(transcript)&&transcript.length<=MAX_TRANSCRIPT_CHARS&&reviewed&&(voice.status==='done'||voice.status==='idle'||voice.status==='ready');
  const download=()=>{
    const url=URL.createObjectURL(new Blob([transcript],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='UNIC-gorusme-metni.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <section className="space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs text-teal-900">
    <h4 className="font-black">1. Tam görüşme kaydı ve Türkçe deşifre</h4>
    <p>Bir kez başlatıp görüşmenin tamamını (en fazla 60 dakika) kaydedin. Bitirince ses cihazınızda sırayla metne çevrilir; ham ses sunucuya yüklenmez. Sayfayı açık tutun; oturum kapanırsa kaydedilmemiş ses ve metin kaybolur.</p>
    <label className="flex items-start gap-2"><input type="checkbox" checked={consent} disabled={disabled||busyNow} onChange={e=>setConsent(e.target.checked)}/> Katılımcıları bilgilendirdim ve ses kaydı için onay aldım.</label>
    {voice.status==='idle'&&<label className="block font-bold">Yerel Türkçe ses modeli
      <select value={model} disabled={disabled||busyNow} onChange={e=>setModel(e.target.value as 'base'|'small')} className="mt-1 w-full rounded-lg border border-teal-200 bg-white p-2">
        <option value="small">Daha yüksek doğruluk (Whisper Small, yaklaşık 250 MB)</option>
        <option value="base">Daha hafif (Whisper Base, yaklaşık 80 MB)</option>
      </select><span className="font-normal"> Model ilk kullanımda indirilir; deşifre için ücret yoktur.</span>
    </label>}
    {voice.status==='recording'&&<div className="rounded-lg bg-white p-2">
      <label className="block font-bold">Mikrofon ses seviyesi <meter min={0} max={0.12} value={Math.min(voice.level,.12)} className="ml-2 w-24" /></label>
      <p>{voice.level<.002?'Konuşurken seviye yükselmiyorsa mikrofonu kontrol edin.':'Ses algılanıyor.'}</p>
    </div>}
    {voice.sampleUrl&&voice.status!=='recording'&&voice.status!=='stopping'&&<div className="rounded-lg bg-white p-2"><p className="font-bold">İlk 10 saniyeyi dinleyip mikrofonu kontrol edin (yalnız cihazda)</p><audio controls src={voice.sampleUrl} className="mt-1 w-full"/></div>}
    <div className="flex flex-wrap gap-2">
      {voice.status==='idle'&&<button type="button" disabled={disabled||!consent||!!transcript||busyNow} onClick={()=>voice.prepare(model)} className="rounded-lg border border-teal-300 bg-white px-3 py-2 font-bold disabled:opacity-50">Ses modelini hazırla</button>}
      {voice.status==='loading'&&<p>Yerel ses modeli hazırlanıyor: %{Math.round(voice.progress)}</p>}
      {voice.status==='ready'&&<button type="button" disabled={disabled||!consent||!!transcript||busyNow} onClick={()=>void voice.start()} className="rounded-lg bg-teal-700 px-3 py-2 font-bold text-white disabled:opacity-50">Görüşmeyi kaydet</button>}
      {voice.status==='requesting'&&<p>Mikrofon izni bekleniyor…</p>}
      {voice.status==='recording'&&<button type="button" onClick={voice.finish} className="rounded-lg bg-rose-700 px-3 py-2 font-bold text-white">Görüşmeyi bitir · {meetingTime(voice.seconds)}</button>}
      {voice.status==='stopping'&&<p>Son ses parçası alınıyor…</p>}
      {voice.status==='transcribing'&&<p>Türkçe metne çevriliyor: {voice.processed}/{voice.total} parça. Lütfen sayfayı açık tutun.</p>}
      {voice.status==='done'&&<p className="font-bold">Deşifre tamamlandı ({voice.total} parça).</p>}
      {voice.status==='error'&&<button type="button" disabled={disabled||busyNow} onClick={voice.retry} className="rounded-lg border border-teal-300 bg-white px-3 py-2 font-bold">Modeli / kalan parçaları yeniden dene</button>}
      {!busyNow&&(voice.status!=='idle'||transcript||notes)&&<button type="button" disabled={disabled} onClick={clear} className="rounded-lg border border-teal-300 bg-white px-3 py-2">Oturumu temizle</button>}
      {!!transcript&&!busyNow&&<button type="button" onClick={download} className="rounded-lg border border-teal-300 bg-white px-3 py-2">Metni indir</button>}
    </div>
    {voice.error&&<p role="alert" className="text-rose-700">{voice.error}</p>}
    <label className="block font-bold">Görüşme metni (düzenlenebilir veya elle yapıştırılabilir)
      <textarea value={transcript} rows={8} disabled={disabled||busyNow||applied} onChange={e=>{setTranscript(e.target.value);setReviewed(false);setNotes('');setUsage(undefined);}} className="mt-2 w-full rounded-lg border border-teal-200 bg-white p-2 text-sm font-normal" placeholder="Görüşmenin tamamı burada görünecek."/>
    </label>
    <p>{transcript.length.toLocaleString('tr-TR')} / {MAX_TRANSCRIPT_CHARS.toLocaleString('tr-TR')} karakter. {transcript.length>MAX_TRANSCRIPT_CHARS?'AI için metni kısaltın; mevcut metin otomatik kesilmez.':''}</p>
    {!!transcript.trim()&&!transcriptCanBeReviewed(transcript)&&<p role="alert" className="rounded-lg bg-amber-100 p-2 font-bold">Güvenilir konuşma metni bulunamadı veya tekrar hatası var. Metni sesle karşılaştırıp düzeltin ya da yeni kayıt alın. Hatalı metin AI'ya gönderilemez.</p>}
    <h4 className="border-t border-teal-200 pt-3 font-black">2. Düzenli görüşme notları</h4>
    <p>İsim, iletişim, kimlik, özel bilgi ve hatalı deşifreleri temizleyin. AI yalnızca gözden geçirilmiş metni alır; metin otomatik kaydedilmez. Not çıkarma ve son rapor ayrı OpenAI API istekleridir.</p>
    <label className="flex items-start gap-2"><input type="checkbox" checked={reviewed} disabled={disabled||busyNow||!transcriptCanBeReviewed(transcript)||applied} onChange={e=>setReviewed(e.target.checked)}/> Metni kontrol ettim, özel bilgileri kaldırdım ve OpenAI'ye gönderilmesini onaylıyorum.</label>
    <button type="button" disabled={!canExtract} onClick={()=>void extract()} className="rounded-lg bg-teal-700 px-3 py-2 font-bold text-white disabled:opacity-50">AI ile görüşme notlarını çıkar (1 API isteği)</button>
    {usage&&<p className="rounded-lg bg-white p-2">{usageLabel(usage)}</p>}
    <label className="block font-bold">Danışmanın düzenleyeceği görüşme notu
      <textarea value={notes} rows={7} disabled={disabled||busyNow||applied} onChange={e=>setNotes(e.target.value)} className="mt-2 w-full rounded-lg border border-teal-200 bg-white p-2 text-sm font-normal" placeholder="Akademik durum, dil, bölüm/ülke, kararlar, takip adımları…"/>
    </label>
    <p>{notes.length} / {MAX_INFORMATION_NOTE-header.length} karakter. {notes.length>MAX_INFORMATION_NOTE-header.length?'Kaydetmek için kısaltın.':''}</p>
    <button type="button" disabled={disabled||busyNow||applied||!notes.trim()||header.length+notes.trim().length>MAX_INFORMATION_NOTE||(voice.status!=='done'&&voice.status!=='idle'&&voice.status!=='ready')} onClick={()=>void save()} className="rounded-lg bg-teal-700 px-3 py-2 font-bold text-white disabled:opacity-50">Bilgi notu olarak kaydet ve rapora aktar</button>
    {notice&&<p role="status" className="rounded-lg bg-white p-2 font-semibold">{notice}</p>}
    <h4 className="border-t border-teal-200 pt-3 font-black">3. AI danışman raporu</h4>
    <p>Kaydedilen not aşağıdaki rapor metnine eklenir. Kontrol edip yeni danışman taslağını oluşturun; daha sonra öğrenciye hitaben hazırlanan raporu onaylayın.</p>
  </section>;
}

