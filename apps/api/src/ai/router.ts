// Picks a model for each request from the ai_routes table and falls back down the list when a provider
// fails or sends no first token in time (decision record 7). Every attempt is logged to ai_requests
// with tokens, latency, time to first token and cost.
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AiPurpose, ModelTier } from '@prisma/client';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { AnthropicProvider } from './providers/anthropic';
import { FakeChatProvider } from './providers/fake';
import { OpenAiCompatibleProvider } from './providers/openai-compatible';
import { ProviderError, type ChatChunk, type ChatProvider, type ChatRequest } from './providers/types';

export interface Route {
  provider: string; model: string; maxTokens: number; firstTokenTimeoutMs: number;
  inputUsdPerM: number | null; cachedUsdPerM: number | null; outputUsdPerM: number | null;
}
export interface CallContext { userId?: string | null; sessionId?: string | null }
export interface StreamStart { route: Route; attempts: { provider: string; model: string; error: string }[] }
export type RoutedChunk = ChatChunk | { type: 'start'; info: StreamStart };

export class NoRouteError extends Error {}

const ROUTE_CACHE_MS = 30_000;
export const EMBEDDING_DIMENSIONS = 1536;

export function costUsd(r: Route, u: { inputTokens: number; cachedTokens: number; outputTokens: number }): number | null {
  if (r.inputUsdPerM === null || r.outputUsdPerM === null) return null;
  const cachedRate = r.cachedUsdPerM ?? r.inputUsdPerM;
  return ((u.inputTokens - u.cachedTokens) * r.inputUsdPerM + u.cachedTokens * cachedRate + u.outputTokens * r.outputUsdPerM) / 1_000_000;
}

