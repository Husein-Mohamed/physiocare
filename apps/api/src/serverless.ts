import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Express } from 'express';
import { AppModule } from './app.module.js';
import { configureApp } from './setup.js';

/**
 * The API as a plain Express app, for serverless hosts (Vercel) that call the app per request
 * instead of letting it listen on a port. Same setup as main.ts. See ../server.mjs.
 */
export async function createExpressApp(): Promise<Express> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });
  configureApp(app);
  await app.init();
  return app.getHttpAdapter().getInstance() as Express;
}
