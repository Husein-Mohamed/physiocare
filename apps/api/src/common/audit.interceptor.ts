import { CallHandler, ExecutionContext, HttpException, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { catchError, from, mergeMap, Observable, throwError } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { isAuditRead } from './auth.js';

/**
 * Records who did what and when for every write (and for reads marked @AuditRead).
 * Request bodies are never stored: they contain patient health information.
 *
 * The entry is saved before the response goes out. On serverless hosts a function can be paused as
 * soon as it responds, so a write left running in the background could be lost.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest<Request>();
    const isWrite = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
    if (!isWrite && !isAuditRead(this.reflector, ctx)) return next.handle();

    const write = (statusCode: number, result?: unknown): Promise<unknown> => {
      const route: string = (req.route?.path as string | undefined) ?? req.path;
      const entity = route.replace(/^\/?api\//, '').split('/')[0] || 'unknown';
      const resultObj = result as { id?: unknown; user?: { id?: string; name?: string } } | undefined;
      const entityId = (req.params?.id as string | undefined) ?? (typeof resultObj?.id === 'string' ? resultObj.id : null);
      const user = req.user ?? (resultObj?.user?.id ? { id: resultObj.user.id, name: resultObj.user.name } : undefined);

      return this.prisma.auditLog
        .create({
          data: {
            userId: user?.id ?? null,
            userName: user?.name ?? null,
            action: `${isWrite ? req.method : 'VIEW'} ${route}`,
            entity,
            entityId,
            statusCode,
            ip: req.ip ?? null,
            userAgent: req.headers['user-agent']?.slice(0, 300) ?? null,
          },
        })
        .catch((e: unknown) => this.logger.error('Failed to write audit log', e as Error));
    };

    return next.handle().pipe(
      mergeMap((result) => from(write(ctx.switchToHttp().getResponse<Response>().statusCode, result).then(() => result))),
      catchError((err: unknown) => from(write(err instanceof HttpException ? err.getStatus() : 500)).pipe(mergeMap(() => throwError(() => err)))),
    );
  }
}
