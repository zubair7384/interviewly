// Product and reliability events from the desktop app (milestone 14: crash-free sessions). The list of
// event names is closed and every property is a short string, number or boolean, so this endpoint cannot be
// used to send transcripts or other free text.
import { Body, Controller, HttpCode, Module, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { AuthModule } from '../auth/auth.module';
import { parse } from '../platform/errors';
import { PrismaService } from '../platform/prisma.service';

export const TELEMETRY_EVENTS = ['app.start', 'app.quit', 'app.crash', 'renderer.crash', 'child.crash', 'app.error', 'session.start', 'session.end', 'session.reconnect', 'audio.error', 'privacy.self_test'] as const;
const Prop = z.union([z.string().max(300), z.number().finite(), z.boolean(), z.null()]);
const Event = z.object({
  name: z.enum(TELEMETRY_EVENTS),
  at: z.string().datetime().optional(),
  sessionId: z.string().uuid().optional(),
  props: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/), Prop).refine((p) => Object.keys(p).length <= 20, 'Too many properties.').default({}),
});
const Batch = z.object({ events: z.array(Event).min(1).max(50) }).strict();

@Controller('telemetry')
@UseGuards(AuthGuard)
export class TelemetryController {
  constructor(private readonly db: PrismaService) {}

  @Post() @HttpCode(202) @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async ingest(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    const { events } = parse(Batch, body);
    const now = Date.now();
    await this.db.analyticsEvent.createMany({ data: events.map((e) => {
      // Client clocks drift; keep the client time only when it is within a day of ours.
      const at = e.at && Math.abs(new Date(e.at).getTime() - now) < 86_400_000 ? new Date(e.at) : new Date(now);
      return { userId: u.id, name: e.name, props: { ...e.props, ...(e.sessionId ? { sessionId: e.sessionId } : {}), ...(u.deviceId ? { deviceId: u.deviceId } : {}) }, createdAt: at };
    }) });
    return { accepted: events.length };
  }
}

@Module({ imports: [AuthModule], controllers: [TelemetryController] })
export class TelemetryModule {}
