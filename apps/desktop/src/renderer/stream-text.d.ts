export class TextStreamer {
  constructor(container: HTMLElement, opts?: { structured?: boolean; minCharsPerFrame?: number; catchUp?: number; onFrame?: () => void });
  reset(): void;
  push(text: string): void;
  set(text: string): void;
  finish(): void;
}
