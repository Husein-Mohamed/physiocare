/**
 * Throwaway MongoDB for the automated tests.
 *
 * Starts a private single-node replica set (Prisma needs transactions) on a free local port,
 * with its data in a temp folder, creates the schema and loads the demo seed. `stop()` kills it
 * and deletes the folder. Nothing here ever reads .env, so tests cannot touch a real database.
 *
 *   import { startTestMongo } from '../../scripts/test-mongo.mjs';
 *   const db = await startTestMongo();   // db.url, db.stop()
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { MongoClient } from 'mongodb';

const root = resolve(import.meta.dirname, '..');
const apiDir = join(root, 'apps', 'api');
export const TEST_DB_NAME = 'physiocare_e2e';

/** The tests only ever run against a database on this machine. */
export function assertLocalTestDb(url) {
  if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/physiocare_e2e\?/.test(url ?? '')) {
    throw new Error(`Refusing to run tests against ${url ? 'a non-test database' : 'no database'}. Tests use a throwaway local MongoDB only.`);
  }
}

function findMongod() {
  if (process.env.MONGOD_PATH) return process.env.MONGOD_PATH;
  const onPath = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['mongod'], { encoding: 'utf8' });
  if (onPath.status === 0) return onPath.stdout.split(/\r?\n/)[0].trim();
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\MongoDB\\Server';
    if (existsSync(base)) {
      for (const v of readdirSync(base).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))) {
        const exe = join(base, v, 'bin', 'mongod.exe');
        if (existsSync(exe)) return exe;
      }
    }
  }
  throw new Error('mongod not found. Install MongoDB Community Server or set MONGOD_PATH to run the tests.');
}

function freePort() {
  return new Promise((ok, fail) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', fail);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => ok(port));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs a command with a clean, explicit environment (no inherited DATABASE_URL, no .env). */
function run(cmd, args, env) {
  const res = spawnSync(cmd, args, { cwd: apiDir, env, encoding: 'utf8', shell: cmd === 'npx' && process.platform === 'win32' });
  if (res.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${res.stdout}\n${res.stderr}`);
}

/**
 * @param {{ seed?: boolean, dbPath?: string }} [options] dbPath: a fixed folder (emptied first), for
 *   runners that may kill this process before stop() runs; defaults to a fresh temp folder.
 */
export async function startTestMongo({ seed = true, dbPath: fixedPath } = {}) {
  const port = await freePort();
  if (fixedPath) {
    rmSync(fixedPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    mkdirSync(fixedPath, { recursive: true });
  }
  const dbPath = fixedPath ?? mkdtempSync(join(tmpdir(), 'physiocare-test-'));
  const child = spawn(findMongod(), ['--replSet', 'rs0', '--port', String(port), '--bind_ip', '127.0.0.1', '--dbpath', dbPath, '--quiet'], {
    stdio: 'ignore',
  });
  let exited = false;
  child.on('exit', () => (exited = true));

  const stop = async () => {
    if (!exited) {
      child.kill();
      for (let i = 0; i < 50 && !exited; i++) await sleep(100);
    }
    rmSync(dbPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };

  try {
    const client = new MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, { serverSelectionTimeoutMS: 1000 });
    for (let attempt = 0; ; attempt++) {
      try {
        await client.connect();
        break;
      } catch (e) {
        if (exited || attempt > 40) throw new Error(`mongod did not start: ${e.message}`);
        await sleep(250);
      }
    }
    const admin = client.db('admin');
    await admin.command({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
    for (let i = 0; i < 80 && !(await admin.command({ hello: 1 })).isWritablePrimary; i++) await sleep(250);
    await client.close();

    const url = `mongodb://127.0.0.1:${port}/${TEST_DB_NAME}?replicaSet=rs0&serverSelectionTimeoutMS=5000`;
    assertLocalTestDb(url);

    // Only what the tools need, so nothing from the developer's shell or .env leaks in.
    const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, NODE_ENV: 'test', DATABASE_URL: url };
    run('npx', ['prisma', 'db', 'push', '--skip-generate'], env);
    if (seed) run(process.execPath, ['--experimental-strip-types', '--no-warnings', 'prisma/seed.ts'], env);

    return { url, port, stop };
  } catch (e) {
    await stop();
    throw e;
  }
}
