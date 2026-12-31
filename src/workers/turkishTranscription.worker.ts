/// <reference lib="webworker" />
import { env, pipeline } from '@huggingface/transformers';

import { prepareSpeech, reliableSpeechText } from '../lib/speechQuality';
const MODELS = {
  tiny: { id:'onnx-community/whisper-tiny', revision:'ff4177021cc41f7db950912b73ea4fdf7d01d8e7' },
  base: { id:'onnx-community/whisper-base', revision:'27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c' },
  small: { id:'onnx-community/whisper-small', revision:'36050c46d777d46dc4b5f43f6d90574fc38f8732' },
};
let model: keyof typeof MODELS = 'tiny';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = {
  wasm: new URL('/transformers-wasm/ort-wasm-simd-threaded.jsep.wasm', self.location.origin).href,
};

let transcriberPromise: Promise<any> | null = null;

const post = (message: Record<string, unknown>) => self.postMessage(message);

const loadModel = () => {
  if (!transcriberPromise) {
    post({ type: 'status', status: 'loading' });
    transcriberPromise = pipeline('automatic-speech-recognition', MODELS[model].id, {
      revision: MODELS[model].revision,
      dtype: 'q8',
      progress_callback: (progress: any) => {
        post({
          type: 'progress',
          file: progress.file || '',
          progress: typeof progress.progress === 'number' ? progress.progress : undefined,
          status: progress.status || '',
        });
      },
    }).then(model => {
      post({ type: 'status', status: 'ready' });
      return model;
    }).catch(error => {
      transcriberPromise = null;
      throw error;
    });
  }
  return transcriberPromise;
};

self.addEventListener('message', async event => {
  try {
    if (event.data?.type === 'load') {
      if (!transcriberPromise) model = event.data.model === 'small' ? 'small' : event.data.model === 'base' ? 'base' : 'tiny';
      await loadModel();
      return;
    }
    if (event.data?.type !== 'transcribe') return;
    const audio = prepareSpeech(event.data.audio);
    if (!audio) { post({ type: 'result', requestId: event.data.requestId, text: '' }); return; }
    const transcriber = await loadModel();
    post({ type: 'status', status: 'transcribing', requestId: event.data.requestId });
    const result = await transcriber(audio, {
      language: 'turkish',
      task: 'transcribe',
      chunk_length_s: 0,
      max_new_tokens: Math.max(24, Math.min(220, Math.ceil(audio.length / 16000 * 11))),
      no_repeat_ngram_size: 5,
      do_sample: false,
      return_timestamps: false,
    });
    post({ type: 'result', requestId: event.data.requestId, text: reliableSpeechText(String(result?.text || ''), audio.length / 16000) });
  } catch (error) {
    post({
      type: 'error',
      requestId: event.data?.requestId,
      message: error instanceof Error ? error.message : 'Yerel ses modeli çalıştırılamadı.',
    });
  }
});

export {};
