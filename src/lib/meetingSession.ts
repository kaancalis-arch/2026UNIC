export const MAX_MEETING_SECONDS = 3600;
export const MAX_TRANSCRIPT_CHARS = 80000;
export const MAX_INFORMATION_NOTE = 2000;

export function resampleMeetingChunk(input: Float32Array, rate: number): Float32Array {
  if (rate === 16000) return input;
  const output = new Float32Array(Math.round(input.length * 16000 / rate));
  for (let i=0; i<output.length; i++) {
    const position=i*rate/16000;
    const left=Math.min(input.length-1, Math.floor(position));
    const right=Math.min(input.length-1,left+1);
    output[i]=input[left]*(1-(position-left))+input[right]*(position-left);
  }
  return output;
}
export const meetingTime = (seconds:number) => `${Math.floor(seconds/60).toString().padStart(2,'0')}:${Math.floor(seconds%60).toString().padStart(2,'0')}`;
export function renderTranscript(parts:string[]) {
  return parts.map((text,i)=>`[${meetingTime(i*20)}] ${text.trim() || '[Anlaşılır konuşma algılanmadı]'}`).join('\n\n');
}
export function formatExtractedNotes(content:{summary:string; observations:string[]; questions:string[]; actions:string[]}) {
  return ['Görüşme özeti:\n'+content.summary,
    'Eğitim ve dil / hedefler:\n'+content.observations.map(t=>'• '+t).join('\n'),
    'Teyit edilecek konular:\n'+content.questions.map(t=>'• '+t).join('\n'),
    'Kararlar ve takip:\n'+content.actions.map(t=>'• '+t).join('\n')].join('\n\n');
}

