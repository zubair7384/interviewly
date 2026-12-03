import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SpeechService } from '../speech/speech.service';
import { RealtimeGateway, SessionRegistry } from '../realtime/realtime.gateway';
import { TicketStore } from '../realtime/tickets';
import { SessionsController } from './sessions.controller';

@Module({
  imports: [AuthModule],
  controllers: [SessionsController],
  providers: [SpeechService, TicketStore, SessionRegistry, RealtimeGateway],
  exports: [SpeechService, SessionRegistry],
})
export class SessionsModule {}
