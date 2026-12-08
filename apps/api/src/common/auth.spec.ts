import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { JwtService } from '@nestjs/jwt';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { validateEnv } from '../config/env.js';
import { AuthGuard, type JwtPayload } from './auth.js';

// Realistic ObjectIds (digits and letters), so the id-format check is exercised for real.
const SID = '6b17bd23689e66a28f42c3f8';
const USER_ID = '6b16a7aa2c3df922ed44423b';
const payload: JwtPayload = { sub: USER_ID, sid: SID, email: 'x@clinic.test', name: 'Stale Name', role: 'ADMIN' };

function liveSession(overrides: Record<string, unknown> = {}) {
  return {
    userId: USER_ID,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    user: { id: USER_ID, email: 'x@clinic.test', name: 'Fresh Name', role: 'RECEPTIONIST', active: true },
    ...overrides,
  };
}

function setup(session: unknown, token: Partial<JwtPayload> | 'invalid' = payload) {
  const jwt = {
    verifyAsync: vi.fn(() => (token === 'invalid' ? Promise.reject(new Error('bad')) : Promise.resolve(token))),
  } as unknown as JwtService;
  const reflector = { getAllAndOverride: vi.fn(() => false) } as unknown as Reflector;
  const prisma = { session: { findUnique: vi.fn(() => Promise.resolve(session)) } } as unknown as PrismaService;
  const req: Record<string, unknown> = { headers: {}, cookies: { pc_access: 'token' } };
  const ctx = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { guard: new AuthGuard(jwt, reflector, prisma), ctx, req };
}

describe('AuthGuard: tokens are only as good as their session', () => {
  it('accepts a live session and takes the role from the database, not the token', async () => {
    const { guard, ctx, req } = setup(liveSession());
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toEqual({ id: USER_ID, email: 'x@clinic.test', name: 'Fresh Name', role: 'RECEPTIONIST' });
  });

  it.each([
    ['signed out (revoked session)', liveSession({ revokedAt: new Date() })],
    ['expired session', liveSession({ expiresAt: new Date(Date.now() - 1) })],
    ['deactivated account', liveSession({ user: { ...liveSession().user, active: false } })],
    ['session of another user', liveSession({ userId: 'c'.repeat(24) })],
    ['unknown session', null],
  ])('rejects a valid token after: %s', async (_, session) => {
    const { guard, ctx } = setup(session);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects tokens without a session id and tokens that fail verification', async () => {
    const { sid: _sid, ...noSid } = payload;
    const legacy = setup(liveSession(), noSid);
    await expect(legacy.guard.canActivate(legacy.ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    const bad = setup(liveSession(), 'invalid');
    await expect(bad.guard.canActivate(bad.ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('validateEnv in production', () => {
  const base = {
    NODE_ENV: 'production',
    DATABASE_URL: 'mongodb://db/x',
    CORS_ORIGINS: 'https://clinic.example',
    JWT_ACCESS_SECRET: 'x'.repeat(40),
    JWT_REFRESH_SECRET: 'y'.repeat(40),
  };

  it('accepts real secrets and https origins', () => {
    expect(() => validateEnv(base)).not.toThrow();
  });

  it('refuses the example secrets, a shared secret and non-https origins', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'change-me-at-least-32-characters-long' })).toThrow(/example value/);
    expect(() => validateEnv({ ...base, JWT_REFRESH_SECRET: base.JWT_ACCESS_SECRET })).toThrow(/must differ/);
    expect(() => validateEnv({ ...base, CORS_ORIGINS: 'http://clinic.example' })).toThrow(/https/);
    expect(() => validateEnv({ ...base, CORS_ORIGINS: '*' })).toThrow(/https/);
  });

  it('always runs in production mode on Vercel', () => {
    const { NODE_ENV: _, ...noMode } = base;
    expect(validateEnv({ ...noMode, VERCEL: '1' }).NODE_ENV).toBe('production');
    // ...so the production checks apply there even when NODE_ENV is unset.
    expect(() => validateEnv({ ...noMode, VERCEL: '1', CORS_ORIGINS: 'http://clinic.example' })).toThrow(/https/);
    expect(() => validateEnv({ ...base, VERCEL: '1', NODE_ENV: 'development' })).toThrow(/must be production on Vercel/);
  });

  it('still allows localhost for testing a production build', () => {
    expect(() => validateEnv({ ...base, CORS_ORIGINS: 'http://localhost:3000' })).not.toThrow();
  });
});
