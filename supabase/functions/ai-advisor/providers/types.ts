export type AdvisorReportContent = {
  title: string;
  summary: string;
  observations: string[];
  questions: string[];
  actions: string[];
  warning: string;
};

export type AdvisorUsage = {
  model: string;
  input_tokens: number;
  cached_input_tokens: number | null;
  output_tokens: number;
  reasoning_tokens: number | null;
  total_tokens: number | null;
  request_id: string | null;
};

export type GenerateAdvisorReportInput = {
  onUsage?: (usage: AdvisorUsage) => void;
  systemInstructions: string;
  dataBlock: Record<string, unknown>;
};

export type AdvisorProvider = {
  name: 'openai';
  model: string;
  generateReport: (input: GenerateAdvisorReportInput) => Promise<AdvisorReportContent>;
};
