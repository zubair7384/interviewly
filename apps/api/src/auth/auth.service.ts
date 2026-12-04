import { Inject, Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { Prisma } from '@prisma/client';
import { ErrorCode, type DesktopAuthorizeRequest, type LoginRequest, type RegisterRequest, type TokenPair } from '@interviewly/contracts';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { AuditService } from '../platform/audit.service';
import { Mailer } from '../platform/mailer';
import { AppError } from '../platform/errors';
import { decrypt, pkceChallenge, randomToken, safeEqual, sha256, signJwt } from '../platform/crypto';
import { verifyTotp } from '../platform/totp';
import { FlagsService } from '../flags/flags.service';

const ARGON = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const; // OWASP baseline
const VERIFY_TTL_MS = 24 * 3600_000;
const RESET_TTL_MS = 30 * 60_000;
const DESKTOP_CODE_TTL_MS = 5 * 60_000;

@Injectable()
export class AuthService {
  // Hash of a random password, verified when the email is unknown so timing does not reveal accounts.
  private dummyHash: Promise<string> = argon2.hash(randomToken(), ARGON);

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly db: PrismaService,
    private readonly audit: AuditService,
    private readonly mailer: Mailer,
    private readonly flags: FlagsService,
  ) {}

  /** Sign-ups are open, or closed with invite codes (invite-only beta). Returns the invite code used, if any. */
  private async checkSignupOpen(code?: string): Promise<string | null> {
    if (await this.flags.get('signup.open')) return null;
    const codes = String(await this.flags.get('signup.invite_codes') ?? '').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
    const given = (code ?? '').trim().toUpperCase();
    const match = given ? codes.find((c) => safeEqual(c, given)) : undefined;
    if (match) return match;
    if (codes.length) throw new AppError(403, ErrorCode.FORBIDDEN, given ? 'That invite code is not valid. Check it and try again.' : 'Sign-ups are invite-only during the beta. Enter your invite code.');
    throw new AppError(403, ErrorCode.FORBIDDEN, 'Sign-ups are paused for the moment. Try again later.');
  }

  async register(dto: RegisterRequest, ip?: string) {
    const invite = await this.checkSignupOpen(dto.inviteCode);
    const passwordHash = await argon2.hash(dto.password, ARGON);
    let user;
    try {
      user = await this.db.user.create({
        data: {
          email: dto.email, passwordHash, name: dto.name,
          settings: { create: {} },
          consents: { create: [{ type: 'TERMS', policyVersion: dto.acceptTermsVersion, ipHash: ip ? sha256(ip) : null }, { type: 'PRIVACY', policyVersion: dto.acceptTermsVersion, ipHash: ip ? sha256(ip) : null }] },
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new AppError(409, ErrorCode.EMAIL_TAKEN, 'An account with this email already exists. Sign in instead.');
      throw e;
    }
    await this.sendEmailToken(user.id, user.email, 'VERIFY_EMAIL');
    await this.audit.record('user.registered', { actorId: user.id, targetType: 'user', targetId: user.id, ip, ...(invite ? { meta: { inviteCode: invite } } : {}) });
    return this.publicUser(user);
  }

  async verifyEmail(token: string) {
    const row = await this.useEmailToken(token, 'VERIFY_EMAIL');
    const now = new Date();
    await this.db.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: now } });
    // The 20 free minutes start once the email is confirmed. Same idempotency key as
    // BillingService.ensureTrial, so the trial can never be granted twice.
    const trial = await this.db.plan.findUnique({ where: { code: 'trial' } });
    if (trial) await this.db.minuteLedger.createMany({ data: [{ userId: row.userId, deltaSeconds: trial.liveSeconds, reason: 'TRIAL_GRANT', refType: 'plan', refId: trial.id, expiresAt: new Date(now.getTime() + (trial.validityDays ?? 30) * 86_400_000), idempotencyKey: `trial:${row.userId}`, createdAt: now }], skipDuplicates: true });
  }

  async login(dto: LoginRequest, ip?: string): Promise<TokenPair> {
    const user = await this.db.user.findUnique({ where: { email: dto.email } });
    const ok = user?.passwordHash ? await argon2.verify(user.passwordHash, dto.password) : (await argon2.verify(await this.dummyHash, dto.password), false);
    if (!user || !ok || user.status === 'DELETED') {
      await this.audit.record('auth.login_failed', { targetType: 'user', targetId: user?.id, ip });
      throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, "That email and password don't match. Try again, or reset your password.");
    }
    if (user.status === 'SUSPENDED') throw new AppError(403, ErrorCode.SUSPENDED, 'This account is suspended. Contact support.');
    let mfa = false;
    if (user.mfaSecretEnc) {
      if (!dto.mfaCode) throw new AppError(401, ErrorCode.MFA_REQUIRED, 'Enter the 6-digit code from your authenticator app.');
      if (!verifyTotp(decrypt(user.mfaSecretEnc, this.cfg.dataKey), dto.mfaCode)) {
        await this.audit.record('auth.mfa_failed', { targetType: 'user', targetId: user.id, ip });
        throw new AppError(401, ErrorCode.MFA_INVALID, 'That code is not right. Codes change every 30 seconds.');
      }
      mfa = true;
    }
    if (argon2.needsRehash(user.passwordHash!, ARGON)) await this.db.user.update({ where: { id: user.id }, data: { passwordHash: await argon2.hash(dto.password, ARGON) } });
    await this.audit.record('auth.login', { actorId: user.id, targetType: 'user', targetId: user.id, ip, meta: { mfa } });
    return this.issueTokens(user.id, user.role, { mfa });
  }

  /** Rotates a refresh token. Reusing an already-rotated token revokes the whole family (theft signal). */
  async refresh(token: string): Promise<TokenPair> {
    const row = await this.db.refreshToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true, device: true } });
    if (!row) throw new AppError(401, ErrorCode.TOKEN_INVALID, 'Sign in again.');
    if (row.revokedAt) {
      await this.db.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.record('auth.refresh_reuse', { actorId: row.userId, targetType: 'refresh_family', targetId: row.familyId });
      throw new AppError(401, ErrorCode.TOKEN_REUSED, 'For your security, you were signed out. Sign in again.');
    }
    if (row.expiresAt <= new Date() || row.user.status !== 'ACTIVE' || row.device?.revokedAt) throw new AppError(401, ErrorCode.TOKEN_INVALID, 'Sign in again.');
    // Mark this token used; only the request that wins the update may issue a new one.
    const won = await this.db.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (won.count === 0) throw new AppError(401, ErrorCode.TOKEN_REUSED, 'For your security, you were signed out. Sign in again.');
    return this.issueTokens(row.userId, row.user.role, { deviceId: row.deviceId ?? undefined, familyId: row.familyId, rotatedFrom: row.id, mfa: row.mfa });
  }

  async logout(token: string) {
    const row = await this.db.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (row) await this.db.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async forgotPassword(email: string) {
    const user = await this.db.user.findUnique({ where: { email } });
    if (user && user.status === 'ACTIVE') await this.sendEmailToken(user.id, user.email, 'RESET_PASSWORD');
    // Always succeeds, so the response does not reveal whether the account exists.
  }

  async resetPassword(token: string, password: string) {
    const row = await this.useEmailToken(token, 'RESET_PASSWORD');
    await this.db.$transaction([
      this.db.user.update({ where: { id: row.userId }, data: { passwordHash: await argon2.hash(password, ARGON) } }),
      this.db.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.record('auth.password_reset', { actorId: row.userId, targetType: 'user', targetId: row.userId });
  }

  /** Signed-in web user approves a desktop sign-in request (PKCE). Registers the device within the limit. */
  async desktopAuthorize(userId: string, dto: DesktopAuthorizeRequest) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.emailVerifiedAt) throw new AppError(403, ErrorCode.EMAIL_NOT_VERIFIED, 'Verify your email before signing in to the desktop app.');
    const fingerprintHash = sha256(dto.device.fingerprint);
    const device = await this.db.$transaction(async (tx) => {
      const existing = await tx.device.findUnique({ where: { userId_fingerprintHash: { userId, fingerprintHash } } });
      if (existing && !existing.revokedAt) {
        return tx.device.update({ where: { id: existing.id }, data: { lastSeenAt: new Date(), appVersion: dto.device.appVersion, osVersion: dto.device.osVersion } });
      }
      const active = await tx.device.count({ where: { userId, revokedAt: null, platform: { not: 'WEB' } } });
      if (active >= this.cfg.DEVICE_LIMIT) throw new AppError(403, ErrorCode.DEVICE_LIMIT, `You can use ${this.cfg.DEVICE_LIMIT} devices. Sign one out in Settings first.`);
      const data = { platform: dto.device.platform, osVersion: dto.device.osVersion, appVersion: dto.device.appVersion, label: dto.device.label, revokedAt: null, lastSeenAt: new Date() };
      return existing ? tx.device.update({ where: { id: existing.id }, data }) : tx.device.create({ data: { ...data, userId, fingerprintHash } });
    });
    const code = randomToken(32);
    await this.db.desktopAuthCode.create({ data: { userId, deviceId: device.id, codeHash: sha256(code), codeChallenge: dto.codeChallenge, expiresAt: new Date(Date.now() + DESKTOP_CODE_TTL_MS) } });
    await this.audit.record('auth.desktop_authorized', { actorId: userId, targetType: 'device', targetId: device.id });
    const redirect = `${this.cfg.DESKTOP_REDIRECT}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(dto.state)}`;
    return { code, redirect };
  }

  /** Desktop app exchanges the one-time code and its PKCE verifier for device-bound tokens. */
  async desktopToken(code: string, codeVerifier: string): Promise<TokenPair> {
    const row = await this.db.desktopAuthCode.findUnique({ where: { codeHash: sha256(code) }, include: { user: true } });
    const invalid = new AppError(401, ErrorCode.TOKEN_INVALID, 'This sign-in link has expired. Start again from the app.');
    if (!row || row.usedAt || row.expiresAt <= new Date()) throw invalid;
    if (!safeEqual(pkceChallenge(codeVerifier), row.codeChallenge)) throw invalid;
    const won = await this.db.desktopAuthCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (won.count === 0) throw invalid;
    return this.issueTokens(row.userId, row.user.role, { deviceId: row.deviceId });
  }

  private async issueTokens(userId: string, role: string, opts: { deviceId?: string; familyId?: string; rotatedFrom?: string; mfa?: boolean } = {}): Promise<TokenPair> {
    const refreshToken = randomToken(48);
    await this.db.refreshToken.create({
      data: {
        userId, deviceId: opts.deviceId, tokenHash: sha256(refreshToken), familyId: opts.familyId ?? crypto.randomUUID(),
        rotatedFrom: opts.rotatedFrom, mfa: Boolean(opts.mfa), expiresAt: new Date(Date.now() + this.cfg.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
      },
    });
    const accessToken = signJwt({ sub: userId, role, ...(opts.deviceId ? { did: opts.deviceId } : {}), ...(opts.mfa ? { mfa: true } : {}) }, this.cfg.JWT_SECRET, this.cfg.ACCESS_TOKEN_TTL_SECONDS);
    return { accessToken, refreshToken, expiresIn: this.cfg.ACCESS_TOKEN_TTL_SECONDS };
  }

  private async sendEmailToken(userId: string, email: string, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD') {
    const token = randomToken(32);
    await this.db.emailToken.create({ data: { userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + (purpose === 'VERIFY_EMAIL' ? VERIFY_TTL_MS : RESET_TTL_MS)) } });
    if (purpose === 'VERIFY_EMAIL') {
      await this.mailer.send(email, 'Confirm your email', `Confirm your email to finish setting up Interviewly:\n${this.cfg.WEB_URL}/verify-email?token=${token}\n\nThis link works for 24 hours.`);
    } else {
      await this.mailer.send(email, 'Reset your password', `Reset your Interviewly password:\n${this.cfg.WEB_URL}/reset-password?token=${token}\n\nThis link works for 30 minutes. If you didn't ask for this, ignore this email.`);
    }
  }

  private async useEmailToken(token: string, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD') {
    const row = await this.db.emailToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!row || row.purpose !== purpose || row.usedAt || row.expiresAt <= new Date()) throw new AppError(400, ErrorCode.TOKEN_INVALID, 'This link has expired or was already used. Request a new one.');
    const won = await this.db.emailToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (won.count === 0) throw new AppError(400, ErrorCode.TOKEN_INVALID, 'This link has expired or was already used. Request a new one.');
    return row;
  }

  publicUser(u: { id: string; email: string; name: string | null; role: string; country: string | null; locale: string; emailVerifiedAt: Date | null; createdAt: Date; mfaSecretEnc?: Uint8Array | null }) {
    return { id: u.id, email: u.email, name: u.name, role: u.role, country: u.country, locale: u.locale, emailVerified: Boolean(u.emailVerifiedAt), mfaEnabled: Boolean(u.mfaSecretEnc), createdAt: u.createdAt };
  }
}
