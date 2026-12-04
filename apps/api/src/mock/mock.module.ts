import { Module, type OnModuleInit } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AiModule } from '../ai/ai.module';
import { SessionsModule } from '../sessions/sessions.module';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { MockController } from './mock.controller';
import { MockService } from './mock.service';

@Module({ imports: [AuthModule, AiModule, SessionsModule], controllers: [MockController], providers: [MockService] })
export class MockModule implements OnModuleInit {
  constructor(private readonly gateway: RealtimeGateway, private readonly mock: MockService) {}
  /** When a mock interview's socket session ends (by the user or a timeout), build its report. */
  onModuleInit() { this.gateway.onMockFinished = (id) => this.mock.startReport(id); }
}
