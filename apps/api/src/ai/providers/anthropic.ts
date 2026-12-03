// Anthropic Messages API through the official SDK, streaming.
// - The stable system prompt (profile, job, rules) is marked for prompt caching; per-request
//   instructions follow it uncached, so the cached prefix stays byte-identical across a session.
// - Answers must start fast, so extended thinking is kept off where the model allows it: Haiku 5.5
//   accepts `disabled` at effort high or below; Sonnet 5.5 rejects `disabled` and uses `between_tools`
//   (no thinking outside tool use) at effort high or below. Other models run at low effort.
// - Sampling parameters are not sent (current models reject non-default values).
// - Sonnet 5.5 requests opt into server-side refusal fallback ("default" routing). A refusal that is
//   not rescued ends with stop_reason "refusal" and is reported as a provider error, so the router
//   tries the next route.
import Anthropic from '@anthropic-ai/sdk';
import { ProviderError, type ChatChunk, type ChatProvider, type ChatRequest } from './types';

const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

function thinkingFor(model: string): Record<string, unknown> {
  if (model.startsWith('claude-haiku-5-5')) return { thinking: { type: 'disabled' }, output_config: { effort: 'low' } };
  if (model.startsWith('claude-sonnet-5-5')) return { thinking: { type: 'between_tools' }, output_config: { effort: 'low' } };
  return { output_config: { effort: 'low' } };
}

export class AnthropicProvider implements ChatProvider {
  readonly name = 'anthropic';
  private readonly client: Anthropic;

  constructor(apiKey: string, baseURL?: string) {
    // Retries are the router's job (it moves to the next route), so the SDK does not retry.
    this.client = new Anthropic({ apiKey, baseURL, maxRetries: 0, timeout: 60_000 });
  }

  async *stream(req: ChatRequest): AsyncIterable<ChatChunk> {
    const system: Anthropic.Beta.BetaTextBlockParam[] = [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }];
    if (req.systemDynamic) system.push({ type: 'text', text: req.systemDynamic });
    if (req.json) system.push({ type: 'text', text: 'Reply with one JSON object and nothing else.' });
    const sonnet = req.model.startsWith('claude-sonnet-5-5');
    const params = {
      model: req.model,
      max_tokens: req.maxTokens,
      system,
      messages: req.messages,
      ...thinkingFor(req.model),
      ...(sonnet ? { betas: [FALLBACK_BETA], fallbacks: 'default' } : {}),
    } as unknown as Anthropic.Beta.Messages.MessageCreateParamsStreaming;

    let stream: ReturnType<Anthropic['beta']['messages']['stream']>;
    try {
      stream = this.client.beta.messages.stream(params, { signal: req.signal });
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield { type: 'text', text: event.delta.text };
      }
    } catch (e) {
      throw toProviderError(e);
    }
    const final = await stream.finalMessage().catch((e: unknown) => { throw toProviderError(e); });
    const u = final.usage;
    yield { type: 'usage', inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), cachedTokens: u.cache_read_input_tokens ?? 0, outputTokens: u.output_tokens ?? 0 };
    if (final.stop_reason === 'refusal') throw new ProviderError('anthropic: the model declined this request', true);
  }
}

function toProviderError(e: unknown): ProviderError {
  if (e instanceof ProviderError) return e;
  if (e instanceof Anthropic.RateLimitError) return new ProviderError('anthropic: rate limited', true, 429);
  if (e instanceof Anthropic.AuthenticationError) return new ProviderError('anthropic: API key rejected', false, 401);
  if (e instanceof Anthropic.BadRequestError) return new ProviderError(`anthropic: bad request (${e.message.slice(0, 200)})`, false, 400);
  if (e instanceof Anthropic.APIError) return new ProviderError(`anthropic ${e.status ?? ''}: ${e.message.slice(0, 200)}`, (e.status ?? 500) >= 500, e.status ?? undefined);
  if (e instanceof Anthropic.APIUserAbortError) return new ProviderError('anthropic: canceled', false);
  return new ProviderError(`anthropic: ${(e as Error).message}`);
}
