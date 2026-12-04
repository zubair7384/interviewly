// Personal data rights and retention (plan section 13; milestone 16: data export and deletion verified).
// - Export: everything we hold about a user, decrypted, in one JSON document.
// - Deletion: content is removed at once (resumes, job descriptions, transcripts, answers, reports, custom
//   instructions, feedback messages, two-factor secret, devices, tokens); the account row is anonymised so the email can be
//   used again. Payments, subscriptions, the hour ledger and the audit log are kept, attached to the
//   anonymised account, because accounting and dispute handling need them.
// - Retention: transcripts, answers and reports are removed once a session is older than the user's
//   retention setting (0, 7, 30 or 90 days; 30 by default).
import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { AuditService } from '../platform/audit.service';
import { decrypt, sha256 } from '../platform/crypto';
import { notFound } from '../platform/errors';
import { openJson } from '../documents/documents.service';
import { SessionRegistry } from '../realtime/realtime.gateway';
import { BillingService } from '../billing/billing.service';

@Injectable()
export class PrivacyService {
  private readonly log = new Logger('Privacy');
  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly db: PrismaService,
    private readonly audit: AuditService,
    private readonly registry: SessionRegistry,
    private readonly billing: BillingService,
  ) {}

  private dec(b: Uint8Array | null | undefined) { return b ? decrypt(b, this.cfg.dataKey) : null; }

  async export(userId: string) {
    const u = await this.db.user.findUnique({ where: { id: userId }, include: { settings: true, devices: true } });
    if (!u || u.status === 'DELETED') throw notFound('User');
    const [docs, sessions, payments, subs, ledger, consents, feedback] = await Promise.all([
      this.db.document.findMany({ where: { userId, deletedAt: null } }),
      this.db.interviewSession.findMany({ where: { userId }, include: { utterances: { orderBy: { seq: 'asc' } }, answers: { orderBy: { createdAt: 'asc' } }, report: true }, orderBy: { createdAt: 'asc' } }),
      this.db.payment.findMany({ where: { userId }, include: { plan: true }, orderBy: { createdAt: 'asc' } }),
      this.db.subscription.findMany({ where: { userId }, include: { plan: true } }),
      this.db.minuteLedger.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.db.consentRecord.findMany({ where: { userId }, orderBy: { acceptedAt: 'asc' } }),
      this.db.feedback.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    ]);
    await this.audit.record('privacy.exported', { actorId: userId, targetType: 'user', targetId: userId });
    const key = this.cfg.dataKey;
    return {
      exportedAt: new Date().toISOString(),
      account: { id: u.id, email: u.email, name: u.name, country: u.country, locale: u.locale, emailVerifiedAt: u.emailVerifiedAt, twoFactorEnabled: Boolean(u.mfaSecretEnc), createdAt: u.createdAt },
      settings: u.settings ? { answerStyle: u.settings.answerStyle, answerLanguage: u.settings.answerLanguage, customInstructions: this.dec(u.settings.customInstructionsEnc), retentionDays: u.settings.retentionDays, hideFromScreenShare: u.settings.hideFromScreenShare } : null,
      devices: u.devices.map((d) => ({ label: d.label, platform: d.platform, appVersion: d.appVersion, lastSeenAt: d.lastSeenAt, revokedAt: d.revokedAt })),
      documents: docs.map((d) => ({ kind: d.kind, title: d.title, status: d.status, createdAt: d.createdAt, text: this.dec(d.textEnc), summary: openJson(d.summary, key) })),
      sessions: sessions.map((s) => ({
        id: s.id, mode: s.mode, company: s.company, role: s.role, status: s.status, startedAt: s.startedAt, endedAt: s.endedAt, billableSeconds: s.billableSeconds,
        transcript: s.utterances.map((x) => ({ seq: x.seq, speaker: x.speaker, text: this.dec(x.textEnc), startedMs: x.startedMs })),
        answers: s.answers.map((a) => ({ status: a.status, model: a.model, text: this.dec(a.textEnc), createdAt: a.createdAt })),
        report: s.report ? { scores: s.report.scores, strengths: JSON.parse(this.dec(s.report.strengthsEnc) ?? '[]'), toImprove: JSON.parse(this.dec(s.report.improvementEnc) ?? '[]'), answers: JSON.parse(this.dec(s.report.suggestedEnc) ?? '[]') } : null,
      })),
      payments: payments.map((p) => ({ plan: p.plan?.name ?? null, kind: p.kind, status: p.status, amountMinor: p.amountMinor, currency: p.currency, createdAt: p.createdAt })),
      subscriptions: subs.map((s) => ({ plan: s.plan.name, status: s.status, currentPeriodEnd: s.currentPeriodEnd, cancelAtPeriodEnd: s.cancelAtPeriodEnd })),
      hourLedger: ledger.map((l) => ({ deltaSeconds: l.deltaSeconds, reason: l.reason, expiresAt: l.expiresAt, createdAt: l.createdAt })),
      consents: consents.map((c) => ({ type: c.type, policyVersion: c.policyVersion, acceptedAt: c.acceptedAt })),
      feedback: feedback.map((f) => ({ rating: f.rating, category: f.category, message: this.dec(f.messageEnc), status: f.status, createdAt: f.createdAt })),
    };
  }

  /** Closes the account and removes its content now. `actorId` is the user or a staff member. */
  async deleteAccount(userId: string, actorId: string, reason: string | null = null) {
    const u = await this.db.user.findUnique({ where: { id: userId } });
    if (!u) throw notFound('User');
    if (u.status === 'DELETED' && u.email.endsWith('@deleted.invalid')) return;
    await this.registry.byUser.get(userId)?.end('SUSPENDED');
    const sub = await this.db.subscription.findFirst({ where: { userId, status: { in: ['ACTIVE', 'PAST_DUE'] } } });
    if (sub) await this.billing.cancel(userId).catch((e) => this.log.warn(`cancel on deletion failed: ${(e as Error).message}`));
    const sessions = (await this.db.interviewSession.findMany({ where: { userId }, select: { id: true } })).map((s) => s.id);
    const now = new Date();
    await this.db.$transaction([
      this.db.utterance.deleteMany({ where: { sessionId: { in: sessions } } }),
      this.db.answer.deleteMany({ where: { sessionId: { in: sessions } } }),
      this.db.report.deleteMany({ where: { sessionId: { in: sessions } } }),
      this.db.interviewSession.updateMany({ where: { userId }, data: { summaryEnc: null, company: null, role: null, resumeId: null, jobId: null } }),
      this.db.documentChunk.deleteMany({ where: { document: { userId } } }),
      this.db.document.deleteMany({ where: { userId } }),
      this.db.userSettings.deleteMany({ where: { userId } }),
      this.db.refreshToken.deleteMany({ where: { userId } }),
      this.db.device.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
      this.db.emailToken.deleteMany({ where: { userId } }),
      // Feedback stays for product statistics, without the message and detached from the account.
      this.db.feedback.updateMany({ where: { userId }, data: { messageEnc: null, userId: null, sessionId: null } }),
      this.db.user.update({ where: { id: userId }, data: { status: 'DELETED', deletedAt: now, email: `deleted-${userId}@deleted.invalid`, name: null, passwordHash: null, mfaSecretEnc: null, country: null } }),
    ]);
    await this.audit.record(actorId === userId ? 'privacy.account_deleted' : 'admin.user_deleted', { actorId: actorId === userId ? null : actorId, targetType: 'user', targetId: userId, reason: reason ?? undefined, meta: { emailHash: sha256(u.email) } });
  }

  /** Removes transcripts, answers and reports of sessions past their retention date. Returns how many sessions were cleared. */
  async sweepRetention(now = new Date()) {
    // Stamp sessions that ended without a retention date, from the owner's setting (30 days by default).
    const unstamped = await this.db.interviewSession.findMany({ where: { endedAt: { not: null }, retentionUntil: null }, select: { id: true, endedAt: true, user: { select: { settings: { select: { retentionDays: true } } } } }, take: 5000 });
    for (const s of unstamped) {
      const days = s.user.settings?.retentionDays ?? 30;
      await this.db.interviewSession.update({ where: { id: s.id }, data: { retentionUntil: new Date(s.endedAt!.getTime() + days * 86_400_000) } });
    }
    const due = (await this.db.interviewSession.findMany({ where: { retentionUntil: { lte: now }, OR: [{ utterances: { some: {} } }, { answers: { some: {} } }, { report: { isNot: null } }] }, select: { id: true }, take: 5000 })).map((s) => s.id);
    if (!due.length) return 0;
    await this.db.$transaction([
      this.db.utterance.deleteMany({ where: { sessionId: { in: due } } }),
      this.db.answer.deleteMany({ where: { sessionId: { in: due } } }),
      this.db.report.deleteMany({ where: { sessionId: { in: due } } }),
    ]);
    this.log.log(`retention: cleared ${due.length} sessions`);
    return due.length;
  }
}
