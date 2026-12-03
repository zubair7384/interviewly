import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocumentsController } from '../documents/documents.controller';
import { DocumentsService } from '../documents/documents.service';
import { AnswerService } from './answer.service';
import { AiRouter } from './router';

@Module({
  imports: [AuthModule],
  controllers: [DocumentsController],
  providers: [AiRouter, DocumentsService, AnswerService],
  exports: [AiRouter, DocumentsService, AnswerService],
})
export class AiModule {}
