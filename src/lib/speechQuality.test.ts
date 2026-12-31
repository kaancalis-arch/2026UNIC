import {describe,it,expect} from 'vitest';
import {prepareSpeech,hasRepetitionLoop,reliableSpeechText,transcriptCanBeReviewed,SUSPECT_SPEECH,SILENT_SPEECH,audioSampleWav} from './speechQuality';
describe('speech quality safeguards',()=>{
  it('does not feed silence or extremely weak noise into Whisper',()=>{
    expect(prepareSpeech(new Float32Array(32000))).toBeNull();
    expect(prepareSpeech(new Float32Array(32000).fill(.0001))).toBeNull();
    expect(prepareSpeech(Float32Array.from({length:32000},(_,i)=>.02*Math.sin(i/5)))?.length).toBe(32000);
  });
  it('rejects the reported number loop rather than hallucinating a student fact',()=>{
    const failed='DNMBLK 3. Öğrencilisi.org. 12'+'.000'.repeat(200)+'.';
    expect(hasRepetitionLoop(failed)).toBe(true);
    expect(reliableSpeechText(failed,12)).toBe(SUSPECT_SPEECH);
    expect(transcriptCanBeReviewed('[00:00] '+failed)).toBe(false);
  });
  it('does not reject normal academic numeric data',()=>{
    const good='IELTS 5.5, hedef 6.5. Yıllık bütçe 12.000 EUR. SAT 1400.';
    expect(reliableSpeechText(good,10)).toBe(good);
    expect(transcriptCanBeReviewed('[00:00] '+good)).toBe(true);
    expect(transcriptCanBeReviewed('[00:00] '+SILENT_SPEECH)).toBe(false);
    expect(transcriptCanBeReviewed('[00:00] '+SUSPECT_SPEECH)).toBe(false);
    expect(hasRepetitionLoop('abc def abc def abc def abc def abc def')).toBe(true);
  });
  it('encodes the microphone sample as playable 16 kHz mono WAV',async()=>{
    const blob=audioSampleWav(new Float32Array([.5,-.5,0]));
    const view=new DataView(await blob.arrayBuffer());
    expect(blob.type).toBe('audio/wav');expect(view.getUint32(24,true)).toBe(16000);
    expect(view.getUint16(22,true)).toBe(1);expect(view.getUint32(40,true)).toBe(6);
  });
});

