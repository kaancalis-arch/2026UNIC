// AudioWorklet: continuous microphone capture, without playback or network access.
class UnicMeetingCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.limit = 60 * 60 * sampleRate;
    this.buffer = new Float32Array(20 * sampleRate);
    this.offset = 0;
    this.total = 0;
    this.finished = false;
    this.port.onmessage = e => { if (e.data === 'stop') this.finish(); };
  }
  emit() {
    if (!this.offset) return;
    const audio = this.buffer.slice(0, this.offset);
    this.port.postMessage({ type:'chunk', audio, sampleRate }, [audio.buffer]);
    this.offset = 0;
  }
  finish() {
    if (this.finished) return;
    this.finished = true;
    this.emit();
    this.port.postMessage({ type:'finished' });
  }
  process(inputs) {
    if (this.finished) return false;
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (let i=0; i<channel.length && this.total<this.limit; i++) {
      this.buffer[this.offset++] = channel[i];
      this.total++;
      if (this.offset===this.buffer.length) this.emit();
    }
    if (this.total>=this.limit) this.finish();
    return !this.finished;
  }
}
registerProcessor('unic-meeting-capture', UnicMeetingCapture);

