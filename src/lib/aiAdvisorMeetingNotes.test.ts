import { describe, it, expect } from 'vitest';
import type { AnalysisReport, StudentProfileNote } from '../types';
import { appendMeetingNote, getMeetingNoteSources, MEETING_NOTE_LIMIT } from './aiAdvisorMeetingNotes';
const note = (questionId: string, answer: string, extra = {}) => ({ questionId, answer, rawNote: 'private raw', adviceDraft: 'not approved', isPrivate:false, transferred:true, reliable:true, updatedAt:'', ...extra });
const profile = (id: string, studentId: string, extra = {}) => ({ id, studentId, text:'Follow-up', noteType:'information', completed:false, authorId:'', authorName:'', createdAt:'', updatedAt:'', completedAt:null, completedBy:null, ...extra }) as StudentProfileNote;
describe('meeting note sources', () => {
  it('offers only confirmed educational answers and active information notes for the selected student', () => {
    const analysis = { interviewNotes: {
      'language-exam-score': note('language-exam-score','6.5'), 'contact-phone':note('contact-phone','5551234567'),
      'school-name':note('school-name','Private school'), 'language-level':note('language-level','B2',{isPrivate:true}),
      'school-grade':note('school-grade','11',{reliable:false}), 'language-target-exam':note('language-target-exam','IELTS',{transferred:false})
    } } as unknown as AnalysisReport;
    const choices=getMeetingNoteSources('one',analysis,[profile('a','one'),profile('b','two'),profile('c','one',{noteType:'reminder'}),profile('d','one',{completed:true})]);
    expect(choices.map(x=>x.id)).toEqual(['interview:language-exam-score','profile:a']);
    expect(JSON.stringify(choices)).not.toMatch(/5551234567|private raw|Private school|not approved/);
  });
  it('preserves text with no silent truncation and ignores duplicates', () => {
    expect(appendMeetingNote('first',' second ')).toEqual({ok:true,text:'first\n\nsecond'});
    expect(appendMeetingNote('first\n\nsecond','second')).toEqual({ok:false,reason:'duplicate'});
    expect(appendMeetingNote('a'.repeat(MEETING_NOTE_LIMIT),'extra')).toEqual({ok:false,reason:'limit'});
    expect(appendMeetingNote('existing','   ')).toEqual({ok:false,reason:'empty'});
  });
});
