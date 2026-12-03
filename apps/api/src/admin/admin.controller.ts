// Admin API (plan section 10: /admin/*). Support staff can look things up and resolve account tickets;
// money, routing, flags, coupons and releases need the admin role. All routes need a two-factor sign-in.
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { parse } from '../platform/errors';
import { AuthGuard, CurrentUser, Roles, type AuthUser } from '../auth/auth.guard';
import { FLAG_DEFAULTS, FlagsService, type FlagKey } from '../flags/flags.service';
import { AppError } from '../platform/errors';
import { ErrorCode } from '@interviewly/contracts';
import { AdminService } from './admin.service';

const Reason = z.object({ reason: z.string().trim().min(5, 'Give a reason of at least 5 characters.').max(500) });
const Credit = Reason.extend({ seconds: z.number().int() });
const Email = Reason.extend({ kind: z.enum(['verify', 'reset']) });
const Coupon = Reason.extend({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{3,40}$/), type: z.enum(['PERCENT', 'FIXED_AMOUNT', 'BONUS_MINUTES']), value: z.number().int().positive(),
  maxRedemptions: z.number().int().positive().optional(), perUserLimit: z.number().int().positive().optional(), validUntil: z.string().datetime().optional(), planCodes: z.array(z.string()).optional(),
});
const RouteUpdate = Reason.extend({
  enabled: z.boolean().optional(), priority: z.number().int().min(0).max(99).optional(), model: z.string().min(1).max(80).optional(),
  maxTokens: z.number().int().min(16).max(8000).optional(), firstTokenTimeoutMs: z.number().int().min(500).max(30000).optional(),
  inputUsdPerM: z.number().min(0).nullable().optional(), cachedUsdPerM: z.number().min(0).nullable().optional(), outputUsdPerM: z.number().min(0).nullable().optional(),
});
const Version = z.string().regex(/^\d+\.\d+\.\d+$/);
const Release = Reason.extend({
  platform: z.enum(['WINDOWS', 'MACOS']), arch: z.enum(['x64', 'arm64']), version: Version, channel: z.enum(['STABLE', 'BETA']).default('STABLE'),
  minSupported: Version, url: z.string().url().startsWith('https://'), sha256: z.string().regex(/^[0-9a-f]{64}$/), rolloutPercent: z.number().int().min(0).max(100).default(0), notes: z.string().max(2000).optional(),
});
const ReleaseUpdate = Reason.extend({ rolloutPercent: z.number().int().min(0).max(100).optional(), minSupported: Version.optional() });
const Flag = Reason.extend({ value: z.union([z.boolean(), z.string().max(500), z.number()]) });

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('ADMIN', 'SUPPORT')
export class AdminController {
  constructor(private readonly admin: AdminService, private readonly flags: FlagsService) {}

  @Get('metrics/overview') overview() { return this.admin.overview(); }
  @Get('metrics/costs') costs(@Query('days') days?: string) { return this.admin.costs(Math.min(90, Math.max(1, Number(days) || 14))); }

  // ---------------------------------------------------------- users (support and admin)
  @Get('users') users(@Query('q') q = '', @Query('status') status?: string, @Query('cursor') cursor?: string) { return this.admin.searchUsers(q.trim().slice(0, 100), status, cursor); }
  @Get('users/:id') user(@Param('id', ParseUUIDPipe) id: string) { return this.admin.userDetail(id); }

  @Post('users/:id/credits')
  credit(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) {
    const d = parse(Credit, b);
    // Support can give up to 2 hours back (the usual "my session failed" ticket); more needs an admin.
    if (a.role === 'SUPPORT' && Math.abs(d.seconds) > 7200) throw new AppError(403, ErrorCode.FORBIDDEN, 'Support can adjust up to 2 hours. Ask an admin for more.');
    return this.admin.grantCredit(a.id, id, d.seconds, d.reason);
  }

  @Post('users/:id/suspend') @HttpCode(204)
  suspend(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.admin.setSuspended(a.id, id, true, parse(Reason, b).reason); }

  @Post('users/:id/unsuspend') @HttpCode(204)
  unsuspend(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.admin.setSuspended(a.id, id, false, parse(Reason, b).reason); }

