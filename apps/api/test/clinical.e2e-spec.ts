import type { INestApplication } from '@nestjs/common';
import { book, complete, createApp, createPatient, loginAll, me, slot, type Agent } from './helpers.js';

const BASE = 100;
let app: INestApplication;
let admin: Agent, amina: Agent, daniel: Agent, frontdesk: Agent;
let aminaId: string, danielId: string;

beforeAll(async () => {
  app = await createApp();
  ({ admin, amina, daniel, frontdesk } = await loginAll(app));
  aminaId = (await me(amina)).id;
  danielId = (await me(daniel)).id;
});
afterAll(() => app?.close());

const planInput = (patientId: string, extra: Record<string, unknown> = {}) => ({
  patientId,
  diagnosis: 'Patellofemoral pain',
  bodyRegion: 'KNEE',
  startDate: '2031-01-05',
  plannedSessions: 8,
  frequency: 'Twice weekly',
  goals: [{ description: 'Climb stairs pain-free' }],
  ...extra,
});
const fullSoap = { subjective: 'Knee sore on stairs', objective: 'ROM 0-120', assessment: 'Improving', plan: 'Progress loading' };

describe('treatment plans', () => {
  it('a physiotherapist creates a plan and becomes the responsible clinician', async () => {
    const p = await createPatient(frontdesk);
    const res = await amina.post('/api/treatment-plans').send(planInput(p.id)).expect(201);
    expect(res.body.therapistId).toBe(aminaId);
    expect(res.body.goals[0]).toMatchObject({ description: 'Climb stairs pain-free', status: 'NOT_STARTED' });
    const list = await admin.get(`/api/treatment-plans/patient/${p.id}`).expect(200);
    expect(list.body).toHaveLength(1);
  });

  it('rejects an end date before the start and bad session counts', async () => {
    const p = await createPatient(frontdesk);
    await amina.post('/api/treatment-plans').send(planInput(p.id, { endDate: '2030-01-01' })).expect(400);
    await amina.post('/api/treatment-plans').send(planInput(p.id, { plannedSessions: 0 })).expect(400);
  });

  it('updates goals and status', async () => {
    const p = await createPatient(frontdesk);
    const plan = (await amina.post('/api/treatment-plans').send(planInput(p.id)).expect(201)).body;
    const res = await amina
      .patch(`/api/treatment-plans/${plan.id}`)
      .send({ status: 'ON_HOLD', goals: [{ description: 'Climb stairs pain-free', status: 'ACHIEVED' }] })
      .expect(200);
    expect(res.body.status).toBe('ON_HOLD');
    expect(res.body.goals[0].status).toBe('ACHIEVED');
  });
});

describe('clinical notes', () => {
  it('drafts, signs and then locks a note', async () => {
    const p = await createPatient(frontdesk);
    const note = (await amina.post('/api/notes').send({ patientId: p.id, sessionDate: '2031-02-01', ...fullSoap, painLevel: 4 }).expect(201)).body;
    expect(note.therapistId).toBe(aminaId);
    expect(note.signedAt).toBeNull();

    const unsigned = await amina.get('/api/notes/unsigned').expect(200);
    expect(unsigned.body.map((n: { id: string }) => n.id)).toContain(note.id);

    const signed = await amina.post(`/api/notes/${note.id}/sign`).expect(200);
    expect(signed.body.signedAt).toBeTruthy();

    const edit = await amina.patch(`/api/notes/${note.id}`).send({ plan: 'changed' }).expect(400);
    expect(edit.body.message).toMatch(/locked/);
    await amina.post(`/api/notes/${note.id}/sign`).expect(400);
    await amina.delete(`/api/notes/${note.id}`).expect(400);
  });

  it('cannot be signed until every SOAP section is written', async () => {
    const p = await createPatient(frontdesk);
    const note = (await amina.post('/api/notes').send({ patientId: p.id, sessionDate: '2031-02-02', subjective: 'Only this' }).expect(201)).body;
    const res = await amina.post(`/api/notes/${note.id}/sign`).expect(400);
    expect(res.body.message).toMatch(/missing: objective, assessment, plan/);
  });

  it('only the author can edit, sign or delete a draft', async () => {
    const p = await createPatient(frontdesk);
    const note = (await amina.post('/api/notes').send({ patientId: p.id, sessionDate: '2031-02-03', ...fullSoap }).expect(201)).body;
    await daniel.patch(`/api/notes/${note.id}`).send({ plan: 'x' }).expect(403);
    await daniel.post(`/api/notes/${note.id}/sign`).expect(403);
    await daniel.delete(`/api/notes/${note.id}`).expect(403);
    // Other clinicians and administrators may still read it.
    await daniel.get(`/api/notes/${note.id}`).expect(200);
    await admin.get(`/api/notes/patient/${p.id}`).expect(200);
    // The author can delete a draft.
    await amina.delete(`/api/notes/${note.id}`).expect(204);
    await amina.get(`/api/notes/${note.id}`).expect(404);
  });

  it('links to a visit of the same patient, once', async () => {
    const [p, other] = [await createPatient(frontdesk), await createPatient(frontdesk)];
    const appt = await book(frontdesk, { patientId: p.id, therapistId: aminaId, ...slot(BASE, 1, 9) });
    await amina.post('/api/notes').send({ patientId: other.id, sessionDate: '2031-02-04', appointmentId: appt.id }).expect(400);
    await amina.post('/api/notes').send({ patientId: p.id, sessionDate: '2031-02-04', appointmentId: appt.id }).expect(201);
    const dup = await amina.post('/api/notes').send({ patientId: p.id, sessionDate: '2031-02-04', appointmentId: appt.id }).expect(409);
    expect(dup.body.message).toMatch(/already has a clinical note/);
  });

  it('validates pain level', async () => {
    const p = await createPatient(frontdesk);
    await amina.post('/api/notes').send({ patientId: p.id, sessionDate: '2031-02-05', painLevel: 11 }).expect(400);
  });
});

