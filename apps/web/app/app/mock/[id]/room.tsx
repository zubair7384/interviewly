'use client';
// The mock interview room: shows one question at a time (optionally read aloud by the browser), records the
// microphone at 16 kHz and streams it to the API's real-time socket as the candidate channel, and shows the
// transcript of the answer as it is recognised. The ticket for the socket is single use and lasts 60 seconds.
import { useEffect, useRef, useState } from 'react';
import { finishMock, mockTicket } from '@/app/actions';

type State = 'idle' | 'connecting' | 'live' | 'finishing' | 'error';
const FRAME = 640; // 40 ms at 16 kHz

function encodeFrame(seq: number, captureMs: number, pcm: Int16Array) {
  const out = new Uint8Array(14 + pcm.byteLength);
  const v = new DataView(out.buffer);
  v.setUint8(0, 1); v.setUint8(1, 2); // version 1, channel 2 (microphone)
  v.setUint32(2, seq >>> 0, false);
  v.setBigUint64(6, BigInt(Math.round(captureMs)), false);
  for (let i = 0; i < pcm.length; i++) v.setInt16(14 + i * 2, pcm[i], true);
  return out;
}

export function Room({ id, questions }: { id: string; questions: { text: string; type: string }[] }) {
  const [state, setState] = useState<State>('idle');
  const [index, setIndex] = useState(0);
  const [heard, setHeard] = useState<string[]>([]);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState('');
  const [level, setLevel] = useState(0);
  const ws = useRef<WebSocket | null>(null);
  const audio = useRef<{ ctx: AudioContext; stream: MediaStream } | null>(null);

  useEffect(() => () => { ws.current?.close(); audio.current?.stream.getTracks().forEach((t) => t.stop()); void audio.current?.ctx.close(); }, []);

  // Reading aloud is only on request: played through speakers while the microphone records, it could be
  // picked up as part of the answer.
  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-GB'; u.rate = 0.98;
    window.speechSynthesis.speak(u);
  };

  async function start() {
    setState('connecting'); setError('');
    // Created inside the click, before any await: Chrome keeps an AudioContext made outside a user
    // gesture suspended, and a suspended context never delivers audio.
    const ctx = new AudioContext({ sampleRate: 16_000 });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      await ctx.resume();
      await ctx.audioWorklet.addModule('/pcm-worklet.js');
      audio.current = { ctx, stream };
      const t = await mockTicket(id);
      const sock = new WebSocket(`${t.url}?ticket=${encodeURIComponent(t.ticket)}`);
      sock.binaryType = 'arraybuffer';
      ws.current = sock;
      sock.onopen = () => sock.send(JSON.stringify({ type: 'session.start', data: { clientVersion: 'web', platform: navigator.userAgent.includes('Mac') ? 'MACOS' : 'WINDOWS', sttMode: 'CLOUD' } }));
      sock.onmessage = (e) => {
        const m = JSON.parse(String(e.data));
        if (m.type === 'session.ready') { setState('live'); sock.send(JSON.stringify({ type: 'mock.question', data: { index: 0 } })); }
        if (m.type === 'transcript.partial' && m.data.speaker === 'CANDIDATE') setPartial(m.data.text);
        if (m.type === 'transcript.final' && m.data.speaker === 'CANDIDATE') { setHeard((h) => [...h, m.data.text]); setPartial(''); }
        if (m.type === 'error' && m.data.code !== 'NOT_AVAILABLE') setError(m.data.message);
      };
      sock.onclose = (e) => { if (e.code !== 1000) setState((s) => (s === 'finishing' ? s : 'error')); };
      // Microphone: 128-sample blocks from the worklet, batched into 40 ms frames.
      const src = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, 'pcm-tap');
      const buf = new Int16Array(FRAME);
      let fill = 0, seq = 0;
      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        let peak = 0;
        for (const s of e.data) {
          const c = Math.max(-1, Math.min(1, s));
          peak = Math.max(peak, Math.abs(c));
          buf[fill++] = c < 0 ? c * 32768 : c * 32767;
          if (fill === FRAME) {
            if (sock.readyState === WebSocket.OPEN) sock.send(encodeFrame(seq, seq * 40, buf));
            seq++; fill = 0;
          }
        }
        setLevel((l) => Math.max(peak, l * 0.85));
      };
      src.connect(node);
      const mute = ctx.createGain(); mute.gain.value = 0;
      node.connect(mute).connect(ctx.destination);
    } catch (e) {
      void ctx.close();
      setState('error');
      setError((e as Error).name === 'NotAllowedError' ? 'Allow microphone access in your browser to answer out loud.' : `Could not start: ${(e as Error).message}`);
    }
  }

  function next() {
    const i = index + 1;
    setIndex(i); setHeard([]); setPartial('');
    ws.current?.send(JSON.stringify({ type: 'mock.question', data: { index: i } }));
  }

  async function finish() {
    setState('finishing');
    ws.current?.close(1000);
    audio.current?.stream.getTracks().forEach((t) => t.stop());
    await finishMock(id);
  }

  const q = questions[index];
  const last = index === questions.length - 1;
  return (
    <section className="panel mock-room" aria-live="polite">
      <div className="panel-head"><h2 className="h3">Question {index + 1} of {questions.length}</h2><span className="tag tag-plain">{q.type.replace('_', ' ')}</span></div>
      <div className="panel-body form">
        <p className="mock-question">{q.text}</p>
        {state === 'idle' || state === 'error' ? (
          <div className="row gap-12">
            <button className="btn btn-primary btn-lg" type="button" onClick={start}>Start answering</button>
            <span className="small muted">Your browser will ask to use the microphone.</span>
          </div>
        ) : null}
        {state === 'connecting' ? <p className="muted">Connecting…</p> : null}
        {state === 'live' ? (
          <>
            <div className="meter-row" aria-label="Microphone level"><span className="small muted">Microphone</span><div className="bar"><b style={{ width: `${Math.round(Math.min(1, level * 2) * 100)}%` }} /></div></div>
            <div className="mock-heard" aria-label="What we heard">
              {heard.length || partial ? <p>{heard.join(' ')} <span className="muted">{partial}</span></p> : <p className="muted">Start speaking. What you say appears here.</p>}
            </div>
            <div className="row gap-12">
              <button className="btn btn-quiet" type="button" onClick={() => speak(q.text)}>Read the question aloud</button>
              {!last ? <button className="btn btn-primary" type="button" onClick={next}>Next question</button> : null}
              <button className={last ? 'btn btn-primary' : 'btn btn-text'} type="button" onClick={finish}>{last ? 'Finish and see my report' : 'Finish early'}</button>
            </div>
          </>
        ) : null}
        {state === 'finishing' ? <p className="muted">Scoring your answers…</p> : null}
        {error ? <div className="alert alert-error" role="alert"><span>{error}</span></div> : null}
      </div>
    </section>
  );
}
