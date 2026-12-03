import { Injectable, Logger } from '@nestjs/common';

export interface OutgoingMail { to: string; subject: string; text: string; sentAt: Date }

export abstract class Mailer {
  abstract send(to: string, subject: string, text: string): Promise<void>;
}

/**
 * Development mailer: logs the message (with links) and keeps an in-memory outbox for tests.
 * Production uses a transactional provider (Resend or Amazon SES) behind the same interface.
 */
@Injectable()
export class DevMailer extends Mailer {
  private readonly log = new Logger('Mail');
  readonly outbox: OutgoingMail[] = [];
  async send(to: string, subject: string, text: string) {
    this.outbox.push({ to, subject, text, sentAt: new Date() });
    if (process.env.NODE_ENV !== 'test') this.log.log(`to ${to}: ${subject}\n${text}`);
  }
}
