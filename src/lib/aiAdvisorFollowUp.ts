import type { AIAdvisorReport } from '../services/aiAdvisorService';
import type { StudentProfileNote } from '../types';

export const FOLLOW_UP_LIMIT = 2000;

export function followUpChoices(report: AIAdvisorReport, studentId: string) {
  if (report.studentId !== studentId || report.status !== 'approved') return [];
  return report.counselorContent.actions.flatMap((action, index) =>
    action.trim() ? [{ index, text: action.trim(), reference: `[UNIC AI: ${report.id} / ${index + 1}]` }] : []);
}

export type FollowUpChoice = ReturnType<typeof followUpChoices>[number];

export function findFollowUp(notes: StudentProfileNote[], studentId: string, choice: FollowUpChoice) {
  return notes.find(note => note.studentId === studentId && note.noteType === 'reminder' &&
    note.text.endsWith('\n' + choice.reference));
}

export function followUpText(choice: FollowUpChoice, text: string) {
  const body = text.trim();
  const result = body + '\n' + choice.reference;
  if (!body || result.length > FOLLOW_UP_LIMIT) throw new Error('Not boş olamaz veya 2.000 karakteri aşamaz.');
  return result;
}

type NoteAccess = {
  list(studentId: string): Promise<StudentProfileNote[]>;
  create(studentId: string, text: string, type: 'reminder'): Promise<StudentProfileNote>;
};

// Refresh before saving so a retry after an uncertain response finds the existing note.
export async function saveFollowUp(access: NoteAccess, report: AIAdvisorReport, studentId: string,
  index: number, text: string, isCurrent: () => boolean) {
  const choice = followUpChoices(report, studentId).find(item => item.index === index);
  if (!choice) throw new Error('Yalnızca seçili öğrencinin onaylı raporu aktarılabilir.');
  const payload = followUpText(choice, text);
  const notes = await access.list(studentId);
  if (!isCurrent()) throw new Error('Öğrenci veya rapor değişti; not kaydedilmedi.');
  const existing = findFollowUp(notes, studentId, choice);
  if (existing) return { note: existing, created: false };
  const note = await access.create(studentId, payload, 'reminder');
  return { note, created: true };
}

