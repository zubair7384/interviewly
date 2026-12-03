import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { ErrorCode } from '@interviewly/contracts';
import { AppError } from '../platform/errors';
import { newTotpSecret, otpauthUrl, verifyTotp } from '../platform/totp';
import { SettingsSchema, UpdateMeRequest } from '@interviewly/contracts';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { AuditService } from '../platform/audit.service';
import { notFound, parse } from '../platform/errors';
import { decrypt, encrypt } from '../platform/crypto';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';

const MfaCode = z.object({ code: z.string().regex(/^\d{6}$/) }).strict();
const MfaEnable = z.object({ secret: z.string().regex(/^[A-Z2-7]{32}$/), code: z.string().regex(/^\d{6}$/) }).strict();

@Controller('me')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly db: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  @Get()
  async me(@CurrentUser() u: AuthUser) {
    return this.auth.publicUser(await this.db.user.findUniqueOrThrow({ where: { id: u.id } }));
  }

  @Patch()
  async update(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    const d = parse(UpdateMeRequest, body);
    return this.auth.publicUser(await this.db.user.update({ where: { id: u.id }, data: d }));
  }

  /** Starts deletion: the account is closed now; a background job hard-deletes data within 30 days (milestone 10). */
  @Delete() @HttpCode(202)
  async remove(@CurrentUser() u: AuthUser) {
    await this.db.$transaction([
      this.db.user.update({ where: { id: u.id }, data: { status: 'DELETED', deletedAt: new Date() } }),
      this.db.refreshToken.updateMany({ where: { userId: u.id, revokedAt: null }, data: { revokedAt: new Date() } }),
      this.db.device.updateMany({ where: { userId: u.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.record('user.deletion_requested', { actorId: u.id, targetType: 'user', targetId: u.id });
    return { status: 'scheduled' };
  }

  @Get('settings')
  async settings(@CurrentUser() u: AuthUser) {
    const s = await this.db.userSettings.upsert({ where: { userId: u.id }, create: { userId: u.id }, update: {} });
    return this.renderSettings(s);
  }

  @Patch('settings')
  async updateSettings(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    const d = parse(SettingsSchema, body);
    const data: Record<string, unknown> = {};
    if (d.answerStyle !== undefined) data.answerStyle = d.answerStyle;
    if (d.answerLanguage !== undefined) data.answerLanguage = d.answerLanguage;
    if (d.hideFromScreenShare !== undefined) data.hideFromScreenShare = d.hideFromScreenShare;
    if (d.retentionDays !== undefined) data.retentionDays = d.retentionDays;
    if (d.overlay !== undefined) data.overlayPrefs = d.overlay;
    if (d.customInstructions !== undefined) data.customInstructionsEnc = d.customInstructions ? encrypt(d.customInstructions, this.cfg.dataKey) : null;
    const s = await this.db.userSettings.upsert({ where: { userId: u.id }, create: { userId: u.id, ...data }, update: data });
    return this.renderSettings(s);
  }

  /** Two-factor setup step 1: a new secret for the authenticator app. Nothing is stored until it is confirmed. */
  @Post('mfa/setup')
  async mfaSetup(@CurrentUser() u: AuthUser) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: u.id } });
    const secret = newTotpSecret();
    return { secret, otpauthUrl: otpauthUrl(secret, user.email) };
  }

  /** Step 2: the user proves the app works by entering a current code. */
  @Post('mfa/enable') @HttpCode(204)
  async mfaEnable(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    const d = parse(MfaEnable, body);
    if (!verifyTotp(d.secret, d.code)) throw new AppError(422, ErrorCode.MFA_INVALID, 'That code is not right. Check the time on your phone and try again.');
    await this.db.user.update({ where: { id: u.id }, data: { mfaSecretEnc: new Uint8Array(encrypt(d.secret, this.cfg.dataKey)) } });
    await this.audit.record('auth.mfa_enabled', { actorId: u.id, targetType: 'user', targetId: u.id });
  }

  @Post('mfa/disable') @HttpCode(204)
  async mfaDisable(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    const { code } = parse(MfaCode, body);
    const user = await this.db.user.findUniqueOrThrow({ where: { id: u.id } });
    if (!user.mfaSecretEnc) return;
    if (user.role !== 'USER') throw new AppError(403, ErrorCode.FORBIDDEN, 'Staff accounts must keep two-factor sign-in on.');
    if (!verifyTotp(decrypt(user.mfaSecretEnc, this.cfg.dataKey), code)) throw new AppError(422, ErrorCode.MFA_INVALID, 'That code is not right.');
    await this.db.user.update({ where: { id: u.id }, data: { mfaSecretEnc: null } });
    await this.audit.record('auth.mfa_disabled', { actorId: u.id, targetType: 'user', targetId: u.id });
  }

  @Get('devices')
  async devices(@CurrentUser() u: AuthUser) {
    const rows = await this.db.device.findMany({ where: { userId: u.id, revokedAt: null }, orderBy: { lastSeenAt: 'desc' } });
    return rows.map((d) => ({ id: d.id, platform: d.platform, label: d.label, appVersion: d.appVersion, lastSeenAt: d.lastSeenAt, current: d.id === u.deviceId }));
  }

  @Delete('devices/:id') @HttpCode(204)
  async revokeDevice(@CurrentUser() u: AuthUser, @Param('id', new ParseUUIDPipe()) id: string) {
    const d = await this.db.device.findFirst({ where: { id, userId: u.id, revokedAt: null } });
    if (!d) throw notFound('Device');
    await this.db.$transaction([
      this.db.device.update({ where: { id }, data: { revokedAt: new Date() } }),
      this.db.refreshToken.updateMany({ where: { deviceId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.record('device.revoked', { actorId: u.id, targetType: 'device', targetId: id });
  }

  private renderSettings(s: { answerStyle: string; answerLanguage: string; customInstructionsEnc: Uint8Array | null; overlayPrefs: unknown; hideFromScreenShare: boolean; retentionDays: number }) {
    return {
      answerStyle: s.answerStyle, answerLanguage: s.answerLanguage,
      customInstructions: s.customInstructionsEnc ? decrypt(s.customInstructionsEnc, this.cfg.dataKey) : '',
      hideFromScreenShare: s.hideFromScreenShare, retentionDays: s.retentionDays, overlay: s.overlayPrefs ?? {},
    };
  }
}
