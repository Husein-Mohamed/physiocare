import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { agent, createApp, loginAll, MISSING_ID, type Agent } from './helpers.js';

type Who = 'admin' | 'therapist' | 'frontdesk';
const ALL: Who[] = ['admin', 'therapist', 'frontdesk'];

let app: INestApplication;
let as: Record<Who, Agent>;
let patientId: string;

beforeAll(async () => {
  app = await createApp();
  const s = await loginAll(app);
  as = { admin: s.admin, therapist: s.amina, frontdesk: s.frontdesk };
  patientId = (await as.admin.get('/api/patients?pageSize=1').expect(200)).body.items[0].id;
});
afterAll(() => app?.close());

describe('who can read what', () => {
  const week = `from=${new Date().toISOString()}&to=${new Date(Date.now() + 7 * 864e5).toISOString()}`;
  const routes: [string, Who[]][] = [
    ['/api/dashboard', ALL],
    ['/api/patients', ALL],
    ['/api/patients/:pid', ALL],
    [`/api/appointments?${week}`, ALL],
    ['/api/users/clinicians', ALL],
    ['/api/settings', ALL],
    ['/api/users', ['admin']],
    ['/api/reports/summary', ['admin']],
    ['/api/audit-logs', ['admin']],
    ['/api/invoices', ['admin', 'frontdesk']],
    ['/api/invoices/unbilled/:pid', ['admin', 'frontdesk']],
    ['/api/exercises', ['admin', 'therapist']],
    ['/api/treatment-plans/patient/:pid', ['admin', 'therapist']],
    ['/api/notes/patient/:pid', ['admin', 'therapist']],
    ['/api/programs/patient/:pid', ['admin', 'therapist']],
    ['/api/patients/:pid/progress-report', ['admin', 'therapist']],
    ['/api/notes/unsigned', ['therapist']],
  ];

  for (const [route, allowed] of routes) {
    for (const who of ALL) {
      const ok = allowed.includes(who);
      it(`${who} ${ok ? 'can' : 'cannot'} GET ${route.split('?')[0]}`, async () => {
        await as[who].get(route.replace(':pid', patientId)).expect(ok ? 200 : 403);
      });
    }
  }
});

describe('who can change what', () => {
  // Role checks run before validation, so an empty body is enough to prove the door is shut.
  const forbidden: [Who, 'post' | 'put' | 'patch', string][] = [
    ['frontdesk', 'post', '/api/notes'],
    ['frontdesk', 'post', '/api/treatment-plans'],
    ['frontdesk', 'post', '/api/exercises'],
    ['frontdesk', 'post', '/api/programs'],
    ['frontdesk', 'post', '/api/patients/:pid/discharge'],
    ['frontdesk', 'put', '/api/settings'],
    ['frontdesk', 'post', '/api/users'],
    ['therapist', 'post', '/api/invoices'],
    ['therapist', 'put', '/api/settings'],
    ['therapist', 'post', '/api/users'],
    ['therapist', 'patch', `/api/users/${MISSING_ID}`],
    // Clinical notes and plans are written by physiotherapists only, not even administrators.
    ['admin', 'post', '/api/notes'],
    ['admin', 'post', '/api/treatment-plans'],
    ['admin', 'post', '/api/programs'],
  ];
  for (const [who, method, route] of forbidden) {
    it(`${who} cannot ${method.toUpperCase()} ${route}`, async () => {
      await as[who][method](route.replace(':pid', patientId)).send({}).expect(403);
    });
  }
});

describe('hardening', () => {
  it('health check is public and reports the database', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('sends security headers and hides the framework', async () => {
    const res = await request(app.getHttpServer()).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('only allows the configured browser origin', async () => {
    const good = await request(app.getHttpServer()).options('/api/patients').set('Origin', 'http://localhost:3000').set('Access-Control-Request-Method', 'GET');
    expect(good.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    const evil = await request(app.getHttpServer()).options('/api/patients').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'GET');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects malformed ids, and answers 404 for missing records', async () => {
    await as.admin.get('/api/patients/not-an-id').expect(400);
    await as.admin.get('/api/patients/123').expect(400);
    await as.admin.get(`/api/patients/${MISSING_ID}`).expect(404);
    await as.admin.get(`/api/invoices/${MISSING_ID}`).expect(404);
  });

  it('blocks NoSQL operator injection in sign-in and filters', async () => {
    await agent(app).post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } }).expect(400);
    // Bracketed query keys are not parsed into operators at all: they are ignored, never applied.
    const all = (await as.admin.get('/api/patients').expect(200)).body.total;
    for (const q of ['status[$ne]=ACTIVE', 'therapistId[$ne]=x', 'search[$regex]=.*']) {
      const res = await as.admin.get(`/api/patients?${q}`);
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(all);
    }
    await as.admin.get('/api/patients?status=ACTIVE&status=INACTIVE').expect(400);
  });

  it('ignores fields the client is not allowed to set', async () => {
    const res = await as.frontdesk
      .post('/api/patients')
      .send({ firstName: 'Mass', lastName: 'Assign', dateOfBirth: '1990-01-01', gender: 'MALE', phone: '1', mrn: 'PT-HACKED', status: 'DISCHARGED' })
      .expect(201);
    expect(res.body.mrn).not.toBe('PT-HACKED');
    expect(res.body.status).toBe('ACTIVE');
  });

  it('returns 404 for unknown routes', async () => {
    await as.admin.get('/api/does-not-exist').expect(404);
  });
});
