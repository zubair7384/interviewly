import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, UseGuards } from '@nestjs/common';
import { SettingsSchema, UpdateMeRequest } from '@interviewly/contracts';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { AuditService } from '../platform/audit.service';
import { notFound, parse } from '../platform/errors';
import { decrypt, encrypt } from '../platform/crypto';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';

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
