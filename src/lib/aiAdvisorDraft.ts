import type { AIAdvisorContent, AIAdvisorContext, AIAdvisorReportType } from '../services/aiAdvisorService';

export type AIAdvisorDraft = Omit<AIAdvisorContent, 'observations' | 'questions' | 'actions'> & {
  observations: string;
  questions: string;
  actions: string;
};

export function toDraftForm(content: AIAdvisorContent): AIAdvisorDraft {
  return { ...content, observations: content.observations.join('\n'), questions: content.questions.join('\n'), actions: content.actions.join('\n') };
}

export function toAdvisorContent(form: AIAdvisorDraft): AIAdvisorContent {
  const lines = (value: string) => {
    const items = value.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
    if (items.length > 4) throw new Error('Her listede en fazla 4 madde olabilir.');
    return items;
  };
  return { ...form, observations: lines(form.observations), questions: lines(form.questions), actions: lines(form.actions) };
}

export function contextForReport(type: AIAdvisorReportType, context: AIAdvisorContext): AIAdvisorContext {
  if (type === 'pre_meeting_brief') return { meeting_goal: context.meeting_goal };
  if (type === 'post_meeting_report') return { counselor_notes: context.counselor_notes };
  return { exam_type: context.exam_type, current_score: context.current_score, target_score: context.target_score,
    target_date: context.target_date, weekly_study_hours: context.weekly_study_hours, focus_area: context.focus_area };
}
