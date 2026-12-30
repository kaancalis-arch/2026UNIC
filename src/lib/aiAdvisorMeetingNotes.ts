import type { AnalysisReport, StudentProfileNote } from '../types';

export const MEETING_NOTE_LIMIT = 3000;
const educationalQuestions: Record<string, string> = {
  'language-exam-taken': 'Dil sınavı',
  'language-exam-type': 'Sınav türü',
  'language-exam-score': 'Dil sınavı puanı',
  'language-level': 'Tahmini dil seviyesi',
  'language-preparing': 'Sınav hazırlığı',
  'language-target-exam': 'Hedef sınav',
  'school-status': 'Eğitim düzeyi',
  'school-grade': 'Sınıf',
  'academic-gpa': 'Not ortalamasi',
  'preference-program1': 'İlk bölüm tercihi',
  'preference-program2': 'İkinci bölüm tercihi',
  'preference-country1': 'İlk ülke tercihi',
  'preference-country2': 'İkinci ülke tercihi',
};
export type MeetingNoteSource = { id: string; label: string; text: string };
export function getMeetingNoteSources(studentId: string, analysis: AnalysisReport | undefined, profileNotes: StudentProfileNote[]): MeetingNoteSource[] {
  const sources: MeetingNoteSource[] = [];
  // Only confirmed educational answers; never copy private, contact, nationality, school-name or raw interview notes.
  for (const [questionId, label] of Object.entries(educationalQuestions)) {
    const note = analysis?.interviewNotes?.[questionId];
    if (!note || note.isPrivate !== false || !note.transferred || !note.reliable || !note.answer.trim()) continue;
    sources.push({ id: 'interview:' + questionId, label, text: label + ': ' + note.answer.trim() });
  }
  // Information notes are offered for manual review only. Reminders and other students are excluded.
  for (const note of profileNotes) {
    if (note.studentId !== studentId || note.noteType !== 'information' || note.completed || !note.text.trim()) continue;
    sources.push({ id: 'profile:' + note.id, label: 'Bilgi Notu', text: note.text.trim() });
  }
  return sources;
}
export function appendMeetingNote(current: string, addition: string): { ok: true; text: string } | { ok: false; reason: 'empty' | 'duplicate' | 'limit' } {
  const clean = addition.trim();
  if (!clean) return { ok: false, reason: 'empty' };
  if (current.trim() === clean || current.split(/\n\n+/).some(part => part.trim() === clean)) return { ok: false, reason: 'duplicate' };
  const text = [current.trimEnd(), clean].filter(Boolean).join('\n\n');
  return text.length <= MEETING_NOTE_LIMIT ? { ok: true, text } : { ok: false, reason: 'limit' };
}
