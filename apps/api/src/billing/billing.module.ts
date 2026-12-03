import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { BillingController } from './billing.controller';
import { BillingService, PAYMENT_GATEWAY } from './billing.service';
import { BillingScheduler } from './billing.scheduler';
import { SafepayGateway } from './gateways/safepay';
import { SimulatedGateway } from './gateways/simulated';

@Global()
@Module({
  imports: [AuthModule],
  controllers: [BillingController],
  providers: [
    BillingService,
    BillingScheduler,
    {
      provide: PAYMENT_GATEWAY,
      inject: [APP_CONFIG],
      useFactory: (cfg: AppConfig) => {
        if (cfg.PAYMENT_PROVIDER === 'safepay') return new SafepayGateway();
        if (cfg.NODE_ENV === 'production') throw new Error('The simulated payment gateway cannot be used in production.');
        return new SimulatedGateway(cfg.SIMULATED_GATEWAY_SECRET, cfg.PUBLIC_API_URL ?? `http://${cfg.HOST}:${cfg.PORT}`);
      },
    },
  ],
  exports: [BillingService, PAYMENT_GATEWAY],
})
export class BillingModule {}
