/** Local-only signal checks. Silence is not text, and a decoding loop is not a student fact. */
export const SUSPECT_SPEECH = '[Güvenilir deşifre alınamadı; bu bölümü kontrol edin]';
export const SILENT_SPEECH = '[Anlaşılır konuşma algılanmadı]';
export function signalRms(samples: Float32Array) {
  let sum=0;
  for(const sample of samples)sum+=Number.isFinite(sample)?sample*sample:0;
  return samples.length?Math.sqrt(sum/samples.length):0;
}
export function prepareSpeech(samples:Float32Array):Float32Array|null {
  if(!samples.length)return null;
  let peak=0,active=0;
  for(let i=0;i<samples.length;i+=320){
    const frame=samples.subarray(i,i+320);
    if(signalRms(frame)>=0.0008)active+=frame.length;
    for(const sample of frame)peak=Math.max(peak,Math.abs(Number.isFinite(sample)?sample:0));
  }
  if(active<Math.min(1280,samples.length)||peak<0.002)return null;
  const gain=Math.max(1,Math.min(8,0.6/peak));
  return samples.map(value=>Math.max(-1,Math.min(1,Number.isFinite(value)?value*gain:0)));
}
export function hasRepetitionLoop(text:string) {
  if(/(?:[.,]\d{1,6}){8,}/u.test(text)||/(\S)\1{11,}/u.test(text))return true;
  // Identical words or short phrases appearing at least five times in a row are suspect.
  const words=text.toLocaleLowerCase('tr-TR').match(/[\p{L}\p{N}]+/gu)||[];
  for(let size=1;size<=5;size++){
    for(let i=0;i+size*5<=words.length;i++){
      let repeated=true;
      for(let k=size;k<size*5;k++)if(words[i+k]!==words[i+k%size]){repeated=false;break;}
      if(repeated)return true;
    }
  }
  return false;
}
export function reliableSpeechText(text:string,seconds:number) {
  const clean=text.trim();
  if(!clean)return '';
  if(hasRepetitionLoop(clean)||clean.length>Math.max(100,seconds*40))return SUSPECT_SPEECH;
  return clean;
}
export function transcriptCanBeReviewed(text:string) {
  if(text.includes(SUSPECT_SPEECH)||hasRepetitionLoop(text))return false;
  const meaningful=text.replaceAll(SILENT_SPEECH,'').replace(/\[\d{2,}:\d{2}\]/g,'').trim();
  return /[\p{L}\p{N}]/u.test(meaningful);
}
export function audioSampleWav(samples:Float32Array) {
  const data=samples.subarray(0,10*16000);
  const b=new ArrayBuffer(44+data.length*2), v=new DataView(b);
  function ascii(offset:number,value:string){for(let i=0;i<value.length;i++)v.setUint8(offset+i,value.charCodeAt(i));}
  ascii(0,'RIFF');v.setUint32(4,b.byteLength-8,true);ascii(8,'WAVE');ascii(12,'fmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
  ascii(36,'data');v.setUint32(40,data.length*2,true);
  for(let i=0;i<data.length;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,data[i]))*32767),true);
  return new Blob([b],{type:'audio/wav'});
}

