// Model adapters against local servers that implement each vendor's streaming protocol. Checks what is
// sent (prompt caching marker, thinking settings, refusal fallback, no sampling parameters) and how the
// stream is read. Real-service behaviour still needs API keys.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AnthropicProvider } from '../src/ai/providers/anthropic';
import { OpenAiCompatibleProvider } from '../src/ai/providers/openai-compatible';
import type { ChatChunk, ChatRequest } from '../src/ai/providers/types';

type Handler = (body: any, req: IncomingMessage, res: ServerResponse) => void;
async function mock(handler: Handler) {
  const seen: { body: any; headers: IncomingMessage['headers']; url: string }[] = [];
  const srv = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => { const body = raw ? JSON.parse(raw) : null; seen.push({ body, headers: req.headers, url: req.url ?? '' }); handler(body, req, res); });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, seen, close: () => new Promise<void>((r) => srv.close(() => r())) };
}
const sse = (res: ServerResponse, events: [string | null, unknown][]) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const [event, data] of events) res.write(`${event ? `event: ${event}\n` : ''}data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`);
  res.end();
};
async function run(it: AsyncIterable<ChatChunk>) { const out: ChatChunk[] = []; for await (const c of it) out.push(c); return out; }
const req = (model: string, extra: Partial<ChatRequest> = {}): ChatRequest => ({ model, system: 'STABLE RULES AND PROFILE', systemDynamic: 'per request', messages: [{ role: 'user', content: 'Why Postgres?' }], maxTokens: 300, ...extra });

function anthropicEvents(text: string[], stop = 'end_turn', model = 'claude-haiku-5-5'): [string, unknown][] {
  return [
    ['message_start', { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 20, cache_creation_input_tokens: 0, cache_read_input_tokens: 1200, output_tokens: 1 } } }],
    ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
    ...text.map((t): [string, unknown] => ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } }]),
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ['message_delta', { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 42 } }],
    ['message_stop', { type: 'message_stop' }],
  ];
}

describe('Anthropic', () => {
  test('Haiku: cached stable system prompt, thinking disabled at low effort, no sampling parameters; streams text and usage', async () => {
    const srv = await mock((_b, _q, res) => sse(res, anthropicEvents(['Because ', 'it fits.'])));
    const out = await run(new AnthropicProvider('sk-ant-test', srv.url).stream(req('claude-haiku-5-5')));
    await srv.close();
    const { body, headers, url } = srv.seen[0];
    expect(url).toMatch(/\/v1\/messages/);
    // SDK 1.10 sends the API key as a bearer token with API version 2026-10-21.
    expect(headers.authorization ?? headers['x-api-key']).toMatch(/sk-ant-test$/);
    expect(headers['anthropic-version']).toBeTruthy();
    expect(body).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 300, stream: true, thinking: { type: 'disabled' }, output_config: { effort: 'low' } });
    expect(body.system).toEqual([{ type: 'text', text: 'STABLE RULES AND PROFILE', cache_control: { type: 'ephemeral' } }, { type: 'text', text: 'per request' }]);
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('fallbacks');
    expect(out).toEqual([
      { type: 'text', text: 'Because ' }, { type: 'text', text: 'it fits.' },
      { type: 'usage', inputTokens: 1220, cachedTokens: 1200, outputTokens: 42 },
    ]);
  });

  test('Sonnet 5.5: thinking off with between_tools, server-side refusal fallback with its beta header', async () => {
    const srv = await mock((_b, _q, res) => sse(res, anthropicEvents(['ok'], 'end_turn', 'claude-sonnet-5-5')));
    await run(new AnthropicProvider('k', srv.url).stream(req('claude-sonnet-5-5')));
    await srv.close();
    const { body, headers } = srv.seen[0];
    expect(body).toMatchObject({ thinking: { type: 'between_tools' }, output_config: { effort: 'low' }, fallbacks: 'default' });
    expect(String(headers['anthropic-beta'])).toContain('server-side-fallback-2026-07-01');
    expect(body).not.toHaveProperty('betas');
  });

  test('a refusal that was not rescued is an error, so the router tries the next route', async () => {
    const srv = await mock((_b, _q, res) => sse(res, anthropicEvents([], 'refusal')));
    await expect(run(new AnthropicProvider('k', srv.url).stream(req('claude-haiku-5-5')))).rejects.toThrow('declined');
    await srv.close();
  });

  test('API errors become provider errors with retry hints, without SDK retries', async () => {
    const srv = await mock((_b, _q, res) => { res.writeHead(529, { 'content-type': 'application/json' }); res.end(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })); });
    await expect(run(new AnthropicProvider('k', srv.url).stream(req('claude-haiku-5-5')))).rejects.toMatchObject({ retryable: true, status: 529 });
    expect(srv.seen).toHaveLength(1);
    await srv.close();
  });
});

describe('OpenAI-compatible (OpenAI, Gemini, Groq, Cerebras)', () => {
  test('sends bearer auth and stream options, joins deltas, reads usage', async () => {
    const srv = await mock((_b, _q, res) => sse(res, [
      [null, { choices: [{ delta: { role: 'assistant' } }] }],
      [null, { choices: [{ delta: { content: 'Because ' } }] }],
      [null, { choices: [{ delta: { content: 'it fits.' } }] }],
      [null, { choices: [], usage: { prompt_tokens: 900, completion_tokens: 7, prompt_tokens_details: { cached_tokens: 800 } } }],
      [null, '[DONE]'],
    ]));
    const out = await run(new OpenAiCompatibleProvider('gemini', srv.url, 'g-key').stream(req('gemini-3.5-flash-lite', { json: true })));
    await srv.close();
    const { body, headers, url } = srv.seen[0];
    expect(url).toBe('/chat/completions');
    expect(headers.authorization).toBe('Bearer g-key');
    expect(body).toMatchObject({ model: 'gemini-3.5-flash-lite', max_tokens: 300, stream: true, stream_options: { include_usage: true }, response_format: { type: 'json_object' } });
    expect(body.messages.map((m: any) => m.role)).toEqual(['system', 'system', 'user']);
    expect(out).toEqual([{ type: 'text', text: 'Because ' }, { type: 'text', text: 'it fits.' }, { type: 'usage', inputTokens: 900, cachedTokens: 800, outputTokens: 7 }]);
  });

  test('HTTP errors carry status and whether retrying could help', async () => {
    const srv = await mock((_b, _q, res) => { res.writeHead(401); res.end('{"error":{"message":"bad key"}}'); });
    await expect(run(new OpenAiCompatibleProvider('openai', srv.url, 'x').stream(req('m')))).rejects.toMatchObject({ retryable: false, status: 401 });
    await srv.close();
  });

  test('embeddings request the configured dimensions and keep input order', async () => {
    const srv = await mock((body, _q, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ data: [{ index: 1, embedding: [0, 1] }, { index: 0, embedding: [1, 0] }] })); });
    const v = await new OpenAiCompatibleProvider('openai', srv.url, 'x').embed(['a', 'b'], 'text-embedding-3-small', 1536);
    await srv.close();
    expect(srv.seen[0].body).toEqual({ model: 'text-embedding-3-small', input: ['a', 'b'], dimensions: 1536 });
    expect(v).toEqual([[1, 0], [0, 1]]);
  });
});
