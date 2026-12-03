// Language-model providers behind one streaming interface.
// OpenAICompatibleLlm speaks the Chat Completions streaming format used by OpenAI, Groq, Cerebras,
// DeepSeek and Google's OpenAI-compatible endpoint. Untested against live services until keys exist.

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

export interface LlmProvider {
  name: string;
  model: string;
  stream(messages: ChatMessage[], signal: AbortSignal, opts?: { maxTokens?: number }): AsyncIterable<string>;
}

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) { reject(new DOMException('aborted', 'AbortError')); return; }
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); }, { once: true });
});

/** Offline stand-in with a configurable time to first token. Writes a short, structured answer. */
export class FakeLlm implements LlmProvider {
  name = 'fake';
  model = 'fake-answerer';
  private ttftMs: number;
  private tokenMs: number;
  constructor(ttftMs: number, tokenMs: number) { this.ttftMs = ttftMs; this.tokenMs = tokenMs; }
  async *stream(messages: ChatMessage[], signal: AbortSignal) {
    const question = messages[messages.length - 1]?.content ?? '';
    if (/^Classify:/.test(question)) {
      await sleep(Math.round(this.ttftMs / 2), signal);
      yield /\?|tell|walk|describe|explain|how|why|what/i.test(question) ? 'yes' : 'no';
      return;
    }
    const text = fakeAnswer(question);
    await sleep(this.ttftMs, signal);
    for (const word of text.split(/(?<= )/)) {
      if (signal.aborted) return;
      yield word;
      await sleep(this.tokenMs, signal);
    }
  }
}

function fakeAnswer(prompt: string) {
  const q = (prompt.match(/Question: (.*)/)?.[1] ?? '').toLowerCase();
  if (/time you|incident|pressure/.test(q)) return 'During a sale, checkout failed for 18 minutes and I led the rollback and the fix.\n- S: Payment timeouts blocked about 30% of orders.\n- A: Rolled back, added a circuit breaker and a retry queue.\n- R: Every order recovered the same day; no repeat that quarter.';
  if (/postgres|migrat/.test(q)) return 'We moved to Postgres for transactions and simpler reporting, with no downtime.\n- Dual writes behind a flag, then a backfill with checksums.\n- Switched reads gradually and kept a rollback path for two weeks.';
  if (/react|performance/.test(q)) return 'I measure first, then fix the biggest cost.\n- React Profiler and Lighthouse on the slowest route.\n- Split the 400 KB chart bundle and memoised long lists.\n- Confirmed a 40% faster load with before-and-after numbers.';
  if (/salary/.test(q)) return 'I am looking for a range in line with senior frontend roles here.\n- Open to discussing the full package, including remote flexibility.';
  return 'Short answer built from your experience.\n- First supporting point.\n- Second supporting point.';
}

/** Parse Server-Sent Events text from a Chat Completions stream; returns content deltas and leftover text. */
export function parseSse(buffer: string): { deltas: string[]; rest: string; done: boolean } {
  const deltas: string[] = [];
  let done = false;
  const events = buffer.split(/\r?\n\r?\n/);
  const rest = events.pop() ?? '';
  for (const ev of events) {
    for (const line of ev.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') { done = true; continue; }
      try {
        const j = JSON.parse(payload);
        const d = j.choices?.[0]?.delta?.content;
        if (typeof d === 'string' && d) deltas.push(d);
      } catch { /* ignore keep-alive comments or partial JSON */ }
    }
  }
  return { deltas, rest, done };
}

export class OpenAICompatibleLlm implements LlmProvider {
  name = 'openai-compatible';
  private baseUrl: string;
  private apiKey: string;
  public model: string;
  constructor(baseUrl: string, apiKey: string, model: string) { this.baseUrl = baseUrl; this.apiKey = apiKey; this.model = model; }
  async *stream(messages: ChatMessage[], signal: AbortSignal, opts: { maxTokens?: number } = {}) {
    if (!this.apiKey) throw new Error('LLM_API_KEY is not set');
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, messages, stream: true, max_tokens: opts.maxTokens ?? 400 }),
      signal,
    });
    if (!res.ok || !res.body) throw new Error(`LLM request failed: ${res.status} ${await res.text().catch(() => '')}`.slice(0, 300));
    const decoder = new TextDecoder();
    let buf = '';
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      buf += decoder.decode(chunk, { stream: true });
      const { deltas, rest, done } = parseSse(buf);
      buf = rest;
      for (const d of deltas) yield d;
      if (done) return;
    }
  }
}

export function createLlm(cfg: { provider: string; baseUrl: string; apiKey: string; model: string; fakeTtftMs: number; fakeTokenMs: number }, model?: string): LlmProvider {
  if (cfg.provider === 'openai-compatible') return new OpenAICompatibleLlm(cfg.baseUrl, cfg.apiKey, model ?? cfg.model);
  return new FakeLlm(cfg.fakeTtftMs, cfg.fakeTokenMs);
}