describe('exercise library and home programmes', () => {
  const exercise = (name: string) => ({
    name,
    instructions: 'Slow and controlled',
    bodyRegion: 'KNEE',
    category: 'STRENGTH',
    difficulty: 'BEGINNER',
    defaultSets: 3,
    defaultReps: 10,
  });

  it('adds, edits, filters and archives exercises', async () => {
    const name = `Wall sit ${Date.now()}`;
    const ex = (await amina.post('/api/exercises').send(exercise(name)).expect(201)).body;
    await amina.patch(`/api/exercises/${ex.id}`).send({ difficulty: 'INTERMEDIATE' }).expect(200);
    const found = await amina.get(`/api/exercises?category=STRENGTH&search=${encodeURIComponent(name)}`).expect(200);
    expect(found.body.items.map((e: { id: string }) => e.id)).toEqual([ex.id]);

    await amina.delete(`/api/exercises/${ex.id}`).expect(204);
    const after = await amina.get(`/api/exercises?search=${encodeURIComponent(name)}`).expect(200);
    expect(after.body.items).toHaveLength(0);
  });

  it('accepts only http(s) video links (no javascript: or data: links)', async () => {
    for (const videoUrl of ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'not a url']) {
      await amina.post('/api/exercises').send({ ...exercise('Bad video'), videoUrl }).expect(400);
    }
    await amina.post('/api/exercises').send({ ...exercise(`Good video ${Date.now()}`), videoUrl: 'https://www.youtube.com/watch?v=abc' }).expect(201);
  });

  it('builds a home programme, but not from archived exercises', async () => {
    const p = await createPatient(frontdesk);
    const ex = (await amina.post('/api/exercises').send(exercise(`Bridge ${Date.now()}`)).expect(201)).body;
    const prog = await amina
      .post('/api/programs')
      .send({ patientId: p.id, title: 'Knee home plan', items: [{ exerciseId: ex.id, sets: 3, reps: 12 }] })
      .expect(201);
    const list = await amina.get(`/api/programs/patient/${p.id}`).expect(200);
    expect(list.body.map((x: { id: string }) => x.id)).toContain(prog.body.id);

    await amina.post('/api/programs').send({ patientId: p.id, title: 'Empty', items: [] }).expect(400);
    await amina.delete(`/api/exercises/${ex.id}`).expect(204);
    const res = await amina.post('/api/programs').send({ patientId: p.id, title: 'Old', items: [{ exerciseId: ex.id }] }).expect(400);
    expect(res.body.message).toMatch(/no longer exist/);
  });

  it('refuses linking a programme to another patient’s plan', async () => {
    const [p, other] = [await createPatient(frontdesk), await createPatient(frontdesk)];
    const plan = (await amina.post('/api/treatment-plans').send(planInput(other.id)).expect(201)).body;
    const ex = (await amina.get('/api/exercises?pageSize=1').expect(200)).body.items[0];
    await amina.post('/api/programs').send({ patientId: p.id, planId: plan.id, title: 'Wrong plan', items: [{ exerciseId: ex.id }] }).expect(400);
  });
});

describe('progress report and discharge', () => {
  it('summarises the episode of care', async () => {
    const p = await createPatient(frontdesk);
    await amina.post('/api/treatment-plans').send(planInput(p.id)).expect(201);
    const appt = await book(frontdesk, { patientId: p.id, therapistId: aminaId, ...slot(BASE, 2, 9) });
    await complete(frontdesk, appt.id);
    const note = (await amina.post('/api/notes').send({ patientId: p.id, appointmentId: appt.id, sessionDate: '2031-04-01', ...fullSoap }).expect(201)).body;
    // Drafts stay out of the report until signed.
    expect((await amina.get(`/api/patients/${p.id}/progress-report`).expect(200)).body.latestAssessment).toBeNull();
    await amina.post(`/api/notes/${note.id}/sign`).expect(200);
    const res = await amina.get(`/api/patients/${p.id}/progress-report`).expect(200);
    expect(res.body.latestAssessment).toBe('Improving');
    expect(res.body.generatedAt).toBeTruthy();
  });

  it('closes plans, ends programmes and cancels future visits in one step', async () => {
    const p = await createPatient(frontdesk);
    await amina.post('/api/treatment-plans').send(planInput(p.id)).expect(201);
    const ex = (await amina.get('/api/exercises?pageSize=1').expect(200)).body.items[0];
    await amina.post('/api/programs').send({ patientId: p.id, title: 'Home', items: [{ exerciseId: ex.id }] }).expect(201);
    const appt = await book(frontdesk, { patientId: p.id, therapistId: danielId, ...slot(BASE, 3, 9) });

    const res = await amina.post(`/api/patients/${p.id}/discharge`).expect(200);
    expect(res.body).toEqual({ plansClosed: 1, programsEnded: 1, appointmentsCancelled: 1 });

    const after = await frontdesk.get(`/api/appointments/${appt.id}`).expect(200);
    expect(after.body).toMatchObject({ status: 'CANCELLED', cancellationReason: 'Patient discharged' });
    expect((await frontdesk.get(`/api/patients/${p.id}`)).body.status).toBe('DISCHARGED');
    await amina.post(`/api/patients/${p.id}/discharge`).expect(400);
  });
});
