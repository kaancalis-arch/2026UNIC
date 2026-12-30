import {describe,it,expect} from 'vitest';
import {formatExtractedNotes,renderTranscript,resampleMeetingChunk,meetingTime} from './meetingSession';
describe('continuous meeting session',()=>{
  it('preserves all transcript segments in order and flags empty speech',()=>{
    expect(renderTranscript(['IELTS','', 'Ekonomi'])).toBe('[00:00] IELTS\n\n[00:20] [Anlaşılır konuşma algılanmadı]\n\n[00:40] Ekonomi');
    expect(meetingTime(3600)).toBe('60:00');
  });
  it('resamples a chunk without dropping its beginning',()=>{
    expect([...resampleMeetingChunk(new Float32Array([1,2,3,4,5,6]),48000)]).toEqual([1,4]);
  });
  it('keeps structured internal notes separate from student-facing report',()=>{
    const result=formatExtractedNotes({summary:'Özet',observations:['Dil'],questions:['Hedef?'],actions:['IELTS']});
    expect(result).toContain('Teyit edilecek konular:\n• Hedef?');
    expect(result).toContain('Kararlar ve takip:\n• IELTS');
  });
});


import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
function processor(){
  let C:any;
  const messages:any[]=[];
  class Base {port={onmessage:(_:any)=>{},postMessage:(m:any)=>messages.push(m)}}
  runInNewContext(readFileSync('public/unic-meeting-capture.js','utf8'),{
    AudioWorkletProcessor:Base,sampleRate:4,Float32Array,
    registerProcessor:(_:string,cls:any)=>{C=cls;}
  });
  return {node:new C(),messages};
}
describe('continuous audio worklet',()=>{
  it('passes every sample in order across chunk boundaries including final tail',()=>{
    const {node,messages}=processor();
    const input=Float32Array.from({length:195},(_,i)=>i);
    node.process([[input]]);
    node.port.onmessage({data:'stop'});
    expect(messages.map(m=>m.type)).toEqual(['chunk','chunk','chunk','finished']);
    expect(messages.filter(m=>m.type==='chunk').flatMap(m=>[...m.audio])).toEqual([...input]);
  });
  it('stops at the one-hour sample limit without an extra empty chunk',()=>{
    const {node,messages}=processor();
    expect(node.process([[new Float32Array(4*3600+10)]])).toBe(false);
    expect(messages.filter(m=>m.type==='chunk')).toHaveLength(180);
    expect(messages.at(-1).type).toBe('finished');
  });
});

