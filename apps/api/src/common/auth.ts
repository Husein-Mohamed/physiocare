import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser, Role } from '@physio/shared';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const ACCESS_COOKIE = 'pc_access';
export const REFRESH_COOKIE = 'pc_refresh';
/** Non-secret flag readable by the web app's proxy to decide on login redirects. */
export const SESSION_HINT_COOKIE = 'pc_session';

export interface JwtPayload {
  sub: string;
  /** The session (refresh-token family) this access token belongs to. */
  sid: string;
  email: string;
  name: string;
  role: Role;
}

const IS_PUBLIC = 'isPublic';
const ROLES = 'roles';
const AUDIT_READ = 'auditRead';

/** Skip authentication for this route. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Restrict a route or controller to the given roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

/** Also record GET requests to this route in the audit log (reads of clinical data). */
export const AuditRead = () => SetMetadata(AUDIT_READ, true);
export const isAuditRead = (reflector: Reflector, ctx: ExecutionContext) =>
  reflector.getAllAndOverride<boolean>(AUDIT_READ, [ctx.getHandler(), ctx.getClass()]) ?? false;

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const user = ctx.switchToHttp().getRequest<Request>().user;
  if (!user) throw new UnauthorizedException();
  return user;
});

/**
 * Global guard: every route requires a valid access token unless marked @Public().
 *
 * The token alone isn't trusted for authorisation: its session must still be live and the account
 * active, and the role comes from the database. So signing out, deactivation, a role change or a
 * password change takes effect on the very next request, not when the 15-minute token expires.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization;
    const token: string | undefined = req.cookies?.[ACCESS_COOKIE] ?? (header?.startsWith('Bearer ') ? header.slice(7) : undefined);
    if (!token) throw new UnauthorizedException('Not signed in');

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Session expired');
    }
    if (!payload.sid || !/^[a-f\d]{24}$/i.test(payload.sid)) throw new UnauthorizedException('Session expired');

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      select: {
        userId: true,
        revokedAt: true,
        expiresAt: true,
        user: { select: { id: true, email: true, name: true, role: true, active: true } },
      },
    });
    if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt < new Date() || !session.user.active) {
      throw new UnauthorizedException('Session expired');
    }
    const { id, email, name, role } = session.user;
    req.user = { id, email, name, role };
    return true;
  }
}

/** Global guard: enforces @Roles() when present. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (!roles?.length) return true;
    const user = ctx.switchToHttp().getRequest<Request>().user;
    if (!user) return true; // public route; AuthGuard already decided
    if (!roles.includes(user.role)) throw new ForbiddenException('You do not have access to this resource');
    return true;
  }
}
