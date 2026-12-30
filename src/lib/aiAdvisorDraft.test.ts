import { describe, expect, it } from 'vitest';
import { contextForReport, toAdvisorContent, toDraftForm } from './aiAdvisorDraft';

describe('AI advisor draft', () => {
  it('keeps unfinished newlines editable and normalizes only on save', () => {
    const form = toDraftForm({ title: 'Test', summary: 'Synthetic', observations: ['First'], questions: [], actions: [], warning: 'Draft' });
    form.observations += '\n\n Second \nThird\nFourth\nFifth\n';
    expect(form.observations.endsWith('\n')).toBe(true);
    expect(() => toAdvisorContent(form)).toThrow('en fazla 4');
    form.observations = form.observations.replace('Fifth\n', '');
    expect(toAdvisorContent(form).observations).toEqual(['First','Second','Third','Fourth']);
  });
  it('sends only fields relevant to the selected report type', () => {
    const context = { meeting_goal: 'Plan', counselor_notes: 'Notes', current_score: '6', target_score: '7' };
    expect(contextForReport('pre_meeting_brief', context)).toEqual({ meeting_goal: 'Plan' });
    expect(contextForReport('post_meeting_report', context)).toEqual({ counselor_notes: 'Notes' });
    expect(JSON.parse(JSON.stringify(contextForReport('language_assessment', context)))).toEqual({current_score:'6',target_score:'7'});
  });
});
