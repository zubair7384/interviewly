// Overlay shell for milestone 6: window chrome, privacy badge, shortcuts and settings. Live audio,
// transcription and answers connect here in milestones 7 and 8.
import { $, bridge, prettyKey } from './bridge.js';
import { TextStreamer } from './stream-text.js';
import type { LocalSettings } from '../shared/ipc';

const answer = new TextStreamer($('#answer'), { structured: true, onFrame: () => { const b = $('#body'); b.scrollTop = b.scrollHeight; } });
let paused = false;

function applySettings(s: LocalSettings) { document.documentElement.style.setProperty('--fs', `${s.overlayFontSize}px`); }

async function refreshPrivacy() {
  const st = await bridge.privacy.status();
  const el = $('#privacy');
  el.className = 'privacy ' + (st.reliable ? 'ok' : st.protected ? 'warn' : '');
  el.textContent = st.reliable ? 'Hidden from sharing' : st.protected ? 'May be visible' : 'Visible when sharing';
  el.title = st.note;
}

async function init() {
  const info = await bridge.appInfo();
  const keys = (await bridge.hotkeys.get()).keys;
  $('#hint').textContent = `${prettyKey(keys.ask, info.platform)} answer  ·  ${prettyKey(keys.toggle, info.platform)} hide`;
  $('#close').addEventListener('click', () => void bridge.overlay.close());
  applySettings(await bridge.settings.get());
  bridge.settings.onChange((s) => { applySettings(s); void refreshPrivacy(); });

  bridge.hotkeys.onPress((action) => {
    if (action === 'pause') {
      paused = !paused;
      $('#state').textContent = paused ? 'Paused' : 'Ready';
      $('#pulse').className = 'pulse' + (paused ? '' : ' live');
    }
    if (action === 'ask') {
      // Placeholder until the realtime session lands (milestone 8): shows the streaming answer area works.
      $('#question').textContent = 'The live session is not connected yet.';
      answer.reset();
      answer.push('Start a session from the home screen once live answers are available.\n- Shortcuts, privacy and window settings already work.');
      answer.finish();
    }
  });

  bridge.auth.onChange((s) => { if (!s.signedIn) void bridge.overlay.close(); });
  void refreshPrivacy();
}

void init();
