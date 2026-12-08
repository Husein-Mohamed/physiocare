import type { INestApplication } from '@nestjs/common';
import { createApp, createPatient, loginAll, me, patientInput, waitFor, type Agent } from './helpers.js';

let app: INestApplication;
let admin: Agent, amina: Agent, frontdesk: Agent;
let aminaId: string, adminId: string;

beforeAll(async () => {
  app = await createApp();
  ({ admin, amina, frontdesk } = await loginAll(app));
  aminaId = (await me(amina)).id;
  adminId = (await me(admin)).id;
});
afterAll(() => app?.close());

describe('registering patients', () => {
  it('front desk registers a patient and gets a sequential MRN', async () => {
    const a = await createPatient(frontdesk);
    const b = await createPatient(frontdesk);
    expect(a.mrn).toMatch(/^PT-\d{6}$/);
    expect(Number(b.mrn.slice(3))).toBe(Number(a.mrn.slice(3)) + 1);
  });

  it('validates required fields and formats', async () => {
    const res = await frontdesk.post('/api/patients').send({}).expect(400);
    expect(JSON.stringify(res.body)).toMatch(/firstName/);
    await frontdesk.post('/api/patients').send(patientInput({ email: 'not-an-email' })).expect(400);
    await frontdesk.post('/api/patients').send(patientInput({ gender: 'ROBOT' })).expect(400);
    await frontdesk.post('/api/patients').send(patientInput({ dateOfBirth: '2999-01-01' })).expect(400);
    await frontdesk.post('/api/patients').send(patientInput({ firstName: '   ' })).expect(400);
  });

  it('only an active physiotherapist can be the primary therapist', async () => {
    await createPatient(frontdesk, { primaryTherapistId: aminaId });
    const res = await frontdesk.post('/api/patients').send(patientInput({ primaryTherapistId: adminId })).expect(400);
    expect(res.body.message).toMatch(/physiotherapist/);
  });

  it('stores email in lower case', async () => {
    const res = await frontdesk.post('/api/patients').send(patientInput({ email: 'MiXeD.Case@Example.TEST' })).expect(201);
    expect(res.body.email).toBe('mixed.case@example.test');
  });
});

describe('finding and updating patients', () => {
  it('searches by name and filters by status, with paging', async () => {
    const lastName = `Findme${Date.now()}`;
    const p = await createPatient(frontdesk, { lastName });
    const res = await frontdesk.get(`/api/patients?search=${lastName.toLowerCase()}`).expect(200);
    expect(res.body.items.map((x: { id: string }) => x.id)).toEqual([p.id]);

    const page = await frontdesk.get('/api/patients?page=1&pageSize=2').expect(200);
    expect(page.body.items).toHaveLength(2);
    expect(page.body).toMatchObject({ page: 1, pageSize: 2 });
    expect(page.body.total).toBeGreaterThan(2);

    const inactive = await frontdesk.get('/api/patients?status=INACTIVE').expect(200);
    expect(inactive.body.items.every((x: { status: string }) => x.status === 'INACTIVE')).toBe(true);
  });

  it('updates details without touching other fields', async () => {
    const p = await createPatient(frontdesk, { occupation: 'Teacher' });
    const res = await frontdesk.patch(`/api/patients/${p.id}`).send({ phone: '+1 555 0199' }).expect(200);
    expect(res.body).toMatchObject({ phone: '+1 555 0199', occupation: 'Teacher', mrn: p.mrn });
  });

  it('records who opened a patient record in the audit log', async () => {
    const p = await createPatient(frontdesk);
    await amina.get(`/api/patients/${p.id}`).expect(200);
    const entry = await waitFor(async () => {
      const res = await admin.get('/api/audit-logs?entity=patients&pageSize=50').expect(200);
      return (res.body.items as { action: string; entityId: string; userId: string }[]).find(
        (e) => e.entityId === p.id && e.action.startsWith('VIEW') && e.userId === aminaId,
      );
    });
    expect(entry.action).toBe('VIEW /api/patients/:id');
  });

  it('records writes in the audit log, without the request body', async () => {
    const p = await createPatient(frontdesk, { medicalHistory: 'Very private history' });
    const entry = await waitFor(async () => {
      const res = await admin.get('/api/audit-logs?entity=patients&pageSize=50').expect(200);
      return (res.body.items as { action: string; entityId: string }[]).find((e) => e.entityId === p.id && e.action === 'POST /api/patients');
    });
    expect(JSON.stringify(entry)).not.toMatch(/Very private history/);
  });
});
