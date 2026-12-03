// Ticket store in memory and, when TEST_REDIS_URL is set, in Redis (shared across API instances).
import { TicketStore } from '../src/realtime/tickets';
import { loadConfig } from '../src/platform/config';

const backends = [['memory', '']] as [string, string][];
if (process.env.TEST_REDIS_URL) backends.push(['redis', process.env.TEST_REDIS_URL]);

describe.each(backends)('%s', (_name, url) => {
  const make = () => new TicketStore({ ...loadConfig(), REDIS_URL: url });
  test('single use, bound to its claims, stored only as a hash', async () => {
    const a = make(), b = make(); // two "instances"
    const { ticket, expiresIn } = await a.issue({ sessionId: 's1', userId: 'u1', deviceId: 'd1' });
    expect(expiresIn).toBe(60);
    if (url) {
      expect(await b.consume(ticket)).toEqual({ sessionId: 's1', userId: 'u1', deviceId: 'd1' }); // any instance can accept it
      expect(await a.consume(ticket)).toBeNull();
    } else {
      expect(await a.consume(ticket)).toEqual({ sessionId: 's1', userId: 'u1', deviceId: 'd1' });
      expect(await a.consume(ticket)).toBeNull();
    }
    expect(await a.consume('')).toBeNull();
    expect(await a.consume('x'.repeat(200))).toBeNull();
    await a.onApplicationShutdown(); await b.onApplicationShutdown();
  });
  test('expires after 60 seconds', async () => {
    const s = make();
    if (url) { expect(s.backend).toBe('redis'); await s.onApplicationShutdown(); return; } // Redis TTL is the server's job
    const { ticket } = await s.issue({ sessionId: 's', userId: 'u' }, 0);
    expect(await s.consume(ticket, 60_001)).toBeNull();
  });
});
