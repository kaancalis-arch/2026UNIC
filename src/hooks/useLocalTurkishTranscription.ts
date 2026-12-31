import { useCallback, useEffect, useRef, useState } from 'react';
import { SUSPECT_SPEECH } from '../lib/speechQuality';

type ModelStatus = 'idle' | 'loading' | 'ready' | 'requesting' | 'recording' | 'transcribing' | 'error';

const MAX_RECORDING_SECONDS = 25;

const decodeTo16KhzMono = async (blob: Blob): Promise<Float32Array> => {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const mono = new Float32Array(decoded.length);
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
      const channelData = decoded.getChannelData(channel);
      for (let index = 0; index < channelData.length; index += 1) mono[index] += channelData[index] / decoded.numberOfChannels;
    }
    if (decoded.sampleRate === 16000) return mono;
    const outputLength = Math.round(mono.length * 16000 / decoded.sampleRate);
    const output = new Float32Array(outputLength);
    for (let index = 0; index < outputLength; index += 1) {
      const position = index * decoded.sampleRate / 16000;
      const left = Math.floor(position);
      const right = Math.min(left + 1, mono.length - 1);
      const ratio = position - left;
      output[index] = mono[left] * (1 - ratio) + mono[right] * ratio;
    }
    return output;
  } finally {
    await context.close();
  }
};

export const useLocalTurkishTranscription = (onText: (target: string, text: string) => void) => {
  const mountedRef = useRef(false);
  const busyRef = useRef(false);
  const onTextRef = useRef(onText);
  useEffect(() => { onTextRef.current = onText; }, [onText]);
  const workerRef = useRef<Worker | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const targetRef = useRef('');
  const requestRef = useRef('');
  const timerRef = useRef<number | null>(null);
  const deadlineRef = useRef(0);
  const [status, setStatus] = useState<ModelStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [progressFile, setProgressFile] = useState('');
  const [remaining, setRemaining] = useState(MAX_RECORDING_SECONDS);
  const [activeTarget, setActiveTarget] = useState('');
  const [error, setError] = useState('');

  const releaseMicrophone = useCallback(() => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (mountedRef.current) setActiveTarget('');
  }, []);

  const ensureWorker = useCallback(() => {
    if (workerRef.current) return workerRef.current;
    const worker = new Worker(new URL('../workers/turkishTranscription.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = async event => {
      if (!mountedRef.current || workerRef.current !== worker) return;
      const message = event.data;
      if (message.type === 'progress') {
        if (typeof message.progress === 'number') setProgress(Math.max(0, Math.min(100, message.progress)));
        setProgressFile(message.file || '');
      } else if (message.type === 'status') {
        setStatus(message.status);
        if (message.status === 'ready') setProgress(100);
      } else if (message.type === 'result' && message.requestId === requestRef.current) {
        busyRef.current = false;
        setStatus('ready');
        if (message.text === SUSPECT_SPEECH) { setError('Güvenilir deşifre alınamadı. Daha net sesle tekrar deneyin.'); return; }
        onTextRef.current(targetRef.current, message.text || '');
      } else if (message.type === 'error') {
        busyRef.current = false;
        setStatus('error');
        setError(`Yerel ses tanıma tamamlanamadı: ${message.message}`);
      }
    };
    worker.onerror = () => {
      if (!mountedRef.current || workerRef.current !== worker) return;
      busyRef.current = false;
      worker.terminate();
      workerRef.current = null;
      setStatus('error');
      setError('Yerel ses modeli başlatılamadı. Elle giriş yapmaya devam edebilirsiniz.');
    };
    workerRef.current = worker;
    return worker;
  }, []);

  const loadModel = useCallback(() => {
    if (busyRef.current) return;
    setError('');
    setStatus('loading');
    ensureWorker().postMessage({ type: 'load' });
  }, [ensureWorker]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state === 'recording') recorder.stop();
  }, []);

  const startRecording = useCallback(async (target: string) => {
    if (busyRef.current || !mountedRef.current) return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Bu tarayıcı mikrofon kaydını desteklemiyor. Elle giriş yapabilirsiniz.');
      return;
    }
    busyRef.current = true;
    setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true } });
      if (!mountedRef.current) { stream.getTracks().forEach(track => track.stop()); busyRef.current = false; return; }
      streamRef.current = stream;
      chunksRef.current = [];
      targetRef.current = target;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onerror = () => {
        recorder.onstop = null;
        recorder.ondataavailable = null;
        releaseMicrophone();
        chunksRef.current = [];
        busyRef.current = false;
        if (!mountedRef.current) return;
        setStatus('error');
        setError('Mikrofon kaydı sırasında hata oluştu. Elle giriş yapabilirsiniz.');
      };
      recorder.onstop = async () => {
        releaseMicrophone();
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
        chunksRef.current = [];
        if (!mountedRef.current) { busyRef.current = false; return; }
        setStatus('transcribing');
        try {
          const audio = await decodeTo16KhzMono(blob);
          if (!mountedRef.current) { busyRef.current = false; return; }
          requestRef.current = crypto.randomUUID();
          const worker = ensureWorker();
          worker.postMessage({ type: 'transcribe', requestId: requestRef.current, audio }, [audio.buffer]);
        } catch {
          busyRef.current = false;
          if (!mountedRef.current) return;
          setStatus('error');
          setError('Ses kaydı çözümlenemedi. Elle giriş yapabilirsiniz.');
        }
      };
      recorder.start();
      deadlineRef.current = Date.now() + MAX_RECORDING_SECONDS * 1000;
      setRemaining(MAX_RECORDING_SECONDS);
      setActiveTarget(target);
      setStatus('recording');
      timerRef.current = window.setInterval(() => {
        const next = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
        setRemaining(next);
        if (next === 0) stopRecording();
      }, 250);
    } catch {
      releaseMicrophone();
      busyRef.current = false;
      if (!mountedRef.current) return;
      setStatus('error');
      setError('Mikrofon izni verilmedi. Elle giriş yapmaya devam edebilirsiniz.');
    }
  }, [ensureWorker, releaseMicrophone, stopRecording]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      busyRef.current = false;
      requestRef.current = '';
      if (recorderRef.current?.state === 'recording') {
        recorderRef.current.onstop = null;
        recorderRef.current.ondataavailable = null;
        recorderRef.current.stop();
      }
      chunksRef.current = [];
      releaseMicrophone();
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [releaseMicrophone]);

  return { status, progress, progressFile, remaining, activeTarget, error, loadModel, startRecording, stopRecording };
};
