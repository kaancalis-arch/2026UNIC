/// <reference lib="webworker" />
import { env, pipeline } from '@huggingface/transformers';

const MODEL_ID = 'onnx-community/whisper-tiny';
const MODEL_REVISION = 'ff4177021cc41f7db950912b73ea4fdf7d01d8e7';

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
    transcriberPromise = pipeline('automatic-speech-recognition', MODEL_ID, {
      revision: MODEL_REVISION,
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
      await loadModel();
      return;
    }
    if (event.data?.type !== 'transcribe') return;
    const transcriber = await loadModel();
    post({ type: 'status', status: 'transcribing', requestId: event.data.requestId });
    const result = await transcriber(event.data.audio, {
      language: 'turkish',
      task: 'transcribe',
      chunk_length_s: 25,
      return_timestamps: false,
    });
    post({ type: 'result', requestId: event.data.requestId, text: String(result?.text || '').trim() });
  } catch (error) {
    post({
      type: 'error',
      requestId: event.data?.requestId,
      message: error instanceof Error ? error.message : 'Yerel ses modeli çalıştırılamadı.',
    });
  }
});

export {};
