// Offline model for development and tests: deterministic answers, configurable delays and faults.
import { createHash } from 'node:crypto';
import { ProviderError, type ChatChunk, type ChatProvider, type ChatRequest } from './types';

export interface FakeModelOptions {
  firstTokenMs?: number;
  tokenMs?: number;
  /** Throw before the first token. */
  failBeforeFirstToken?: boolean;
  /** Never send a first token (a hung provider). */
  hang?: boolean;
  /** Fixed reply; by default the reply depends on the request. */
  reply?: string | ((req: ChatRequest) => string);
}

export function fakeReply(req: ChatRequest): string {
  const last = req.messages.at(-1)?.content ?? '';
  if (req.json) {
    if (/classify/i.test(req.system)) return JSON.stringify({ isQuestion: /\b(you|your)\b/i.test(last), type: 'other' });
    if (/question writer/i.test(req.system)) {
      const n = Number(/Write (\d+) questions/.exec(last)?.[1] ?? 3);
      const pool = ['Tell me about yourself and what you are looking for.', 'Tell me about a time you handled a production incident under pressure.', 'How would you improve the performance of a slow page?', 'Describe a disagreement with a teammate and how you resolved it.', 'How would you design a rate limiter for a public API?', 'What would you do in your first month in this role?', 'Tell me about a project you are proud of.', 'How do you decide what to test?'];
      return JSON.stringify({ questions: pool.slice(0, n).map((text, i) => ({ text, type: i === 0 ? 'introduction' : i === 4 ? 'system_design' : i % 2 ? 'behavioral' : 'technical' })) });
    }
    if (/interview coach/i.test(req.system)) {
      const answer = last.split('(transcript): ')[1]?.split('\n\n')[0] ?? '';
      const words = answer.split(/\s+/).filter(Boolean).length;
      const s = words > 12 ? 4 : words > 5 ? 3 : 2;
      return JSON.stringify({ relevance: s, structure: Math.max(1, s - 1), specificity: Math.max(1, s - 1), clarity: s, strengths: ['Answered the question directly'], gaps: ['Add a number that shows the result', 'Say what you did yourself'], improvedAnswer: 'I would start by measuring where the time goes, then fix the slowest step first and confirm the gain with real numbers.' });
    }
    return JSON.stringify({ name: 'Unknown', headline: '', skills: [], experience: [], projects: [], education: [] });
  }
  return 'I would start from what the business needed and what I measured.\n- At my last job I owned the incident review and cut repeat outages.\n- I wrote the runbook the on-call team still uses.\n- The result was fewer pages and faster recovery.';
}

export class FakeChatProvider implements ChatProvider {
  calls = 0;
  constructor(readonly name = 'fake', public options: FakeModelOptions = {}) {}

  async *stream(req: ChatRequest): AsyncIterable<ChatChunk> {
    this.calls++;
    const o = this.options;
    const wait = (ms: number) => new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, ms);
      req.signal?.addEventListener('abort', () => { clearTimeout(t); reject(new ProviderError('fake: canceled', false)); }, { once: true });
    });
    if (o.hang) { await wait(3_600_000); return; }
    await wait(o.firstTokenMs ?? 30);
    if (o.failBeforeFirstToken) throw new ProviderError(`${this.name}: simulated outage`, true, 503);
    const text = typeof o.reply === 'function' ? o.reply(req) : o.reply ?? fakeReply(req);
    const parts = text.match(/\S+\s*/g) ?? [];
    for (let i = 0; i < parts.length; i++) {
      if (i && o.tokenMs) await wait(o.tokenMs);
      yield { type: 'text', text: parts[i] };
    }
    const inputTokens = Math.ceil((req.system.length + (req.systemDynamic?.length ?? 0) + req.messages.reduce((a, m) => a + m.content.length, 0)) / 4);
    yield { type: 'usage', inputTokens, cachedTokens: 0, outputTokens: Math.ceil(text.length / 4) };
  }

  /** Deterministic pseudo-embeddings: similar word sets give similar vectors. */
  async embed(texts: string[], _model: string, dimensions: number): Promise<number[][]> {
    return texts.map((t) => {
      const v = new Array(dimensions).fill(0);
      for (const w of t.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
        const h = createHash('sha256').update(w).digest();
        for (let k = 0; k < 4; k++) v[h.readUInt16BE(k * 2) % dimensions] += 1;
      }
      const n = Math.hypot(...v) || 1;
      return v.map((x) => x / n);
    });
  }
}
