/**
 * Browser tests: the API on a test port, backed by a throwaway seeded MongoDB.
 * Started by playwright.config.ts; never reads apps/api/.env.
 */
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { startTestMongo } from '../scripts/test-mongo.mjs';

const root = resolve(import.meta.dirname, '..');
const port = process.env.E2E_API_PORT ?? '4101';
const webOrigin = `http://localhost:${process.env.E2E_WEB_PORT ?? '3101'}`;

// Compile into a separate folder: `nest build` empties dist/, which a running dev API is using.
const apiDir = join(root, 'apps', 'api');
const tsc = createRequire(join(apiDir, 'package.json')).resolve('typescript/bin/tsc');
const build = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.build.json', '--outDir', '.e2e-dist', '--tsBuildInfoFile', '.e2e-dist/.tsbuildinfo'], { cwd: apiDir, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const db = await startTestMongo({ dbPath: join(tmpdir(), 'physiocare-browser-tests') });
const api = spawn(process.execPath, ['.e2e-dist/main.js'], {
  cwd: apiDir,
  stdio: 'inherit',
  env: {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    NODE_ENV: 'test',
    PORT: port,
    DATABASE_URL: db.url,
    CORS_ORIGINS: webOrigin,
    JWT_ACCESS_SECRET: 'browser-test-access-secret-0123456789abcdef',
    JWT_REFRESH_SECRET: 'browser-test-refresh-secret-0123456789abcdef',
  },
});

let stopping = false;
const shutdown = async (code = 0) => {
  if (stopping) return;
  stopping = true;
  api.kill();
  await db.stop();
  process.exit(code);
};
api.on('exit', (code) => void shutdown(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => void shutdown(0));
