// Runs the billing sweeper hourly: writes off expired hours, grants monthly allowances on yearly plans,
// ends canceled and lapsed plans. Off in tests (they call sweep() with their own clock). With REDIS_URL set,
// a Redis lock makes sure only one API instance sweeps at a time (the sweep is idempotent anyway).
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { BillingService } from './billing.service';
import { RedisLock } from '../platform/redis-lock';

@Injectable()
export class BillingScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('BillingScheduler');
  private timer: NodeJS.Timeout | null = null;
  private lock: RedisLock | null = null;
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly billing: BillingService) {}
  onApplicationBootstrap() {
    if (this.cfg.NODE_ENV === 'test' || process.env.BILLING_SCHEDULER === '0') return;
    this.lock = this.cfg.REDIS_URL ? new RedisLock(this.cfg.REDIS_URL) : null;
    const sweep = () => this.billing.sweep();
    const run = () => (this.lock ? this.lock.withLock('billing-sweep', 55 * 60_000, sweep) : sweep()).catch((e) => this.log.error(`sweep failed: ${(e as Error).message}`));
    this.timer = setInterval(run, 3_600_000);
    this.timer.unref();
    setTimeout(run, 30_000).unref();
  }
  async onApplicationShutdown() { if (this.timer) clearInterval(this.timer); await this.lock?.close(); }
}
