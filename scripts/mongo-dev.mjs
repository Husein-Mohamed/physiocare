#!/usr/bin/env node
/**
 * Starts a local single-node MongoDB replica set for development.
 *
 * Prisma requires a replica set (it uses transactions), so a plain standalone
 * `mongod` is not enough. This script runs a *separate* mongod on its own port
 * with its data under ./.mongo-data, leaving any system MongoDB service alone.
 *
 *   npm run db                 # start (Ctrl+C to stop)
 *
 * Env overrides: MONGOD_PATH, MONGO_PORT (default 27018).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MongoClient } from 'mongodb';

const root = resolve(import.meta.dirname, '..');
const port = Number(process.env.MONGO_PORT ?? 27018);
const dbPath = join(root, '.mongo-data');

function findMongod() {
  if (process.env.MONGOD_PATH) return process.env.MONGOD_PATH;
  const onPath = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['mongod'], { encoding: 'utf8' });
  if (onPath.status === 0) return onPath.stdout.split(/\r?\n/)[0].trim();
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\MongoDB\\Server';
    if (existsSync(base)) {
      const versions = readdirSync(base).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      for (const v of versions) {
        const exe = join(base, v, 'bin', 'mongod.exe');
        if (existsSync(exe)) return exe;
      }
    }
  }
  return null;
}

const mongod = findMongod();
if (!mongod) {
  console.error('mongod not found. Install MongoDB Community Server, set MONGOD_PATH, or use Docker / Atlas (see README).');
  process.exit(1);
}

mkdirSync(dbPath, { recursive: true });
console.log(`▶ ${mongod}\n  replica set rs0 on 127.0.0.1:${port}, data in ${dbPath}`);

const child = spawn(mongod, ['--replSet', 'rs0', '--port', String(port), '--bind_ip', '127.0.0.1', '--dbpath', dbPath, '--quiet'], {
  stdio: ['ignore', 'ignore', 'inherit'],
});
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));

// Initiate the replica set once mongod accepts connections (idempotent).
const client = new MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, { serverSelectionTimeoutMS: 1000 });
for (let attempt = 0; attempt < 30; attempt++) {
  try {
    await client.connect();
    const admin = client.db('admin');
    try {
      await admin.command({ replSetGetStatus: 1 });
    } catch (e) {
      if (e.codeName !== 'NotYetInitialized') throw e;
      await admin.command({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
      console.log('  replica set initiated');
    }
    // Wait until this node is primary.
    for (let i = 0; i < 30; i++) {
      const hello = await admin.command({ hello: 1 });
      if (hello.isWritablePrimary) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    console.log(`✔ ready — DATABASE_URL=mongodb://127.0.0.1:${port}/physiocare?replicaSet=rs0`);
    await client.close();
    break;
  } catch (e) {
    if (attempt === 29) {
      console.error('Could not initialise the replica set:', e.message);
      child.kill();
      process.exit(1);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}
