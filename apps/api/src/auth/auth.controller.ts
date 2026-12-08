import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { changePasswordSchema, loginSchema, type AuthUser } from '@physio/shared';
import type { CookieOptions, Request, Response } from 'express';
import type { z } from 'zod';
import { ACCESS_COOKIE, CurrentUser, Public, REFRESH_COOKIE, SESSION_HINT_COOKIE } from '../common/auth.js';
import type { Env } from '../config/env.js';
import { AuthService, type IssuedTokens } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body({ schema: loginSchema }) body: z.output<typeof loginSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.auth.login(body, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setCookies(res, tokens);
    return { user: tokens.user };
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const tokens = await this.auth.refresh(req.cookies?.[REFRESH_COOKIE]);
      this.setCookies(res, tokens);
      return { user: tokens.user };
    } catch (e) {
      this.clearCookies(res);
      throw e;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    this.clearCookies(res);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @Post('change-password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body({ schema: changePasswordSchema })
    body: z.output<typeof changePasswordSchema>,
    @Req() req: Request,
  ) {
    await this.auth.changePassword(user.id, body, req.cookies?.[REFRESH_COOKIE]);
  }

  private base(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
      sameSite: 'lax',
    };
  }

  private setCookies(res: Response, tokens: IssuedTokens) {
    const refreshMs = this.config.get('REFRESH_TTL_DAYS', { infer: true }) * 24 * 60 * 60 * 1000;
    res.cookie(ACCESS_COOKIE, tokens.accessToken, {
      ...this.base(),
      path: '/',
      maxAge: this.config.get('ACCESS_TTL_MINUTES', { infer: true }) * 60 * 1000,
    });
    // Scoped to the auth endpoints so the long-lived token isn't sent with every request.
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.base(),
      path: '/api/auth',
      maxAge: refreshMs,
    });
    res.cookie(SESSION_HINT_COOKIE, '1', {
      ...this.base(),
      path: '/',
      maxAge: refreshMs,
    });
  }

  private clearCookies(res: Response) {
    res.clearCookie(ACCESS_COOKIE, { ...this.base(), path: '/' });
    res.clearCookie(REFRESH_COOKIE, { ...this.base(), path: '/api/auth' });
    res.clearCookie(SESSION_HINT_COOKIE, { ...this.base(), path: '/' });
  }
}