  @Post('users/:id/devices/:deviceId/revoke') @HttpCode(204)
  revoke(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('deviceId', ParseUUIDPipe) deviceId: string, @Body() b: unknown) { return this.admin.revokeDevice(a.id, id, deviceId, parse(Reason, b).reason); }

  @Post('users/:id/email') @HttpCode(204)
  email(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { const d = parse(Email, b); return this.admin.sendEmail(a.id, id, d.kind, d.reason); }

  @Post('users/:id/cancel-subscription') @HttpCode(200)
  cancelSub(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.admin.cancelSubscription(a.id, id, parse(Reason, b).reason); }

  @Post('sessions/:id/transcript') @HttpCode(200)
  transcript(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.admin.transcript(a.id, id, parse(Reason, b).reason); }

  @Post('users/:id/delete') @HttpCode(204) @Roles('ADMIN')
  remove(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.admin.deleteUser(a.id, id, parse(Reason, b).reason); }

  // ---------------------------------------------------------- payments (admin)
  @Get('payments') @Roles('ADMIN') payments(@Query('status') status?: string) { return this.admin.payments(status); }

  @Post('payments/:id/refund') @HttpCode(202) @Roles('ADMIN')
  refund(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.admin.refund(a.id, id, parse(Reason, b).reason); }

  @Get('webhooks') @Roles('ADMIN') webhooks(@Query('failed') failed?: string) { return this.admin.webhooks(failed === '1'); }

  @Post('webhooks/:id/replay') @HttpCode(204) @Roles('ADMIN')
  replay(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.admin.replayWebhook(a.id, id, parse(Reason, b).reason); }

  // ---------------------------------------------------------- coupons, routing, flags, releases (admin)
  @Get('coupons') @Roles('ADMIN') coupons() { return this.admin.coupons(); }
  @Post('coupons') @Roles('ADMIN')
  createCoupon(@CurrentUser() a: AuthUser, @Body() b: unknown) { const { reason, ...d } = parse(Coupon, b); return this.admin.createCoupon(a.id, d, reason); }
  @Post('coupons/:id/:action') @HttpCode(204) @Roles('ADMIN')
  couponState(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string, @Body() b: unknown) {
    if (action !== 'enable' && action !== 'disable') throw new AppError(404, ErrorCode.NOT_FOUND, 'Not found.');
    return this.admin.setCouponActive(a.id, id, action === 'enable', parse(Reason, b).reason);
  }

  @Get('ai-routes') @Roles('ADMIN') routes() { return this.admin.aiRoutes(); }
  @Patch('ai-routes/:id') @Roles('ADMIN')
  updateRoute(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { const { reason, ...d } = parse(RouteUpdate, b); return this.admin.updateAiRoute(a.id, id, d, reason); }

  @Get('flags') @Roles('ADMIN')
  async flagList() { const values = await this.flags.all(); return { items: Object.entries(FLAG_DEFAULTS).map(([key, def]) => ({ key, value: values[key as FlagKey], default: def })) }; }
  @Put('flags/:key') @Roles('ADMIN')
  async setFlag(@CurrentUser() a: AuthUser, @Param('key') key: string, @Body() b: unknown) {
    if (!(key in FLAG_DEFAULTS)) throw new AppError(404, ErrorCode.NOT_FOUND, 'Unknown flag.');
    const d = parse(Flag, b);
    try { await this.flags.set(key as FlagKey, d.value, a.id); } catch (e) { throw new AppError(422, ErrorCode.VALIDATION, (e as Error).message); }
    await this.admin.logFlagChange(a.id, key, d.value, d.reason);
    return { key, value: d.value };
  }

  @Get('releases') @Roles('ADMIN') releases() { return this.admin.releases(); }
  @Post('releases') @Roles('ADMIN')
  createRelease(@CurrentUser() a: AuthUser, @Body() b: unknown) { const { reason, ...d } = parse(Release, b); return this.admin.createRelease(a.id, d, reason); }
  @Patch('releases/:id') @Roles('ADMIN')
  updateRelease(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { const { reason, ...d } = parse(ReleaseUpdate, b); return this.admin.updateRelease(a.id, id, d, reason); }

  @Get('audit-logs') auditLogs(@Query('actorId') actorId?: string, @Query('action') action?: string, @Query('targetId') targetId?: string, @Query('cursor') cursor?: string) { return this.admin.auditLogs({ actorId, action, targetId, cursor }); }
}
