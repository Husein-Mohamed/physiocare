/**
 * One-time setup of a fresh production database: creates the indexes (unique emails, MRNs,
 * invoice numbers…) and the first administrator account.
 *
 * Safe by design: it never deletes or changes existing data, refuses a database that holds
 * another app's collections, and does nothing if an administrator already exists.
 *
 *   1. cp .env.production.example .env.production   (apps/api; never commit it)
 *   2. fill in DATABASE_URL and the ADMIN_* values
 *   3. npm run db:setup:prod -w @physio/api
 *   4. delete ADMIN_PASSWORD from .env.production, and change it after your first sign-in
 *
 * Runs with Node's built-in TypeScript type stripping (no enums or parameter properties here).
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { spawnSync } from 'node:child_process';

const OWN_COLLECTIONS = new Set([
  'users',
  'sessions',
  'patients',
  'appointments',
  'treatment_plans',
  'clinical_notes',
  'exercises',
  'exercise_programs',
  'invoices',
  'counters',
  'audit_logs',
  'clinic_settings',
]);

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

const url = process.env.DATABASE_URL ?? '';
const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
const name = (process.env.ADMIN_NAME ?? '').trim();
const password = process.env.ADMIN_PASSWORD ?? '';

if (!url) fail('DATABASE_URL is not set. Copy .env.production.example to .env.production and fill it in.');
const dbName = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(url)?.[1];
if (!dbName) fail('DATABASE_URL must name a database, e.g. mongodb+srv://…/physiocare_prod?retryWrites=true');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Set ADMIN_EMAIL to the first administrator’s email.');
if (!name) fail('Set ADMIN_NAME to the first administrator’s name.');
if (password.length < 12 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
  fail('ADMIN_PASSWORD must be at least 12 characters with a letter and a number.');
}
if (password === 'Physio2026!') fail('That is the public demo password. Choose your own.');

const host = /@([^/?]+)/.exec(url)?.[1] ?? 'local';
console.log(`Setting up database "${dbName}" on ${host}`);

const prisma = new PrismaClient();
try {
  const res = (await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true })) as {
    cursor: { firstBatch: { name: string }[] };
  };
  const foreign = res.cursor.firstBatch.map((c) => c.name).filter((n) => !OWN_COLLECTIONS.has(n) && !n.startsWith('system.'));
  if (foreign.length) {
    fail(`"${dbName}" contains collections that don't belong to PhysioCare (${foreign.join(', ')}). Use a dedicated database.`);
  }

  console.log('• Creating indexes (prisma db push)…');
  const push = spawnSync('npx', ['prisma', 'db', 'push', '--skip-generate'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, DATABASE_URL: url },
  });
  if (push.status !== 0) fail('prisma db push failed (see above).');

  const admins = await prisma.user.count({ where: { role: 'ADMIN' } });
  if (admins > 0) {
    console.log(`• ${admins} administrator account(s) already exist; not creating another.`);
  } else {
    await prisma.user.create({
      data: { email, name, role: 'ADMIN', passwordHash: await bcrypt.hash(password, 12) },
    });
    console.log(`• Created administrator ${email}.`);
  }
  console.log('\n✔ Done. Remove ADMIN_PASSWORD from .env.production and change the password after signing in.\n');
} finally {
  await prisma.$disconnect();
}
