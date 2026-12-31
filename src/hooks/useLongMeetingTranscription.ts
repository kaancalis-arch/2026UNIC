import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_MEETING_SECONDS, renderTranscript, resampleMeetingChunk } from '../lib/meetingSession';
import { audioSampleWav, signalRms } from '../lib/speechQuality';

type Status = 'idle'|'loading'|'ready'|'requesting'|'recording'|'stopping'|'transcribing'|'done'|'error';
export function useLongMeetingTranscription() {
  const [status,setStatus]=useState<Status>('idle');
  const [progress,setProgress]=useState(0);
  const [seconds,setSeconds]=useState(0);
  const [processed,setProcessed]=useState(0);
  const [total,setTotal]=useState(0);
  const [transcript,setTranscript]=useState('');
  const [error,setError]=useState('');
  const [level,setLevel]=useState(0);
  const [sampleUrl,setSampleUrl]=useState('');
  const sampleRef=useRef('');
  const modelRef=useRef<'base'|'small'>('base');
  const alive=useRef(false);
  const state=useRef<Status>('idle');
  const worker=useRef<Worker|null>(null);
  const stream=useRef<MediaStream|null>(null);
  const context=useRef<AudioContext|null>(null);
  const processor=useRef<AudioWorkletNode|null>(null);
  const timer=useRef<number|undefined>(undefined);
  const stopTimer=useRef<number|undefined>(undefined);
  const chunks=useRef<Float32Array[]>([]);
  const parts=useRef<string[]>([]);
  const pending=useRef<string|null>(null);
  const startTime=useRef(0);
  const change=(next:Status)=>{state.current=next;if(alive.current)setStatus(next);};
  const stopMedia=()=>{
    if(timer.current!==undefined)window.clearInterval(timer.current);
    timer.current=undefined;
    if(stopTimer.current!==undefined)window.clearTimeout(stopTimer.current);
    stopTimer.current=undefined;
    processor.current?.disconnect();
    if(processor.current) {processor.current.port.onmessage=null;processor.current.port.close();}
    processor.current=null;
    stream.current?.getTracks().forEach(t=>t.stop());
    stream.current=null;
    if(context.current)void context.current.close().catch(()=>{});
    context.current=null;
  };
  const fail=(message:string)=>{pending.current=null;change('error');if(alive.current)setError(message);};
  const transcribeNext=()=>{
    if(!alive.current)return;
    if(!chunks.current.length){change('done');return;}
    change('transcribing');
    setProcessed(parts.current.length);
    const id=crypto.randomUUID();
    pending.current=id;
    // Keep the source until a result arrives, so a failed segment can be retried.
    const copy=chunks.current[0].slice();
    getWorker().postMessage({type:'transcribe',requestId:id,audio:copy},[copy.buffer]);
  };
  const getWorker=()=>{
    if(worker.current)return worker.current;
    const w=new Worker(new URL('../workers/turkishTranscription.worker.ts',import.meta.url),{type:'module'});
    worker.current=w;
    w.onmessage=e=>{
      if(!alive.current||worker.current!==w)return;
      const m=e.data;
      if(m.type==='progress'&&typeof m.progress==='number')setProgress(Math.max(0,Math.min(100,m.progress)));
      if(m.type==='status'&&m.status==='ready'&&state.current==='loading'){
        setProgress(100);change('ready');
        if(chunks.current.length)transcribeNext();
      }
      if(m.type==='result'&&pending.current&&m.requestId===pending.current){
        pending.current=null;parts.current.push(String(m.text||''));chunks.current.shift();
        setProcessed(parts.current.length);setTranscript(renderTranscript(parts.current));
        transcribeNext();
      }
      if(m.type==='error'&&(!m.requestId||m.requestId===pending.current))fail('Ses çözümleme tamamlanamadı. Kalan parçaları yeniden deneyebilirsiniz.');
    };
    w.onerror=()=>{
      if(worker.current!==w)return;
      w.terminate();worker.current=null;
      fail('Yerel ses modeli durdu. Kalan kayıt bu oturumda korunuyor.');
    };
    return w;
  };
  const prepare=(model:'base'|'small'='base')=>{
    if(state.current!=='idle')return;
    modelRef.current=model;setError('');change('loading');getWorker().postMessage({type:'load',model});

  };
  const retry=()=>{
    if(state.current!=='error')return;
    setError('');worker.current?.terminate();worker.current=null;
    change('loading');getWorker().postMessage({type:'load',model:modelRef.current});
  };
  const finish=()=>{
    if(state.current!=='recording')return;
    change('stopping');
    processor.current?.port.postMessage('stop');
    stopTimer.current=window.setTimeout(()=>{ if(state.current==='stopping'){stopMedia();fail('Son ses parçası alınamadı. Tamamlanan parçalar korunuyor; yeniden çözümleyebilirsiniz.');}},3000);
  };
  const start=async()=>{
    if(state.current!=='ready'||!alive.current)return;
    setError('');setLevel(0);if(sampleRef.current)URL.revokeObjectURL(sampleRef.current);sampleRef.current='';setSampleUrl('');change('requesting');chunks.current=[];parts.current=[];setSeconds(0);setProcessed(0);setTotal(0);setTranscript('');
    let acquired:MediaStream|null=null;
    try{
      acquired=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if(!alive.current){acquired.getTracks().forEach(t=>t.stop());return;}
      stream.current=acquired;
      let ctx:AudioContext;
      try{ctx=new AudioContext({sampleRate:16000});}catch{ctx=new AudioContext();}
      context.current=ctx;
      await ctx.audioWorklet.addModule('/unic-meeting-capture.js');
      if(!alive.current){stopMedia();return;}
      await ctx.resume();
      if(!alive.current){stopMedia();return;}
      if(ctx.state!=='running')throw new Error('AudioContext');
      const node=new AudioWorkletNode(ctx,'unic-meeting-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
      processor.current=node;
      node.port.onmessage=e=>{
        if(!alive.current||processor.current!==node)return;
        if(e.data.type==='chunk'){
          const chunk=resampleMeetingChunk(e.data.audio,e.data.sampleRate);
          chunks.current.push(chunk);
          if(!sampleRef.current){sampleRef.current=URL.createObjectURL(audioSampleWav(chunk));setSampleUrl(sampleRef.current);}
          setTotal(chunks.current.length);
        }else if(e.data.type==='finished'){
          stopMedia();
          if(!chunks.current.length){fail('Kayıt boş; yeniden deneyin.');return;}
          transcribeNext();
        }
      };
      node.onprocessorerror=()=>{
        stopMedia();
        fail('Kayıt kesildi. Tamamlanmış ses parçaları yeniden çözümlenebilir; son kısım eksik olabilir.');
      };
      const source=ctx.createMediaStreamSource(acquired);
      const analyser=ctx.createAnalyser();analyser.fftSize=2048;source.connect(analyser);
      const meterSamples=new Float32Array(analyser.fftSize);
      source.connect(node);node.connect(ctx.destination); // worklet emits only silence.
      startTime.current=Date.now();
      change('recording');
      timer.current=window.setInterval(()=>{
        const elapsed=Math.min(MAX_MEETING_SECONDS,Math.floor((Date.now()-startTime.current)/1000));
        setSeconds(elapsed);analyser.getFloatTimeDomainData(meterSamples);setLevel(signalRms(meterSamples));
        if(elapsed>=MAX_MEETING_SECONDS)finish();
      },250);
      acquired.getAudioTracks().forEach(t=>t.addEventListener('ended',()=>{if(state.current==='recording')finish();},{once:true}));
    }catch{
      acquired?.getTracks().forEach(t=>t.stop());stopMedia();
      if(alive.current)fail('Mikrofon veya sürekli kayıt başlatılamadı. İzni ve tarayıcıyı kontrol edin.');
    }
  };
  const reset=()=>{
    if(['loading','requesting','recording','stopping','transcribing'].includes(state.current))return;
    pending.current=null;chunks.current=[];parts.current=[];if(sampleRef.current)URL.revokeObjectURL(sampleRef.current);sampleRef.current='';setSampleUrl('');setLevel(0);setTranscript('');setError('');setProcessed(0);setTotal(0);setSeconds(0);
    worker.current?.terminate();worker.current=null;setProgress(0);change('idle');
  };
  useEffect(()=>{
    alive.current=true;
    return ()=>{alive.current=false; if(sampleRef.current)URL.revokeObjectURL(sampleRef.current);sampleRef.current='';stopMedia();pending.current=null;worker.current?.terminate();worker.current=null;chunks.current=[];parts.current=[];};
  },[]);
  const busy=['loading','requesting','recording','stopping','transcribing'].includes(status);
  useEffect(()=>{
    if(!busy&&!transcript)return;
    const prevent=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
    window.addEventListener('beforeunload',prevent);
    return ()=>window.removeEventListener('beforeunload',prevent);
  },[busy,transcript]);
  return {status,progress,seconds,processed,total,transcript,error,busy,prepare,start,finish,retry,reset,level,sampleUrl};
}

