import type { INestApplication } from '@nestjs/common';
import { createApp, login, loginAll, me, type Agent } from './helpers.js';

let app: INestApplication;
let admin: Agent, amina: Agent, frontdesk: Agent;
let adminId: string;

beforeAll(async () => {
  app = await createApp();
  ({ admin, amina, frontdesk } = await loginAll(app));
  adminId = (await me(admin)).id;
});
afterAll(() => app?.close());

const uniqueEmail = () => `user.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@clinic.test`;

describe('staff accounts', () => {
  it('creates staff with a strong password and never exposes the hash', async () => {
    const email = uniqueEmail();
    const res = await admin.post('/api/users').send({ name: 'New Physio', email, password: 'Strong-pass-42', role: 'THERAPIST' }).expect(201);
    expect(res.body).toMatchObject({ email, role: 'THERAPIST', active: true });
    expect(res.body).not.toHaveProperty('passwordHash');
    const list = await admin.get(`/api/users?search=${email}`).expect(200);
    expect(JSON.stringify(list.body)).not.toMatch(/passwordHash/);
    // A new therapist shows up for booking.
    const clinicians = await frontdesk.get('/api/users/clinicians').expect(200);
    expect(clinicians.body.map((c: { id: string }) => c.id)).toContain(res.body.id);
  });

  it('rejects weak passwords, bad roles and duplicate emails', async () => {
    const email = uniqueEmail();
    await admin.post('/api/users').send({ name: 'X', email, password: 'short', role: 'THERAPIST' }).expect(400);
    await admin.post('/api/users').send({ name: 'X', email, password: 'Strong-pass-42', role: 'SUPERUSER' }).expect(400);
    await admin.post('/api/users').send({ name: 'X', email, password: 'Strong-pass-42', role: 'RECEPTIONIST' }).expect(201);
    const dup = await admin.post('/api/users').send({ name: 'Y', email: email.toUpperCase(), password: 'Strong-pass-42', role: 'RECEPTIONIST' }).expect(409);
    expect(dup.body.message).toMatch(/already exists/);
  });

  it('an administrator cannot remove their own admin access', async () => {
    await admin.patch(`/api/users/${adminId}`).send({ role: 'RECEPTIONIST' }).expect(400);
    await admin.patch(`/api/users/${adminId}`).send({ active: false }).expect(400);
    await admin.get('/api/users').expect(200);
  });

  it('another administrator can be demoted while one remains', async () => {
    const email = uniqueEmail();
    const second = (await admin.post('/api/users').send({ name: 'Second Admin', email, password: 'Strong-pass-42', role: 'ADMIN' }).expect(201)).body;
    const res = await admin.patch(`/api/users/${second.id}`).send({ role: 'RECEPTIONIST' }).expect(200);
    expect(res.body.role).toBe('RECEPTIONIST');
    const demoted = await login(app, email, 'Strong-pass-42');
    await demoted.get('/api/users').expect(403);
  });
});

describe('clinic settings', () => {
  it('everyone can read them; only admins change them, with validation', async () => {
    const current = (await frontdesk.get('/api/settings').expect(200)).body;
    await admin.put('/api/settings').send({ ...current, currency: 'DOLLARS' }).expect(400);
    await admin.put('/api/settings').send({ ...current, taxRate: 150 }).expect(400);
    const res = await admin.put('/api/settings').send({ name: current.name, currency: 'eur', sessionFee: 75, taxRate: 5, paymentTermsDays: 14, defaultDurationMin: 45 }).expect(200);
    expect(res.body).toMatchObject({ currency: 'EUR', sessionFee: 75 });
    expect((await amina.get('/api/settings')).body.currency).toBe('EUR');
    // Restore for other tests.
    await admin.put('/api/settings').send({ name: current.name, currency: current.currency, sessionFee: current.sessionFee, taxRate: current.taxRate, paymentTermsDays: current.paymentTermsDays, defaultDurationMin: current.defaultDurationMin }).expect(200);
  });
});

describe('reports, dashboard and audit', () => {
  it('reports cover the requested months and reject silly ranges', async () => {
    const res = await admin.get('/api/reports/summary?months=6').expect(200);
    expect(JSON.stringify(res.body).length).toBeGreaterThan(50);
    await admin.get('/api/reports/summary?months=1').expect(400);
    await admin.get('/api/reports/summary?months=99').expect(400);
  });

  it('the dashboard loads for every role', async () => {
    for (const a of [admin, amina, frontdesk]) await a.get('/api/dashboard').expect(200);
  });

  it('the audit log pages and filters by area', async () => {
    const res = await admin.get('/api/audit-logs?entity=auth&pageSize=5').expect(200);
    expect(res.body.items.length).toBeLessThanOrEqual(5);
    expect(res.body.items.every((e: { entity: string }) => e.entity === 'auth')).toBe(true);
    expect(res.body.total).toBeGreaterThan(0);
  });
});
