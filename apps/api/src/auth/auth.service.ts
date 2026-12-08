import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser, ChangePasswordInput, LoginInput } from '@physio/shared';
import bcrypt from 'bcryptjs';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env.js';
import type { JwtPayload } from '../common/auth.js';
import { isNull } from '../common/query.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const BCRYPT_ROUNDS = 12;
/** Compared against when the email is unknown, so response time doesn't reveal which emails exist. */
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), BCRYPT_ROUNDS);

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export interface IssuedTokens {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async login(input: LoginInput, meta: SessionMeta): Promise<IssuedTokens> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });
    const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Incorrect email or password');
    if (!user.active) throw new UnauthorizedException('This account has been deactivated');

    const secret = randomBytes(32).toString('base64url');
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: this.hash(secret),
        expiresAt: this.refreshExpiry(),
        ip: meta.ip,
        userAgent: meta.userAgent?.slice(0, 300),
      },
    });
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const authUser = this.toAuthUser(user);
    return {
      user: authUser,
      accessToken: await this.sign(authUser, session.id),
      refreshToken: `${session.id}.${secret}`,
    };
  }

  /** Rotates the refresh token. Presenting an already-rotated token revokes the session (theft detection). */
  async refresh(raw: string | undefined): Promise<IssuedTokens> {
    const [sessionId, secret] = raw?.split('.') ?? [];
    if (!sessionId || !secret || !/^[a-f\d]{24}$/i.test(sessionId)) throw new UnauthorizedException('Not signed in');

    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired');
    }
    if (!this.safeEqual(session.tokenHash, this.hash(secret))) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Session expired');
    }
    if (!session.user.active) throw new UnauthorizedException('This account has been deactivated');

    const next = randomBytes(32).toString('base64url');
    // Conditional update: if two refreshes race, only one wins the rotation.
    const { count } = await this.prisma.session.updateMany({
      where: { id: session.id, tokenHash: session.tokenHash },
      data: {
        tokenHash: this.hash(next),
        lastUsedAt: new Date(),
        expiresAt: this.refreshExpiry(),
      },
    });
    if (count !== 1) throw new UnauthorizedException('Session expired');

    const authUser = this.toAuthUser(session.user);
    return {
      user: authUser,
      accessToken: await this.sign(authUser, session.id),
      refreshToken: `${session.id}.${next}`,
    };
  }

  async logout(raw: string | undefined) {
    const sessionId = raw?.split('.')[0];
    if (sessionId && /^[a-f\d]{24}$/i.test(sessionId)) {
      await this.prisma.session.updateMany({
        where: { id: sessionId, ...isNull('revokedAt') },
        data: { revokedAt: new Date() },
      });
    }
  }

  async me(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        color: true,
        specialty: true,
        phone: true,
      },
    });
  }

  async changePassword(userId: string, input: ChangePasswordInput, currentRefresh: string | undefined) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (input.currentPassword === input.newPassword) {
      throw new BadRequestException('Choose a password different from the current one');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS),
      },
    });
    // Sign out every other device.
    const keep = currentRefresh?.split('.')[0];
    await this.prisma.session.updateMany({
      where: {
        userId,
        ...isNull('revokedAt'),
        ...(keep && /^[a-f\d]{24}$/i.test(keep) ? { id: { not: keep } } : {}),
      },
      data: { revokedAt: new Date() },
    });
  }

  private toAuthUser(u: { id: string; email: string; name: string; role: AuthUser['role'] }): AuthUser {
    return { id: u.id, email: u.email, name: u.name, role: u.role };
  }

  private sign(u: AuthUser, sessionId: string) {
    const payload: JwtPayload = {
      sub: u.id,
      sid: sessionId,
      email: u.email,
      name: u.name,
      role: u.role,
    };
    return this.jwt.signAsync(payload);
  }

  private hash(secret: string) {
    return createHmac('sha256', this.config.get('JWT_REFRESH_SECRET', { infer: true }))
      .update(secret)
      .digest('hex');
  }

  private safeEqual(a: string, b: string) {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  }

  private refreshExpiry() {
    return new Date(Date.now() + this.config.get('REFRESH_TTL_DAYS', { infer: true }) * 24 * 60 * 60 * 1000);
  }
}
