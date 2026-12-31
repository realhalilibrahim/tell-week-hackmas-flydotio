// Recording, playing back only the seconds of one sentence, and the radio sound of the listeners.
let ctx = null;
let playing = null;

/** Phones only allow sound after a touch, so this is called from the first button. */
export function wakeSound() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}
export const decode = async (blob) => wakeSound().decodeAudioData(await blob.arrayBuffer());

export function stop() {
  const p = playing;
  playing = null;
  if (p) { p.source.onended = null; try { p.source.stop(); } catch { /* already over */ } p.done(false); }
}

/** Plays part of a recording. Resolves true at the end, false if something else took over. */
export function play(buffer, { from = 0, to = buffer.duration, radio = false, onTime } = {}) {
  stop();
  const audio = wakeSound();
  const start = Math.max(0, from);
  const length = Math.max(0.05, Math.min(buffer.duration, to) - start);
  const source = audio.createBufferSource();
  const level = audio.createGain();
  source.buffer = buffer;
  let last = source;
  if (radio) { // a small speaker: no lows, no highs, a little warmth
    const low = Object.assign(audio.createBiquadFilter(), { type: 'highpass' });
    const high = Object.assign(audio.createBiquadFilter(), { type: 'lowpass' });
    const mid = Object.assign(audio.createBiquadFilter(), { type: 'peaking' });
    low.frequency.value = 280; high.frequency.value = 3600; mid.frequency.value = 1500; mid.gain.value = 4;
    source.connect(low).connect(mid).connect(high);
    last = high;
  }
  last.connect(level).connect(audio.destination);
  const now = audio.currentTime; // soft edges, so a cut sentence does not click
  level.gain.setValueAtTime(0, now);
  level.gain.linearRampToValueAtTime(1, now + 0.03);
  level.gain.setValueAtTime(1, now + Math.max(0.03, length - 0.06));
  level.gain.linearRampToValueAtTime(0, now + length);
  return new Promise((done) => {
    const me = { source, done };
    playing = me;
    source.onended = () => { if (playing === me) playing = null; done(true); };
    source.start(now, start, length);
    if (onTime) (function tick() { if (playing !== me) return; onTime(start + audio.currentTime - now); requestAnimationFrame(tick); })();
  });
}

const KINDS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];

/** Opens the microphone. onLevel gets 0 to 1 many times a second. */
export async function record({ onLevel }) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw Object.assign(new Error('no microphone'), { name: 'NotSupportedError' });
  const audio = wakeSound();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const kind = KINDS.find((k) => MediaRecorder.isTypeSupported(k));
  const recorder = new MediaRecorder(stream, { ...(kind ? { mimeType: kind } : {}), audioBitsPerSecond: 64_000 });
  const parts = [];
  recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const ended = new Promise((r) => { recorder.onstop = r; });
  const meter = audio.createAnalyser();
  meter.fftSize = 512;
  const input = audio.createMediaStreamSource(stream);
  input.connect(meter);
  const data = new Uint8Array(meter.fftSize);
  let open = true;
  let heard = 0;
  (function tick() {
    if (!open) return;
    meter.getByteTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += (v - 128) ** 2;
    const level = Math.min(1, Math.sqrt(sum / data.length) / 32);
    heard = Math.max(heard, level);
    onLevel(level);
    requestAnimationFrame(tick);
  })();
  recorder.start(1000);
  return {
    get heard() { return heard; },
    async stop() {
      open = false;
      if (recorder.state !== 'inactive') recorder.stop();
      await ended;
      input.disconnect();
      for (const track of stream.getTracks()) track.stop();
      return new Blob(parts, { type: (recorder.mimeType || kind || 'audio/webm').split(';')[0] });
    },
  };
}
