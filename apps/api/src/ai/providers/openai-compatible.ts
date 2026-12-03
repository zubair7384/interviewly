// OpenAI-compatible chat completions with server-sent events. Used for OpenAI, Gemini (Google's
// OpenAI-compatible endpoint), Groq and Cerebras. Ported from the proof of concept (poc/relay/llm.ts).
import { ProviderError, type ChatChunk, type ChatProvider, type ChatRequest } from './types';

/** Splits an SSE byte stream into `data:` payloads. */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncIterable<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).replace(/\r$/, '');
        buf = buf.slice(i + 1);
        if (line.startsWith('data:')) yield line.slice(5).trim();
      }
    }
    if (buf.startsWith('data:')) yield buf.slice(5).trim();
  } finally {
    reader.releaseLock();
  }
}

export class OpenAiCompatibleProvider implements ChatProvider {
  constructor(readonly name: string, private readonly baseUrl: string, private readonly apiKey: string) {}

  async *stream(req: ChatRequest): AsyncIterable<ChatChunk> {
    const messages = [
      { role: 'system', content: req.system },
      ...(req.systemDynamic ? [{ role: 'system', content: req.systemDynamic }] : []),
      ...req.messages,
    ];
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model: req.model, messages, max_tokens: req.maxTokens, stream: true, stream_options: { include_usage: true },
        ...(req.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: req.signal,
    }).catch((e: Error) => { throw new ProviderError(`${this.name}: ${e.message}`); });
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '');
      throw new ProviderError(`${this.name} ${res.status}: ${text.slice(0, 200)}`, res.status === 429 || res.status >= 500, res.status);
    }
    for await (const data of sseData(res.body)) {
      if (data === '[DONE]') return;
      let j: any;
      try { j = JSON.parse(data); } catch { continue; }
      if (j.error) throw new ProviderError(`${this.name}: ${j.error.message ?? 'error'}`);
      const delta = j.choices?.[0]?.delta?.content;
      if (delta) yield { type: 'text', text: delta };
      if (j.usage) {
        yield { type: 'usage', inputTokens: j.usage.prompt_tokens ?? 0, cachedTokens: j.usage.prompt_tokens_details?.cached_tokens ?? 0, outputTokens: j.usage.completion_tokens ?? 0 };
      }
    }
  }

  async embed(texts: string[], model: string, dimensions: number, signal?: AbortSignal): Promise<number[][]> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/embeddings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model, input: texts, dimensions }),
      signal,
    });
    if (!res.ok) throw new ProviderError(`${this.name} embeddings ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status >= 500 || res.status === 429, res.status);
    const j: any = await res.json();
    return (j.data as { embedding: number[]; index: number }[]).sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }
}
