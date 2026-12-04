import { Controller, Delete, Get, HttpCode, Inject, Injectable, Module, Res, UseGuards, type OnApplicationBootstrap, type OnApplicationShutdown, Logger } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { AuthModule } from '../auth/auth.module';
import { SessionsModule } from '../sessions/sessions.module';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { RedisLock } from '../platform/redis-lock';
import { PrivacyService } from './privacy.service';

@Controller('me')
@UseGuards(AuthGuard)
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  /** Everything we hold about the signed-in user, as a JSON file. */
  @Get('export') @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  async export(@CurrentUser() u: AuthUser, @Res() res: FastifyReply) {
    const data = await this.privacy.export(u.id);
    res.header('content-type', 'application/json; charset=utf-8')
      .header('content-disposition', `attachment; filename="interviewly-data-${new Date().toISOString().slice(0, 10)}.json"`)
      .send(JSON.stringify(data, null, 2));
  }

  /** Closes the account and deletes its content now (payments and the hour ledger are kept, anonymised, for accounting). */
  @Delete() @HttpCode(200)
  async remove(@CurrentUser() u: AuthUser) {
    await this.privacy.deleteAccount(u.id, u.id);
    return { status: 'deleted' };
  }
}

/** Hourly retention sweep, on one instance at a time when Redis is configured. Off in tests. */
@Injectable()
export class RetentionScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('Retention');
  private timer: NodeJS.Timeout | null = null;
  private lock: RedisLock | null = null;
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly privacy: PrivacyService) {}
  onApplicationBootstrap() {
    if (this.cfg.NODE_ENV === 'test' || process.env.BILLING_SCHEDULER === '0') return;
    this.lock = this.cfg.REDIS_URL ? new RedisLock(this.cfg.REDIS_URL) : null;
    const sweep = () => this.privacy.sweepRetention();
    const run = () => (this.lock ? this.lock.withLock('retention-sweep', 55 * 60_000, sweep) : sweep()).catch((e) => this.log.error(`retention sweep failed: ${(e as Error).message}`));
    this.timer = setInterval(run, 3_600_000);
    this.timer.unref();
  }
  async onApplicationShutdown() { if (this.timer) clearInterval(this.timer); await this.lock?.close(); }
}

@Module({ imports: [AuthModule, SessionsModule], controllers: [PrivacyController], providers: [PrivacyService, RetentionScheduler], exports: [PrivacyService] })
export class PrivacyModule {}
