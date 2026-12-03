// Renderer: captures both audio channels at 16 kHz, streams frames to the relay, renders the live answer.
// Server text is always inserted with textContent, never as HTML.
import { CHANNEL, encodeAudioFrame, floatToPcm16, rms, envelope } from '../../shared/protocol.mjs';

const $ = (id) => document.getElementById(id);
const api = window.interviewly;
let ws = null, ctx = null, streams = [], startedAt = 0, timerId = null;
const seq = { [CHANNEL.SYSTEM]: 0, [CHANNEL.MIC]: 0 };
let answerText = '';

function setState(label, cls = '') { $('state').textContent = label; $('pulse').className = `pulse ${cls}`; }
function banner(msg) { const b = $('banner'); b.hidden = !msg; b.textContent = msg || ''; }

async function refreshPrivacy() {
  const s = await api.privacyStatus();
  const el = $('privacy');
  if (!s) return;
  if (s.protected && s.reliable) { el.textContent = 'Hidden from screen share'; el.className = 'privacy ok'; }
  else if (s.protected) { el.textContent = 'May be visible'; el.className = 'privacy warn'; }
  else { el.textContent = 'Visible in screen share'; el.className = 'privacy warn'; }
  el.title = s.note;
  return s;
}

function renderAnswer() {
  const box = $('answer');
  box.replaceChildren();
  const lines = answerText.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return;
  const h = document.createElement('p');
  h.className = 'headline';
  h.textContent = lines[0];
  box.append(h);
  const rest = lines.slice(1);
  if (rest.length) {
    const ul = document.createElement('ul');
    for (const l of rest) { const li = document.createElement('li'); li.textContent = l.replace(/^[-*•]\s*/, ''); ul.append(li); }
    box.append(ul);
  }
}

function send(type, data) { if (ws?.readyState === 1) ws.send(JSON.stringify(envelope(type, data))); }

function onMessage(raw) {
  let m; try { m = JSON.parse(raw); } catch { return; }
  const d = m.data || {};
  switch (m.type) {
    case 'session.ready': setState('Listening', 'live'); break;
    case 'transcript.partial': if (d.speaker === 'INTERVIEWER') $('partial').textContent = d.text; break;
    case 'transcript.final': if (d.speaker === 'INTERVIEWER') $('partial').textContent = ''; break;
    case 'question.detected': {
      const q = $('question'); q.replaceChildren();
      const s = document.createElement('strong'); s.textContent = d.text; q.append(s);
      setState('Thinking', 'think');
      break;
    }
    case 'question.retracted': answerText = ''; renderAnswer(); break;
    case 'answer.start': answerText = ''; renderAnswer(); break;
    case 'answer.delta': answerText += d.text; renderAnswer(); setState('Answering', 'live'); break;
    case 'answer.done':
    case 'answer.timing': {
      const t = d.metrics?.speechEndToFirstTokenMs ?? d.metrics?.finalToFirstTokenMs;
      if (t !== null && t !== undefined) $('metric').textContent = `First words ${(t / 1000).toFixed(2)} s`;
      setState('Listening', 'live');
      break;
    }
    case 'answer.error': banner(`Answer failed: ${d.message}`); setState('Listening', 'live'); break;
    case 'stt.status': if (d.state === 'error') banner(`Speech service: ${d.message}`); break;
    case 'error': banner(d.message); break;
    default: break;
  }
}

async function addChannel(stream, channel) {
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'pcm-capture', { processorOptions: { frameSamples: 320 } });
  node.port.onmessage = (e) => {
    const pcm = floatToPcm16(e.data);
    const level = Math.min(1, rms(pcm) * 6);
    $(`lvl-${channel}`).style.width = `${Math.round(level * 100)}%`;
    if (ws?.readyState === 1) {
      const n = seq[channel]++;
      ws.send(encodeAudioFrame({ channel, seq: n, captureMs: n * 20, pcm }));
    }
  };
  src.connect(node);
  // Keep the graph pulling without playing the audio back.
  const mute = ctx.createGain(); mute.gain.value = 0; node.connect(mute).connect(ctx.destination);
}

async function start() {
  banner('');
  const cfg = await api.config();
  ws = new WebSocket(cfg.relayUrl);
  ws.binaryType = 'arraybuffer';
  ws.onmessage = (e) => onMessage(e.data);
  ws.onclose = () => { setState('Disconnected'); };
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error(`Can't reach the relay at ${cfg.relayUrl}. Start it with "npm run relay".`)); });
  send('session.start', { clientVersion: `poc-${cfg.version}`, platform: cfg.platform, sttMode: 'CLOUD' });
  send('privacy.status', await api.privacyStatus());

  ctx = new AudioContext({ sampleRate: 16000 });
  await ctx.audioWorklet.addModule('pcm-worklet.js');

  const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  display.getVideoTracks().forEach((t) => t.stop());
  if (!display.getAudioTracks().length) {
    banner("Interviewly can't hear the interviewer. On a Mac, allow Interviewly under System Settings, Privacy and Security, Screen and System Audio Recording.");
  } else {
    await addChannel(new MediaStream(display.getAudioTracks()), CHANNEL.SYSTEM);
  }
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  await addChannel(mic, CHANNEL.MIC);
  streams = [display, mic];

  startedAt = Date.now();
  timerId = setInterval(() => {
    const s = Math.floor((Date.now() - startedAt) / 1000);
    $('timer').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }, 1000);
  $('start').textContent = 'End session';
  $('ask').disabled = false;
}

async function stop() {
  send('session.end', {});
  ws?.close(); ws = null;
  for (const s of streams) s.getTracks().forEach((t) => t.stop());
  streams = [];
  await ctx?.close(); ctx = null;
  clearInterval(timerId);
  setState('Ready');
  $('start').textContent = 'Start session';
  $('ask').disabled = true;
}

$('start').addEventListener('click', () => {
  const run = ws ? stop() : start();
  run.catch((e) => { banner(e.message || String(e)); void stop(); });
});
$('ask').addEventListener('click', () => send('answer.request', {}));
$('test').addEventListener('click', async () => {
  const r = await api.selfTest();
  if (!r?.ran) { banner(`Screen-share test didn't run: ${r?.reason ?? 'unknown'}`); return; }
  banner(r.visibleInCapture ? 'Test result: this window appeared in a screen capture. Other people may see it.' : '');
  $('privacy').textContent = r.visibleInCapture ? 'Visible in capture' : 'Hidden in capture test';
  $('privacy').className = `privacy ${r.visibleInCapture ? 'warn' : 'ok'}`;
});
api.onHotkey(() => send('answer.request', {}));

await refreshPrivacy();
api.ready({ protocolLoaded: typeof encodeAudioFrame === 'function', worklet: typeof AudioWorkletNode === 'function' });
