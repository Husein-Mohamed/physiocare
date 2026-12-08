/**
 * Browser tests: a production build of the web app on a test port, proxying /api to the test API.
 * Builds into apps/web/.next-e2e so your normal .next build is never replaced.
 */
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const web = join(resolve(import.meta.dirname, '..'), 'apps', 'web');
const env = {
  ...process.env,
  NEXT_DIST_DIR: '.next-e2e',
  API_URL: `http://127.0.0.1:${process.env.E2E_API_PORT ?? '4101'}`,
  NEXT_TELEMETRY_DISABLED: '1',
};
// Resolve Next the way the web app does (hoisted to the repo root by npm workspaces).
const nextBin = createRequire(join(web, 'package.json')).resolve('next/dist/bin/next');
const next = (args, opts) => [process.execPath, [nextBin, ...args], { cwd: web, env, ...opts }];

// A custom build folder makes Next add it to these two files; put them back as they were.
const keep = ['next-env.d.ts', 'tsconfig.json'].map((f) => [join(web, f), readFileSync(join(web, f))]);
const build = spawnSync(...next(['build'], { stdio: 'inherit' }));
for (const [file, content] of keep) writeFileSync(file, content);
if (build.status !== 0) process.exit(build.status ?? 1);

const server = spawn(...next(['start', '-p', process.env.E2E_WEB_PORT ?? '3101'], { stdio: 'inherit' }));
server.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.kill());
