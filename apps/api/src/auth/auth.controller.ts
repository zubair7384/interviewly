import { Body, Controller, HttpCode, Ip, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  DesktopAuthorizeRequest, DesktopTokenRequest, ForgotPasswordRequest, LoginRequest, RefreshRequest,
  RegisterRequest, ResetPasswordRequest, TokenOnlyRequest,
} from '@interviewly/contracts';
import { parse } from '../platform/errors';
import { AuthService } from './auth.service';
import { AuthGuard, CurrentUser, type AuthUser } from './auth.guard';

const STRICT = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register') @Throttle(STRICT)
  register(@Body() body: unknown, @Ip() ip: string) { return this.auth.register(parse(RegisterRequest, body), ip); }

  @Post('login') @HttpCode(200) @Throttle(STRICT)
  login(@Body() body: unknown, @Ip() ip: string) { return this.auth.login(parse(LoginRequest, body), ip); }

  @Post('refresh') @HttpCode(200)
  refresh(@Body() body: unknown) { return this.auth.refresh(parse(RefreshRequest, body).refreshToken); }

  @Post('logout') @HttpCode(204)
  async logout(@Body() body: unknown) { await this.auth.logout(parse(RefreshRequest, body).refreshToken); }

  @Post('verify-email') @HttpCode(204) @Throttle(STRICT)
  async verifyEmail(@Body() body: unknown) { await this.auth.verifyEmail(parse(TokenOnlyRequest, body).token); }

  @Post('forgot-password') @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async forgot(@Body() body: unknown) { await this.auth.forgotPassword(parse(ForgotPasswordRequest, body).email); }

  @Post('reset-password') @HttpCode(204) @Throttle(STRICT)
  async reset(@Body() body: unknown) { const d = parse(ResetPasswordRequest, body); await this.auth.resetPassword(d.token, d.password); }

  @Post('desktop/authorize') @HttpCode(200) @UseGuards(AuthGuard)
  desktopAuthorize(@CurrentUser() user: AuthUser, @Body() body: unknown) { return this.auth.desktopAuthorize(user.id, parse(DesktopAuthorizeRequest, body)); }

  @Post('desktop/token') @HttpCode(200) @Throttle(STRICT)
  desktopToken(@Body() body: unknown) { const d = parse(DesktopTokenRequest, body); return this.auth.desktopToken(d.code, d.codeVerifier); }
}
