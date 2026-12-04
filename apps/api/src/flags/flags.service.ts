// Feature flags and limits that admins change without a release (plan section 12). Read through a short
// cache; unknown keys fall back to the defaults below.
import { Global, Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../platform/prisma.service';

export const FLAG_DEFAULTS = {
  /** Kill switch for all model calls in live sessions (spend protection, plan section 14). */
  'ai.answers_enabled': true,
  /** Automatic answers when a question is detected; manual "ask" still works when off. */
  'ai.auto_answer': true,
  /** New accounts can sign up. */
  'signup.open': true,
  /** Invite codes, comma-separated, that still allow a sign-up while signup.open is off (invite-only beta). */
  'signup.invite_codes': '',
  /** Message shown on the dashboard and in the desktop app, or empty. */
  'notice.banner': '',
} as const satisfies Record<string, boolean | string | number>;
export type FlagKey = keyof typeof FLAG_DEFAULTS;

@Injectable()
export class FlagsService {
  private cache: { at: number; values: Record<string, unknown> } | null = null;
  constructor(private readonly db: PrismaService) {}

  async all(): Promise<Record<FlagKey, unknown>> {
    if (this.cache && Date.now() - this.cache.at < 10_000) return this.cache.values as Record<FlagKey, unknown>;
    const rows = await this.db.featureFlag.findMany();
    const values = { ...FLAG_DEFAULTS, ...Object.fromEntries(rows.filter((r) => r.key in FLAG_DEFAULTS).map((r) => [r.key, r.value])) };
    this.cache = { at: Date.now(), values };
    return values as Record<FlagKey, unknown>;
  }

  async get<K extends FlagKey>(key: K): Promise<(typeof FLAG_DEFAULTS)[K]> { return (await this.all())[key] as (typeof FLAG_DEFAULTS)[K]; }

  async set(key: FlagKey, value: unknown, actorId: string) {
    const def = FLAG_DEFAULTS[key];
    if (typeof value !== typeof def) throw new Error(`${key} must be a ${typeof def}.`);
    await this.db.featureFlag.upsert({ where: { key }, create: { key, value: value as never, updatedBy: actorId }, update: { value: value as never, updatedBy: actorId } });
    this.cache = null;
  }
}

@Global()
@Module({ providers: [FlagsService], exports: [FlagsService] })
export class FlagsModule {}
