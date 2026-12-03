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
    // Browser tests read verification links from this file. Never in production (the real mailer is used there).
    const dir = process.env.DEV_MAIL_DIR;
    if (dir && process.env.NODE_ENV !== 'production') {
      const { appendFileSync, mkdirSync } = await import('node:fs');
      mkdirSync(dir, { recursive: true });
      appendFileSync(`${dir}/outbox.jsonl`, `${JSON.stringify({ to, subject, text, sentAt: new Date().toISOString() })}\n`);
    }
  }
}
