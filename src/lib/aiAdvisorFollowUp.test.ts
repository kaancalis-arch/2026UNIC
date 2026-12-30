import { describe, expect, it, vi } from 'vitest';
import type { AIAdvisorReport } from '../services/aiAdvisorService';
import type { StudentProfileNote } from '../types';
import { findFollowUp, followUpChoices, followUpText, saveFollowUp } from './aiAdvisorFollowUp';
const report = { id:'r', studentId:'s', status:'approved', counselorContent:{ actions:['  IELTS hedefi  ', '', 'SAT seçenekleri'] } } as AIAdvisorReport;
const choice = followUpChoices(report,'s')[0];
const note = (extra = {}) => ({ id:'n', studentId:'s', noteType:'reminder', text:followUpText(choice,'IELTS çalış'), completed:false, ...extra }) as StudentProfileNote;
describe('approved AI follow-up notes', () => {
  it('allows only approved same-student reports and preserves source positions', () => {
    expect(followUpChoices(report,'other')).toEqual([]);
    expect(followUpChoices({...report,status:'draft'},'s')).toEqual([]);
    expect(followUpChoices({...report,status:'archived'},'s')).toEqual([]);
    expect(followUpChoices(report,'s').map(x=>x.index)).toEqual([0,2]);
  });
  it('preserves exact edited content and source while enforcing limits', () => {
    expect(followUpText(choice,' IELTS çalış ')).toBe('IELTS çalış\n[UNIC AI: r / 1]');
    expect(()=>followUpText(choice,' ')).toThrow();
    expect(()=>followUpText(choice,'a'.repeat(2000))).toThrow();
  });
  it('detects already completed and active notes, excludes other students and types', () => {
    expect(findFollowUp([note({studentId:'other'}),note({noteType:'information'})],'s',choice)).toBeUndefined();
    expect(findFollowUp([note({completed:true})],'s',choice)?.completed).toBe(true);
  });
  it('checks the current list before creating; retry does not duplicate a saved note', async () => {
    const access = { list:vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([note()]), create:vi.fn().mockResolvedValue(note()) };
    expect((await saveFollowUp(access,report,'s',0,'IELTS çalış',()=>true)).created).toBe(true);
    expect((await saveFollowUp(access,report,'s',0,'Edited retry',()=>true)).created).toBe(false);
    expect(access.create).toHaveBeenCalledExactlyOnceWith('s','IELTS çalış\n[UNIC AI: r / 1]','reminder');
  });
  it('never writes when access refresh fails, report is draft, or the student changes during load', async () => {
    const access={list:vi.fn().mockResolvedValue([]),create:vi.fn()};
    await expect(saveFollowUp(access,{...report,status:'draft'},'s',0,'x',()=>true)).rejects.toThrow();
    await expect(saveFollowUp(access,report,'s',0,'x',()=>false)).rejects.toThrow();
    access.list.mockRejectedValueOnce(new Error('denied'));
    await expect(saveFollowUp(access,report,'s',0,'x',()=>true)).rejects.toThrow('denied');
    expect(access.create).not.toHaveBeenCalled();
  });
});

