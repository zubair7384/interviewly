import { $, bridge, prettyKey, type HotkeyResult, type UpdateState } from './bridge.js';
import type { AuthState, FeedbackInput, HotkeyAction, Hotkeys } from '../shared/ipc';

const LABELS: Record<HotkeyAction, string> = { ask: 'Answer now', shorter: 'Make the answer shorter', toggle: 'Show or hide the assistant', pause: 'Pause or resume listening' };
let platform = 'darwin';
let current: 'signin' | 'home' | 'settings' = 'signin';
let auth: AuthState = { signedIn: false };

function show(view: typeof current) {
  if (!auth.signedIn && view !== 'signin') view = 'signin';
  current = view;
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((s) => (s.hidden = s.dataset.view !== view));
  document.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => (b.dataset.go === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $('.rail nav').toggleAttribute('hidden', !auth.signedIn);
}

function renderAuth(s: AuthState) {
  auth = s;
  $('#signin').toggleAttribute('disabled', Boolean(s.pending));
  $('#signin-status').textContent = s.pending ? 'Waiting for you to finish in the browser…' : '';
  const err = $('#signin-error');
  err.hidden = !s.error;
  err.textContent = s.error ?? '';
  if (s.signedIn) $('#hello').textContent = s.name ? `Welcome back, ${s.name.split(' ')[0]}` : 'Welcome back';
  show(s.signedIn ? (current === 'signin' ? 'home' : current) : 'signin');
}

async function refreshPrivacy() {
  const st = await bridge.privacy.status();
  const chip = $('#privacy-chip');
  const opened = st.protected || st.method !== 'NONE';
  chip.className = 'chip ' + (st.reliable ? 'ok' : st.protected ? 'warn' : '');
  chip.textContent = st.reliable ? 'Hidden' : st.protected ? 'May be visible' : 'Off';
  $('#privacy-note').textContent = opened ? st.note : 'Open the assistant to check how well it is hidden on this computer.';
}

// ------------------------------------------------------------ shortcuts editor
function toAccelerator(e: KeyboardEvent) {
  const mods: string[] = [];
  if (e.metaKey) mods.push('Command');
  if (e.ctrlKey) mods.push('Control');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  const k = e.key;
  if (['Meta', 'Control', 'Alt', 'Shift'].includes(k)) return null;
  const key = k === 'Enter' ? 'Return' : k === ' ' ? 'Space' : k.startsWith('Arrow') ? k.slice(5) : k.length === 1 ? k.toUpperCase() : /^F\d+$/.test(k) ? k : null;
  return key && mods.length ? [...mods, key].join('+') : null;
}

function renderKeys(keys: Hotkeys, results: HotkeyResult[] = []) {
  const list = $('#key-list');
  list.replaceChildren();
  for (const action of Object.keys(LABELS) as HotkeyAction[]) {
    const row = document.createElement('div');
    row.className = 'key-row';
    const label = document.createElement('span');
    label.textContent = LABELS[action];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kbd';
    btn.textContent = prettyKey(keys[action], platform);
    btn.setAttribute('aria-label', `${LABELS[action]}: ${keys[action]}. Press to change.`);
    btn.addEventListener('click', () => {
      btn.textContent = 'Press keys…';
      btn.classList.add('recording');
      const onKey = async (e: KeyboardEvent) => {
        e.preventDefault();
        if (e.key === 'Escape') { cleanup(); renderKeys(keys); return; }
        const acc = toAccelerator(e);
        if (!acc) return;
        cleanup();
        const res = await bridge.hotkeys.set({ ...keys, [action]: acc });
        renderKeys(res.keys, res.results);
      };
      const cleanup = () => window.removeEventListener('keydown', onKey, true);
      window.addEventListener('keydown', onKey, true);
    });
    row.append(label, btn);
    list.append(row);
  }
  const bad = results.find((r) => !r.ok);
  const err = $('#key-error');
  err.hidden = !bad;
  err.textContent = bad ? `${prettyKey(bad.accelerator, platform)} was not saved. ${bad.reason ?? ''}` : '';
}

// ------------------------------------------------------------ start
async function init() {
  const info = await bridge.appInfo();
  platform = info.platform;
  $('#version').textContent = `Version ${info.version}`;

  document.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go as typeof current)));
  $('#signin').addEventListener('click', () => void bridge.auth.signIn());
  $('#signout').addEventListener('click', () => void bridge.auth.signOut());
  $('#open-overlay').addEventListener('click', async () => { await bridge.overlay.open(); setTimeout(refreshPrivacy, 300); });
  $('#self-test').addEventListener('click', async () => {
    const out = $('#self-test-result');
    out.textContent = 'Capturing the screen…';
    const r = await bridge.privacy.selfTest();
    out.textContent = !r.ran ? r.reason : r.visibleInCapture ? 'The assistant showed up in the capture. Others may see it when you share your whole screen.' : 'The assistant did not show up in the capture.';
    void refreshPrivacy();
  });

  const s = await bridge.settings.get();
  const hide = $<HTMLInputElement>('#hide-share'), op = $<HTMLInputElement>('#opacity'), font = $<HTMLInputElement>('#font');
  hide.checked = s.hideFromScreenShare; op.value = String(s.overlayOpacity); font.value = String(s.overlayFontSize);
  const outs = () => { $('#opacity-out').textContent = `${Math.round(Number(op.value) * 100)}%`; $('#font-out').textContent = `${font.value}px`; };
  outs();
  hide.addEventListener('change', async () => { await bridge.privacy.set(hide.checked); void refreshPrivacy(); });
  op.addEventListener('input', () => { outs(); void bridge.settings.set({ overlayOpacity: Number(op.value) }); });
  font.addEventListener('input', () => { outs(); void bridge.settings.set({ overlayFontSize: Number(font.value) }); });

  const k = await bridge.hotkeys.get();
  renderKeys(k.keys);
  $('#keys-reset').addEventListener('click', async () => {
    const mod = platform === 'darwin' ? 'Command' : 'Control';
    const res = await bridge.hotkeys.set({ ask: `${mod}+Return`, shorter: `${mod}+Shift+S`, toggle: `${mod}+Shift+H`, pause: `${mod}+Shift+P` });
    renderKeys(res.keys, res.results);
  });

  const showUpdate = (u: UpdateState) => {
    const el = $('#update');
    el.hidden = !(u.status === 'ready' || u.required);
    el.classList.toggle('required', Boolean(u.required));
    $('#update-text').textContent = u.message ?? (u.required ? 'This version is no longer supported. The update is downloading.' : '');
    $('#update-install').hidden = u.status !== 'ready';
  };
  showUpdate(await bridge.updates.state());
  bridge.updates.onChange(showUpdate);
  $('#update-install').addEventListener('click', () => void bridge.updates.install());

  // Beta feedback (milestone 17).
  let rating = 0;
  const stars = [...document.querySelectorAll<HTMLButtonElement>('.star')];
  stars.forEach((b) => b.addEventListener('click', () => {
    rating = Number(b.dataset.rating);
    stars.forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  }));
  $('#feedback').addEventListener('submit', async (e) => {
    e.preventDefault();
    const status = $('#fb-status'), send = $<HTMLButtonElement>('#fb-send'), msg = $<HTMLTextAreaElement>('#fb-message');
    send.disabled = true; status.textContent = 'Sending…';
    const r = await bridge.feedback.send({ rating: rating || undefined, category: $<HTMLSelectElement>('#fb-category').value as FeedbackInput['category'], message: msg.value || undefined });
    send.disabled = false;
    status.textContent = r.ok ? 'Thank you. We read every message.' : (r.error ?? 'Could not send feedback.');
    if (r.ok) { msg.value = ''; rating = 0; stars.forEach((x) => x.setAttribute('aria-checked', 'false')); }
  });

  bridge.auth.onChange(renderAuth);
  renderAuth(await bridge.auth.state());
  void refreshPrivacy();
}

void init();
