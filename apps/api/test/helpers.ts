import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/setup.js';

/** Seeded demo accounts (apps/api/prisma/seed.ts). */
export const PASSWORD = 'Physio2026!';
export const USERS = {
  admin: 'admin@physiocare.dev',
  amina: 'amina@physiocare.dev', // physiotherapist
  daniel: 'daniel@physiocare.dev', // physiotherapist
  frontdesk: 'frontdesk@physiocare.dev', // receptionist
} as const;

export type Agent = ReturnType<typeof request.agent>;

/** Boots the real AppModule with the same HTTP setup as production (prefix, helmet, cookies, validation). */
export async function createApp(): Promise<INestApplication> {
  if (!process.env.DATABASE_URL?.startsWith('mongodb://127.0.0.1:')) throw new Error('Tests must run against the local test database');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  configureApp(app);
  await app.init();
  return app;
}

// Each signed-in agent gets its own client address, so per-IP rate limits don't spill between tests.
let ipSeq = 0;
export const nextIp = () => `10.20.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`;

/** A cookie-keeping client, like a browser. */
export function agent(app: INestApplication, ip = nextIp()): Agent {
  return request.agent(app.getHttpServer()).set('X-Forwarded-For', ip) as Agent;
}

export async function login(app: INestApplication, email: string, password = PASSWORD): Promise<Agent> {
  const a = agent(app);
  const res = await a.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`Login as ${email} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return a;
}

/** Signs in as every seeded role. */
export async function loginAll(app: INestApplication) {
  const [admin, amina, daniel, frontdesk] = await Promise.all([
    login(app, USERS.admin),
    login(app, USERS.amina),
    login(app, USERS.daniel),
    login(app, USERS.frontdesk),
  ]);
  return { admin, amina, daniel, frontdesk };
}

export async function me(a: Agent): Promise<{ id: string; name: string; role: string }> {
  const res = await a.get('/api/auth/me').expect(200);
  return res.body as { id: string; name: string; role: string };
}

/** Cookie values set by a response, keyed by name. */
export function cookies(res: request.Response): Record<string, string> {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return Object.fromEntries((raw ?? []).map((c) => [c.split('=')[0], c]));
}

let patientSeq = 0;
export function patientInput(overrides: Record<string, unknown> = {}) {
  patientSeq++;
  return {
    firstName: 'Test',
    lastName: `Patient${Date.now().toString(36)}${patientSeq}`,
    dateOfBirth: '1988-04-12',
    gender: 'FEMALE',
    phone: '+1 555 0100',
    email: `patient${patientSeq}.${Date.now()}@example.test`,
    ...overrides,
  };
}

export async function createPatient(a: Agent, overrides: Record<string, unknown> = {}): Promise<{ id: string; mrn: string }> {
  const res = await a.post('/api/patients').send(patientInput(overrides));
  if (res.status !== 201) throw new Error(`Create patient failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { id: string; mrn: string };
}

/**
 * A time far in the future, clear of the seeded schedule. Each test file passes its own `base`
 * day so files never book the same therapist at the same time.
 */
export function at(base: number, day: number, hour: number, minute = 0) {
  const d = new Date(Date.UTC(2031, 0, 1 + base + day, hour, minute));
  return d.toISOString();
}
export const slot = (base: number, day: number, hour: number, minutes = 45) => ({
  startsAt: at(base, day, hour),
  endsAt: at(base, day, hour, minutes),
});

export async function book(a: Agent, body: Record<string, unknown>): Promise<{ id: string; status: string }> {
  const res = await a.post('/api/appointments').send({ type: 'FOLLOW_UP', ...body });
  if (res.status !== 201) throw new Error(`Booking failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { id: string; status: string };
}

/** Walks an appointment through check-in to completed, as at the front desk. */
export async function complete(a: Agent, id: string) {
  await a.patch(`/api/appointments/${id}/status`).send({ status: 'CHECKED_IN' }).expect(200);
  await a.patch(`/api/appointments/${id}/status`).send({ status: 'COMPLETED' }).expect(200);
}

/** Audit entries are written just after the response; wait briefly for one to appear. */
export async function waitFor<T>(fn: () => Promise<T | undefined | null | false>, ms = 3000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('Timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 100));
  }
}

export const MISSING_ID = '0123456789abcdef01234567';
