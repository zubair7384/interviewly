// Runs the billing sweeper hourly: writes off expired hours, grants monthly allowances on yearly plans,
// ends canceled and lapsed plans. Off in tests (they call sweep() with their own clock). With several API
// instances the sweeper is idempotent, so overlapping runs are harmless; milestone 15 moves it to a BullMQ
// repeatable job so only one instance runs it.
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { BillingService } from './billing.service';

@Injectable()
export class BillingScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('BillingScheduler');
  private timer: NodeJS.Timeout | null = null;
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly billing: BillingService) {}
  onApplicationBootstrap() {
    if (this.cfg.NODE_ENV === 'test' || process.env.BILLING_SCHEDULER === '0') return;
    const run = () => this.billing.sweep().catch((e) => this.log.error(`sweep failed: ${(e as Error).message}`));
    this.timer = setInterval(run, 3_600_000);
    this.timer.unref();
    setTimeout(run, 30_000).unref();
  }
  onApplicationShutdown() { if (this.timer) clearInterval(this.timer); }
}
