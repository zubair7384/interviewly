// Speech-to-text providers behind one interface (decision record 5). Times are milliseconds of audio
// sent to that stream; FailoverSpeechStream maps them back to the client's capture clock.

export type SpeechEvent =
  | { kind: 'partial'; text: string; startMs: number; endMs: number }
  | { kind: 'final'; text: string; startMs: number; endMs: number }
  | { kind: 'error'; message: string };

export interface SpeechStream {
  send(pcm: Int16Array): void;
  end(): Promise<void>;
  onEvent(cb: (e: SpeechEvent) => void): void;
}

export interface SpeechOpenOptions { ref: string; language: string; channel: 1 | 2 }

export interface SpeechProvider {
  readonly name: string;
  open(opts: SpeechOpenOptions): Promise<SpeechStream>;
}

export class Emitter {
  private cbs: ((e: SpeechEvent) => void)[] = [];
  onEvent(cb: (e: SpeechEvent) => void) { this.cbs.push(cb); }
  protected emit(e: SpeechEvent) { for (const cb of this.cbs) cb(e); }
}

export const msOf = (samples: number, rate = 16_000) => (samples / rate) * 1000;