@Injectable()
export class AiRouter {
  private readonly log = new Logger('AiRouter');
  /** Providers by name; tests may replace entries. */
  readonly providers = new Map<string, ChatProvider>();
  private cache = new Map<string, { at: number; routes: Route[] }>();

  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly db: PrismaService) {
    if (cfg.ANTHROPIC_API_KEY) this.providers.set('anthropic', new AnthropicProvider(cfg.ANTHROPIC_API_KEY));
    if (cfg.OPENAI_API_KEY) this.providers.set('openai', new OpenAiCompatibleProvider('openai', cfg.OPENAI_BASE_URL, cfg.OPENAI_API_KEY));
    if (cfg.GEMINI_API_KEY) this.providers.set('gemini', new OpenAiCompatibleProvider('gemini', cfg.GEMINI_BASE_URL, cfg.GEMINI_API_KEY));
    if (cfg.AI_FAKE === '1') {
      if (cfg.NODE_ENV === 'production') throw new Error('AI_FAKE cannot be used in production.');
      this.providers.set('fake', new FakeChatProvider());
    }
  }

  invalidate() { this.cache.clear(); }

  /** Enabled routes whose provider is configured, in priority order. With AI_FAKE=1 the fake model is the last resort. */
  async routes(purpose: AiPurpose, tier: ModelTier): Promise<Route[]> {
    const key = `${purpose}:${tier}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < ROUTE_CACHE_MS) return hit.routes;
    const rows = await this.db.aiRoute.findMany({ where: { purpose, tier, enabled: true }, orderBy: { priority: 'asc' } });
    const num = (d: unknown) => (d === null || d === undefined ? null : Number(d));
    const routes: Route[] = rows.filter((r) => this.providers.has(r.provider)).map((r) => ({
      provider: r.provider, model: r.model, maxTokens: r.maxTokens, firstTokenTimeoutMs: r.firstTokenTimeoutMs,
      inputUsdPerM: num(r.inputUsdPerM), cachedUsdPerM: num(r.cachedUsdPerM), outputUsdPerM: num(r.outputUsdPerM),
    }));
    if (this.providers.has('fake') && !routes.some((r) => r.provider === 'fake')) {
      routes.push({ provider: 'fake', model: 'fake', maxTokens: 600, firstTokenTimeoutMs: 3000, inputUsdPerM: 0, cachedUsdPerM: 0, outputUsdPerM: 0 });
    }
    this.cache.set(key, { at: Date.now(), routes });
    return routes;
  }

  /**
   * Streams from the first route that produces a first token in time. Yields a `start` chunk naming the
   * route, then text, then usage. After the first token the route is fixed: a later failure is thrown
   * to the caller, because part of the answer has already been shown.
   */
  async *stream(purpose: AiPurpose, tier: ModelTier, req: Omit<ChatRequest, 'model' | 'maxTokens'> & { maxTokens?: number }, ctx: CallContext = {}): AsyncIterable<RoutedChunk> {
    yield* this.streamOver(await this.routes(purpose, tier), purpose, tier, req, ctx);
  }

  private async *streamOver(routes: Route[], purpose: AiPurpose, tier: ModelTier, req: Omit<ChatRequest, 'model' | 'maxTokens'> & { maxTokens?: number }, ctx: CallContext): AsyncIterable<RoutedChunk> {
    if (!routes.length) throw new NoRouteError(`No model is configured for ${purpose}/${tier}.`);
    const attempts: StreamStart['attempts'] = [];
    for (const route of routes) {
      if (req.signal?.aborted) throw new ProviderError('canceled', false);
      const provider = this.providers.get(route.provider)!;
      const ac = new AbortController();
      const onAbort = () => ac.abort();
      req.signal?.addEventListener('abort', onAbort, { once: true });
      const started = Date.now();
      let ttft: number | null = null;
      let usage = { inputTokens: 0, cachedTokens: 0, outputTokens: 0 };
      const it = provider.stream({ ...req, model: route.model, maxTokens: req.maxTokens ?? route.maxTokens, signal: ac.signal })[Symbol.asyncIterator]();
      let timer: NodeJS.Timeout | undefined;
      try {
        // Wait for the first text (or the end) with a deadline.
        const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new ProviderError(`no first token within ${route.firstTokenTimeoutMs} ms`)), route.firstTokenTimeoutMs); });
        let first: IteratorResult<ChatChunk>;
        for (;;) {
          first = await Promise.race([it.next(), timeout]);
          if (first.done || first.value.type === 'text') break;
          if (first.value.type === 'usage') usage = first.value;
        }
        clearTimeout(timer);
        ttft = Date.now() - started;
        yield { type: 'start', info: { route, attempts } };
        if (!first.done) {
          yield first.value;
          for (;;) {
            const n = await it.next();
            if (n.done) break;
            if (n.value.type === 'usage') usage = n.value;
            yield n.value;
          }
        }
        yield { type: 'usage', ...usage };
        void this.record(purpose, route, ctx, usage, Date.now() - started, ttft, 'OK');
        return;
      } catch (e) {
        clearTimeout(timer);
        ac.abort();
        void it.return?.(undefined)?.catch?.(() => undefined);
        const err = e instanceof ProviderError ? e : new ProviderError((e as Error).message);
        const canceled = req.signal?.aborted;
        void this.record(purpose, route, ctx, usage, Date.now() - started, ttft, canceled ? 'CANCELED' : ttft === null ? 'FALLBACK' : 'ERROR');
        if (canceled || ttft !== null) throw err; // canceled by the caller, or failed after text was shown
        attempts.push({ provider: route.provider, model: route.model, error: err.message });
        this.log.warn(`${purpose}/${tier}: ${route.provider}/${route.model} failed (${err.message}); trying the next route`);
      } finally {
        req.signal?.removeEventListener('abort', onAbort);
      }
    }
    throw new ProviderError(`Every model route failed for ${purpose}/${tier}: ${attempts.map((a) => `${a.provider}: ${a.error}`).join('; ')}`, false);
  }

  /** Whole reply as text, with fallback. When `parse` throws, the next route is tried. */
  async complete<T = string>(purpose: AiPurpose, tier: ModelTier, req: Omit<ChatRequest, 'model' | 'maxTokens'> & { maxTokens?: number }, ctx: CallContext = {}, parse?: (text: string) => T): Promise<{ value: T; route: Route }> {
    const routes = await this.routes(purpose, tier);
    let lastError: Error | null = null;
    for (let skip = 0; skip < routes.length; skip++) {
      try {
        let text = '', route: Route | null = null;
        for await (const c of this.streamOver(routes.slice(skip), purpose, tier, req, ctx)) {
          if (c.type === 'start') route = c.info.route;
          else if (c.type === 'text') text += c.text;
        }
        return { value: parse ? parse(text) : (text as unknown as T), route: route! };
      } catch (e) {
        lastError = e as Error;
        if (req.signal?.aborted) throw e;
      }
    }
    throw lastError ?? new NoRouteError(`No model is configured for ${purpose}/${tier}.`);
  }

  /** Embeddings from the first configured embedding route. */
  async embed(texts: string[], ctx: CallContext = {}): Promise<{ vectors: number[][]; route: Route } | null> {
    const routes = await this.routes('EMBEDDING', 'FAST');
    for (const route of routes) {
      const p = this.providers.get(route.provider);
      if (!p?.embed) continue;
      const started = Date.now();
      try {
        const vectors = await p.embed(texts, route.model, EMBEDDING_DIMENSIONS, AbortSignal.timeout(route.firstTokenTimeoutMs));
        const tokens = Math.ceil(texts.join(' ').length / 4);
        void this.record('EMBEDDING', route, ctx, { inputTokens: tokens, cachedTokens: 0, outputTokens: 0 }, Date.now() - started, null, 'OK');
        return { vectors, route };
      } catch (e) {
        void this.record('EMBEDDING', route, ctx, { inputTokens: 0, cachedTokens: 0, outputTokens: 0 }, Date.now() - started, null, 'FALLBACK');
        this.log.warn(`embedding with ${route.provider}/${route.model} failed: ${(e as Error).message}`);
      }
    }
    return null;
  }

  private async record(purpose: AiPurpose, route: Route, ctx: CallContext, u: { inputTokens: number; cachedTokens: number; outputTokens: number }, latencyMs: number, ttftMs: number | null, status: 'OK' | 'ERROR' | 'CANCELED' | 'FALLBACK') {
    try {
      await this.db.aiRequest.create({ data: {
        userId: ctx.userId ?? null, sessionId: ctx.sessionId ?? null, purpose, provider: route.provider, model: route.model,
        inputTokens: u.inputTokens, cachedTokens: u.cachedTokens, outputTokens: u.outputTokens, latencyMs, ttftMs,
        costUsd: costUsd(route, u), status,
      } });
    } catch (e) {
      this.log.warn(`could not log AI request: ${(e as Error).message}`);
    }
  }
}
