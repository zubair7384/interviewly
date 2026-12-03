import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, loadConfig } from './config';
import { PrismaService } from './prisma.service';
import { AuditService } from './audit.service';
import { DevMailer, Mailer } from './mailer';
import { HealthController } from './health.controller';

@Global()
@Module({
  controllers: [HealthController],
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig() },
    PrismaService,
    AuditService,
    DevMailer,
    { provide: Mailer, useExisting: DevMailer },
  ],
  exports: [APP_CONFIG, PrismaService, AuditService, Mailer, DevMailer],
})
export class PlatformModule {}
