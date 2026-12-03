import { CanActivate, ExecutionContext, Inject, Injectable, SetMetadata, createParamDecorator } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode } from '@interviewly/contracts';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { verifyJwt } from '../platform/crypto';
import { AppError } from '../platform/errors';

export interface AuthUser { id: string; role: 'USER' | 'SUPPORT' | 'ADMIN'; deviceId?: string; mfa?: boolean }

export const ROLES = 'roles';
/** Restrict a route to these roles (in addition to being signed in). */
export const Roles = (...roles: AuthUser['role'][]) => SetMetadata(ROLES, roles);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user);

/** Requires a valid access token for an active account; applies role checks from @Roles. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly db: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers?.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const claims = token ? verifyJwt(token, this.cfg.JWT_SECRET) : null;
    if (!claims) throw new AppError(401, ErrorCode.UNAUTHORIZED, 'Sign in again.');
    const user = await this.db.user.findUnique({ where: { id: claims.sub }, select: { id: true, role: true, status: true } });
    if (!user || user.status === 'DELETED') throw new AppError(401, ErrorCode.UNAUTHORIZED, 'Sign in again.');
    if (user.status === 'SUSPENDED') throw new AppError(403, ErrorCode.SUSPENDED, 'This account is suspended. Contact support.');
    if (claims.did) {
      const device = await this.db.device.findUnique({ where: { id: claims.did }, select: { revokedAt: true, userId: true } });
      if (!device || device.revokedAt || device.userId !== user.id) throw new AppError(401, ErrorCode.UNAUTHORIZED, 'This device was signed out.');
    }
    const roles = this.reflector.getAllAndOverride<AuthUser['role'][] | undefined>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (roles?.length && !roles.includes(user.role)) throw new AppError(403, ErrorCode.FORBIDDEN, 'You do not have access to this.');
    // Staff areas need a token from a two-factor sign-in (plan section 13).
    if (roles?.some((r) => r !== 'USER') && !claims.mfa) throw new AppError(403, ErrorCode.MFA_REQUIRED, 'Sign in with two-factor authentication to use the admin area.');
    req.user = { id: user.id, role: user.role, deviceId: claims.did, mfa: Boolean(claims.mfa) } satisfies AuthUser;
    return true;
  }
}
