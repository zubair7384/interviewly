import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PlatformModule } from './platform/platform.module';
import { ProblemFilter } from './platform/errors';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { SessionsModule } from './sessions/sessions.module';
import { AiModule } from './ai/ai.module';
import { BillingModule } from './billing/billing.module';
import { FlagsModule } from './flags/flags.service';
import { AdminModule } from './admin/admin.module';
import { ReleasesModule } from './releases/releases.controller';
import { MockModule } from './mock/mock.module';
import { TelemetryModule } from './telemetry/telemetry.controller';
import { PrivacyModule } from './privacy/privacy.module';
import { FeedbackModule } from './feedback/feedback.module';

@Module({
  imports: [
    // In-memory limits for one instance; the Redis store replaces this when the API runs on several hosts.
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }], skipIf: () => (process.env.NODE_ENV === 'test' && process.env.THROTTLE_IN_TEST !== '1') || (process.env.THROTTLE_DISABLED === '1' && process.env.NODE_ENV !== 'production') }),
    PlatformModule,
    AuthModule,
    UsersModule,
    FlagsModule,
    BillingModule,
    AiModule,
    SessionsModule,
    AdminModule,
    ReleasesModule,
    MockModule,
    TelemetryModule,
    PrivacyModule,
    FeedbackModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ProblemFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
