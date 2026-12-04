// Reliability events for the crash-free sessions measure (milestone 14). Electron-free so it can be tested.
// Events are queued in memory, sent in batches every 30 seconds and on quit, and dropped (not retried
// forever) when the user is signed out or offline. Only names and short properties are sent, never
// transcript text.
export type TelemetryEvent = { name: string; at: string; sessionId?: string; props: Record<string, string | number | boolean | null> };

export class Telemetry {
  private queue: TelemetryEvent[] = [];
  private timer: NodeJS.Timeout | null = null;
  private sending: Promise<void> | null = null;
  currentSessionId: string | null = null;
  sent = 0;

  constructor(private readonly o: {
    apiUrl: string;
    getToken: () => Promise<string | null>;
    base: Record<string, string>;
    fetch?: typeof fetch;
    intervalMs?: number;
    maxQueue?: number;
  }) {}

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.flush(), this.o.intervalMs ?? 30_000);
    this.timer.unref?.();
  }

  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  track(name: string, props: Record<string, unknown> = {}) {
    const clean: TelemetryEvent['props'] = { ...this.o.base };
    for (const [k, v] of Object.entries(props)) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(k)) continue;
      if (typeof v === 'string') clean[k] = v.slice(0, 300);
      else if (typeof v === 'number' && Number.isFinite(v)) clean[k] = v;
      else if (typeof v === 'boolean' || v === null) clean[k] = v;
    }
    this.queue.push({ name, at: new Date().toISOString(), ...(this.currentSessionId ? { sessionId: this.currentSessionId } : {}), props: Object.fromEntries(Object.entries(clean).slice(0, 20)) });
    const max = this.o.maxQueue ?? 500;
    if (this.queue.length > max) this.queue.splice(0, this.queue.length - max);
  }

  /** Sends what is queued; resolves when done. Concurrent calls share one send. */
  flush(): Promise<void> {
    if (this.sending) return this.sending;
    if (!this.queue.length) return Promise.resolve();
    this.sending = (async () => {
      try {
        const token = await this.o.getToken();
        if (!token) { this.queue = []; return; } // signed out: nothing to attribute the events to
        while (this.queue.length) {
          const batch = this.queue.slice(0, 50);
          const r = await (this.o.fetch ?? fetch)(`${this.o.apiUrl}/v1/telemetry`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ events: batch }) });
          if (r.status >= 500 || r.status === 429) break; // try again next interval
          this.queue.splice(0, batch.length); // accepted, or refused as invalid (do not resend)
          if (r.ok) this.sent += batch.length;
        }
      } catch {
        // Offline: keep the queue for the next interval.
      } finally {
        this.sending = null;
      }
    })();
    return this.sending;
  }

  get pending() { return this.queue.length; }
}
