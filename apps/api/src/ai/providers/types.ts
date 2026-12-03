// Language model providers behind one interface (decision record 7). The router picks routes; providers
// only translate a request into one vendor's API and stream text back.

export interface ChatRequest {
  model: string;
  /** Instructions that stay the same across a session (cached where the provider supports it). */
  system: string;
  /** Instructions that change per request, sent after the cached part. */
  systemDynamic?: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  maxTokens: number;
  /** Ask for a JSON object; the caller still validates it. */
  json?: boolean;
  signal?: AbortSignal;
}

export type ChatChunk =
  | { type: 'text'; text: string }
  | { type: 'usage'; inputTokens: number; cachedTokens: number; outputTokens: number };

export interface ChatProvider {
  readonly name: string;
  stream(req: ChatRequest): AsyncIterable<ChatChunk>;
  embed?(texts: string[], model: string, dimensions: number, signal?: AbortSignal): Promise<number[][]>;
}

export class ProviderError extends Error {
  constructor(message: string, readonly retryable = true, readonly status?: number) { super(message); }
}
