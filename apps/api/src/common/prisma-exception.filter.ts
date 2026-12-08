import { ArgumentsHost, Catch, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

/** Maps Prisma errors to meaningful HTTP responses instead of opaque 500s. */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const send = (statusCode: number, message: string) =>
      res.status(statusCode).json({ statusCode, message, error: HttpStatus[statusCode] });

    switch (exception.code) {
      case 'P2002': {
        const target = (exception.meta?.target as string | string[] | undefined) ?? 'field';
        const field = (Array.isArray(target) ? target.join(', ') : target).replace(/_key$/, '').split('_').pop();
        return send(HttpStatus.CONFLICT, `A record with this ${field} already exists`);
      }
      case 'P2025':
        return send(HttpStatus.NOT_FOUND, 'Record not found');
      case 'P2003':
      case 'P2014':
        return send(HttpStatus.CONFLICT, 'This record is referenced by other records and cannot be changed');
      case 'P2023':
        return send(HttpStatus.BAD_REQUEST, 'Malformed id');
      case 'P2034':
        return send(HttpStatus.CONFLICT, 'Another change was made at the same time. Please try again.');
      case 'P1001':
      case 'P2010':
        // P2010 also covers other raw failures; only treat MongoDB server-selection timeouts as an outage.
        if (exception.code === 'P1001' || /server selection timeout/i.test(exception.message)) {
          this.logger.error('MongoDB is unreachable. Is `npm run db` running?');
          return send(HttpStatus.SERVICE_UNAVAILABLE, 'The database is unavailable. Please try again in a moment.');
        }
        this.logger.error(`Unhandled Prisma error ${exception.code}`, exception.stack);
        return super.catch(exception, host);
      default:
        this.logger.error(`Unhandled Prisma error ${exception.code}`, exception.stack);
        return super.catch(exception, host);
    }
  }
}
