import { inject } from 'vitest';
// @ts-expect-error plain ESM helper shared with the browser tests
import { assertLocalTestDb } from '../../../scripts/test-mongo.mjs';

// Runs in each test worker before any test file is imported. Replaces, never merges with, real settings.
const databaseUrl = inject('databaseUrl');
(assertLocalTestDb as (url: string) => void)(databaseUrl);
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: databaseUrl,
  CORS_ORIGINS: 'http://localhost:3000',
  JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef0123456789',
  JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef012345678',
  ACCESS_TTL_MINUTES: '15',
  REFRESH_TTL_DAYS: '7',
});
