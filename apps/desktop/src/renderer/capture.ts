// Hidden capture window. Chromium's media capture only runs in a renderer, so audio is captured here
// and frames go to the main process, which owns the network connection and the sign-in tokens.
// Channel 1: system audio (the interviewer) through Electron's loopback capture.
// Channel 2: the microphone (the candidate), with echo cancellation so the interviewer is not heard twice.
import { FrameBatcher, Vad, floatToPcm16 } from './audio-core.js';

type Channel = 1 | 2;
interface CaptureBridge {
  onCommand(cb: (c: { type: 'start'; micDeviceId?: string; system: boolean } | { type: 'stop' } | { type: 'pause'; paused: boolean }) => void): void;
  frame(channel: Channel, pcm: ArrayBuffer, captureMs: number): void;
  vad(channel: Channel, state: 'speech' | 'silence', atMs: number): void;
  level(levels: { 1: number; 2: number }): void;
  status(s: { channel: Channel; state: 'live' | 'error' | 'stopped'; message?: string }): void;
}
const bridge = (window as unknown as { interviewlyCapture: CaptureBridge }).interviewlyCapture;

let ctx: AudioContext | null = null;
let streams: MediaStream[] = [];
let paused = false;
const levels = { 1: 0, 2: 0 };
let levelTimer = 0;

async function addChannel(stream: MediaStream, channel: Channel) {
  const src = ctx!.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx!, 'pcm-tap');
  const vad = new Vad();
  const batcher = new FrameBatcher((pcm) => {
    const out = vad.push(pcm);
    levels[channel] = Math.max(levels[channel] * 0.6, Math.min(1, out.level * 6));
    if (paused) return;
    if (out.change) bridge.vad(channel, out.change, out.send[0]?.captureMs ?? 0);
    for (const f of out.send) bridge.frame(channel, f.pcm.buffer.slice(0) as ArrayBuffer, f.captureMs);
  });
  node.port.onmessage = (e: MessageEvent<Float32Array>) => batcher.push(floatToPcm16(e.data));
  src.connect(node);
  // Keep the graph running without playing anything back.
  const mute = ctx!.createGain();
  mute.gain.value = 0;
  node.connect(mute).connect(ctx!.destination);
  stream.getAudioTracks()[0]?.addEventListener('ended', () => bridge.status({ channel, state: 'error', message: channel === 1 ? 'System audio stopped.' : 'The microphone was disconnected.' }));
  bridge.status({ channel, state: 'live' });
}

async function start(micDeviceId: string | undefined, system: boolean) {
  await stop();
  ctx = new AudioContext({ sampleRate: 16_000, latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule('pcm-worklet.js');
  try {
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: micDeviceId ? { exact: micDeviceId } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false });
    streams.push(mic);
    await addChannel(mic, 2);
  } catch (e) {
    bridge.status({ channel: 2, state: 'error', message: `Microphone unavailable: ${(e as Error).message}` });
  }
  if (system) {
    try {
      // The main process answers this with loopback audio from the whole system; video is required by the API and dropped.
      const sys = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true });
      sys.getVideoTracks().forEach((t) => t.stop());
      if (!sys.getAudioTracks().length) throw new Error('no audio track');
      streams.push(sys);
      await addChannel(sys, 1);
    } catch (e) {
      bridge.status({ channel: 1, state: 'error', message: `System audio unavailable: ${(e as Error).message}` });
    }
  }
  levelTimer = window.setInterval(() => { bridge.level({ ...levels }); levels[1] *= 0.5; levels[2] *= 0.5; }, 100);
}

async function stop() {
  window.clearInterval(levelTimer);
  for (const s of streams) s.getTracks().forEach((t) => t.stop());
  streams = [];
  await ctx?.close().catch(() => undefined);
  ctx = null;
}

bridge.onCommand((c) => {
  if (c.type === 'start') void start(c.micDeviceId, c.system);
  else if (c.type === 'stop') void stop().then(() => { bridge.status({ channel: 1, state: 'stopped' }); bridge.status({ channel: 2, state: 'stopped' }); });
  else if (c.type === 'pause') paused = c.paused;
});
