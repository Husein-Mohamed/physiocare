import { StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { Env } from './config/env.js';

/** HTTP setup shared by the server (main.ts) and the end-to-end tests, so tests exercise the real thing. */
export function configureApp(app: NestExpressApplication) {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.setGlobalPrefix('api');
  app.set('trust proxy', 1); // correct client IPs behind the Next.js proxy / load balancer
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
  });
  // Validates every @Body/@Query/@Param that declares a Zod schema (from @physio/shared).
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  return app;
}
