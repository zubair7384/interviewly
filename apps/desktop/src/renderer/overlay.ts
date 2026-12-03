// Overlay: session set-up, live transcript and detected questions, audio levels, pause and end.
// Suggested answers stream into #answer once milestone 8 and 9 connect the AI service.
// Server text is always inserted with textContent, never as HTML.
import { $, bridge, prettyKey } from './bridge.js';
import { TextStreamer } from './stream-text.js';
import type { LocalSettings, SessionStateInfo } from '../shared/ipc';

const body = $('#body');
let stick = true;
body.addEventListener('scroll', () => { stick = body.scrollHeight - body.scrollTop - body.clientHeight < 24; });
const follow = () => { if (stick) body.scrollTop = body.scrollHeight; };
const answer = new TextStreamer($('#answer'), { structured: true, onFrame: follow });
const question = new TextStreamer($('#question'), { minCharsPerFrame: 2, catchUp: 0.25, onFrame: follow });
const heard = new TextStreamer($('#heard'), { minCharsPerFrame: 2, catchUp: 0.3 });
let session: SessionStateInfo = { state: 'idle', paused: false, sessionId: null };
let micWarning = '';
let currentAnswer: string | null = null;
function showLeft(seconds: number) {
  const m = Math.max(0, Math.floor(seconds / 60));
  $('#metric').textContent = m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min left` : `${m} min left`;
}

function applySettings(s: LocalSettings) { document.documentElement.style.setProperty('--fs', `${s.overlayFontSize}px`); }
function banner(msg: string) { const b = $('#banner'); b.hidden = !msg; b.textContent = msg; }
function setState(label: string, cls = '') { $('#state').textContent = label; $('#pulse').className = `pulse ${cls}`; }

async function refreshPrivacy() {
  const st = await bridge.privacy.status();
  const el = $('#privacy');
  el.className = 'privacy ' + (st.reliable ? 'ok' : st.protected ? 'warn' : '');
  el.textContent = st.reliable ? 'Hidden from sharing' : st.protected ? 'May be visible' : 'Visible when sharing';
  el.title = st.note;
}

function renderSession(s: SessionStateInfo) {
  session = s;
  const running = s.state === 'connecting' || s.state === 'live' || s.state === 'reconnecting';
  $('#setup').hidden = running;
  $('#live').hidden = !running;
  $<HTMLButtonElement>('#start').disabled = s.state === 'connecting';
  $('#pause').textContent = s.paused ? 'Resume' : 'Pause';
  if (s.state === 'connecting') setState('Connecting', 'think');
  else if (s.state === 'reconnecting') setState('Reconnecting', 'think');
  else if (s.state === 'live') setState(s.paused ? 'Paused' : 'Listening', s.paused ? '' : 'live');
  else setState('Ready');
  const err = $('#setup-error');
  err.hidden = !s.error;
  err.textContent = s.error ?? '';
}

function onEvent(m: { type: string; data: any }) {
  const d = m.data ?? {};
  switch (m.type) {
    case 'transcript.partial':
      if (d.speaker === 'INTERVIEWER') heard.set(d.text);
      break;
    case 'transcript.final':
      if (d.speaker === 'INTERVIEWER') { heard.set(d.text); heard.finish(); }
      break;
    case 'question.detected':
      question.reset(); question.push(d.text); question.finish();
      heard.reset();
      break;
    case 'answer.start':
      if (d.question && $('#question').textContent !== d.question) { question.reset(); question.push(d.question); question.finish(); }
      answer.reset(); stick = true; currentAnswer = d.answerId;
      $('#answer').classList.remove('stale');
      setState('Answering', 'live');
      $<HTMLButtonElement>('#shorter').disabled = true;
      break;
    case 'answer.delta':
      if (d.answerId === currentAnswer) answer.push(d.text);
      break;
    case 'answer.done': {
      if (d.answerId !== currentAnswer) break;
      answer.finish();
      $<HTMLButtonElement>('#shorter').disabled = false;
      const ms = d.fromQuestionEndMs ?? d.ttftMs;
      $('#metric').textContent = typeof ms === 'number' ? `First words ${(ms / 1000).toFixed(1)} s` : '';
      if (!session.paused) setState('Listening', 'live');
      break;
    }
    case 'answer.canceled':
      if (d.answerId === currentAnswer) { answer.finish(); $('#answer').classList.add('stale'); }
      break;
    case 'answer.error':
      answer.finish(); banner(d.message ?? 'Could not get a suggested answer.');
      if (!session.paused) setState('Listening', 'live');
      break;
    case 'question.retracted':
      question.reset();
      break;
    case 'stt.status':
      if (d.state === 'down') banner('The speech service is unavailable. Retrying…');
      else if (d.state === 'failover') banner('');
      else if (d.state === 'ok') banner(micWarning);
      break;
    case 'error':
      banner(d.message);
      break;
    case 'session.ready':
      if (typeof d.remainingSeconds === 'number') showLeft(d.remainingSeconds);
      break;
    case 'usage.update':
      showLeft(d.remainingSeconds);
      break;
    case 'usage.warning':
      showLeft(d.remainingSeconds);
      banner(`${Math.ceil(d.remainingSeconds / 60)} minutes of live time left.`);
      break;
    case 'usage.grace':
      banner(`Your hours have run out. This session can continue for ${Math.ceil(d.graceSeconds / 60)} more minutes.`);
      break;
    case 'session.ended':
      question.reset(); heard.reset(); answer.reset();
      banner(d.reason === 'QUOTA' ? 'The session ended because your hours ran out. Buy more on the website to continue.' : '');
      break;
  }
}

async function init() {
  const info = await bridge.appInfo();
  const keys = (await bridge.hotkeys.get()).keys;
  $('#hint').textContent = `${prettyKey(keys.ask, info.platform)} answer  ·  ${prettyKey(keys.shorter, info.platform)} shorter  ·  ${prettyKey(keys.toggle, info.platform)} hide`;
  $('#close').addEventListener('click', () => void bridge.overlay.close());
  applySettings(await bridge.settings.get());
  bridge.settings.onChange((s) => { applySettings(s); void refreshPrivacy(); });

  $('#setup').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await bridge.session.start({ company: $<HTMLInputElement>('#company').value.trim(), role: $<HTMLInputElement>('#role').value.trim(), recordingReminderAccepted: $<HTMLInputElement>('#reminder').checked });
    } catch { /* the error is shown through the session state */ }
  });
  $('#stop').addEventListener('click', () => void bridge.session.stop());
  $('#pause').addEventListener('click', () => void bridge.session.togglePause());
  $('#ask').addEventListener('click', () => { banner(''); void bridge.session.ask(); });
  $('#shorter').addEventListener('click', () => void bridge.session.restyle('shorter'));

  bridge.session.onState(renderSession);
  bridge.session.onEvent(onEvent);
  bridge.session.onLevels((l: Record<1 | 2, number>) => {
    for (const ch of [1, 2] as const) $(`#lvl-${ch}`).style.width = `${Math.round((l[ch] ?? 0) * 100)}%`;
  });
  bridge.session.onAudioStatus((s: { channel: 1 | 2; state: string; message?: string }) => {
    if (s.state !== 'error') return;
    if (s.channel === 2) micWarning = s.message ?? '';
    banner(s.message ?? '');
  });
  bridge.auth.onChange((s) => { if (!s.signedIn) void bridge.overlay.close(); });
  renderSession(await bridge.session.state());
  void refreshPrivacy();
}

void init();
