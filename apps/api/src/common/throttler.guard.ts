import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';

/**
 * Rate limits by client address, and counts sign-in attempts per address *and* account.
 *
 * Behind a hosting proxy (Vercel, a load balancer) many users can reach the API from the same
 * address. Keying sign-in by account as well means one person's failed attempts can't lock the
 * whole clinic out, while guessing at any one account is still capped.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(raw: Record<string, unknown>): Promise<string> {
    const req = raw as unknown as Request;
    const ip = req.ip ?? 'unknown';
    const email = (req.body as { email?: unknown } | undefined)?.email;
    if (req.path.endsWith('/auth/login') && typeof email === 'string') {
      return Promise.resolve(`${ip}|${email.trim().toLowerCase().slice(0, 200)}`);
    }
    return Promise.resolve(ip);
  }
}
