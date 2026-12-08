import type { INestApplication } from '@nestjs/common';
import { book, createApp, createPatient, loginAll, me, slot, type Agent } from './helpers.js';

const BASE = 0; // this file's block of future days
let app: INestApplication;
let admin: Agent, frontdesk: Agent;
let aminaId: string, danielId: string, adminId: string;

beforeAll(async () => {
  app = await createApp();
  const s = await loginAll(app);
  ({ admin, frontdesk } = s);
  aminaId = (await me(s.amina)).id;
  danielId = (await me(s.daniel)).id;
  adminId = (await me(admin)).id;
});
afterAll(() => app?.close());

describe('booking', () => {
  it('books a visit and lists it in the schedule', async () => {
    const p = await createPatient(frontdesk);
    const appt = await book(frontdesk, { patientId: p.id, therapistId: aminaId, ...slot(BASE, 1, 9), room: 'Room 2' });
    expect(appt.status).toBe('SCHEDULED');

    const from = slot(BASE, 1, 0).startsAt;
    const to = slot(BASE, 2, 0).startsAt;
    const res = await frontdesk.get(`/api/appointments?from=${from}&to=${to}&therapistId=${aminaId}`).expect(200);
    expect(res.body.map((a: { id: string }) => a.id)).toContain(appt.id);
  });

  it('validates times', async () => {
    const p = await createPatient(frontdesk);
    const base = { patientId: p.id, therapistId: aminaId, type: 'FOLLOW_UP' };
    const s = slot(BASE, 2, 9);
    await frontdesk.post('/api/appointments').send({ ...base, startsAt: s.endsAt, endsAt: s.startsAt }).expect(400);
    await frontdesk.post('/api/appointments').send({ ...base, startsAt: s.startsAt, endsAt: slot(BASE, 2, 18).startsAt }).expect(400); // > 8h
    await frontdesk.post('/api/appointments').send({ ...base, ...s, type: 'MASSAGE_PARTY' }).expect(400);
  });

  it('only books with an active physiotherapist', async () => {
    const p = await createPatient(frontdesk);
    const res = await frontdesk.post('/api/appointments').send({ patientId: p.id, therapistId: adminId, type: 'FOLLOW_UP', ...slot(BASE, 3, 9) }).expect(400);
    expect(res.body.message).toMatch(/physiotherapist/);
  });

  it('refuses double-booking the therapist', async () => {
    const [p1, p2] = [await createPatient(frontdesk), await createPatient(frontdesk)];
    const first = await book(frontdesk, { patientId: p1.id, therapistId: aminaId, ...slot(BASE, 4, 10) });
    const overlap = { startsAt: slot(BASE, 4, 10).startsAt.replace(':00:00', ':30:00'), endsAt: slot(BASE, 4, 11).startsAt };
    const res = await frontdesk.post('/api/appointments').send({ patientId: p2.id, therapistId: aminaId, type: 'FOLLOW_UP', ...overlap }).expect(409);
    expect(res.body.message).toMatch(/already has an overlapping appointment/);
    expect(res.body.conflict.id).toBe(first.id);
  });

  it('refuses double-booking the patient with another therapist', async () => {
    const p = await createPatient(frontdesk);
    await book(frontdesk, { patientId: p.id, therapistId: aminaId, ...slot(BASE, 5, 10) });
    await frontdesk.post('/api/appointments').send({ patientId: p.id, therapistId: danielId, type: 'FOLLOW_UP', ...slot(BASE, 5, 10) }).expect(409);
  });

  it('allows back-to-back visits and rebooking a cancelled slot', async () => {
    const [p1, p2, p3] = [await createPatient(frontdesk), await createPatient(frontdesk), await createPatient(frontdesk)];
    const a = await book(frontdesk, { patientId: p1.id, therapistId: danielId, startsAt: slot(BASE, 6, 9).startsAt, endsAt: slot(BASE, 6, 10).startsAt });
    await book(frontdesk, { patientId: p2.id, therapistId: danielId, startsAt: slot(BASE, 6, 10).startsAt, endsAt: slot(BASE, 6, 11).startsAt });
    await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'CANCELLED', cancellationReason: 'Patient unwell' }).expect(200);
    await book(frontdesk, { patientId: p3.id, therapistId: danielId, startsAt: slot(BASE, 6, 9).startsAt, endsAt: slot(BASE, 6, 10).startsAt });
  });

  it('refuses bookings for discharged patients', async () => {
    const p = await createPatient(frontdesk);
    await frontdesk.patch(`/api/patients/${p.id}`).send({ status: 'DISCHARGED' }).expect(200);
    const res = await frontdesk.post('/api/appointments').send({ patientId: p.id, therapistId: aminaId, type: 'FOLLOW_UP', ...slot(BASE, 7, 9) }).expect(400);
    expect(res.body.message).toMatch(/discharged/);
  });
});

describe('repeat bookings', () => {
  it('books the free slots of a series and reports the clashes', async () => {
    const [p, other] = [await createPatient(frontdesk), await createPatient(frontdesk)];
    await book(frontdesk, { patientId: other.id, therapistId: aminaId, ...slot(BASE, 15, 9) }); // blocks week 2
    const res = await frontdesk
      .post('/api/appointments/series')
      .send({ patientId: p.id, therapistId: aminaId, type: 'FOLLOW_UP', slots: [slot(BASE, 8, 9), slot(BASE, 15, 9), slot(BASE, 22, 9)] })
      .expect(201);
    expect(res.body.created).toHaveLength(2);
    expect(res.body.skipped).toHaveLength(1);
    expect(res.body.skipped[0].reason).toMatch(/overlapping/);
  });

  it('needs between 2 and 26 visits', async () => {
    const p = await createPatient(frontdesk);
    const body = { patientId: p.id, therapistId: aminaId, type: 'FOLLOW_UP' };
    await frontdesk.post('/api/appointments/series').send({ ...body, slots: [slot(BASE, 30, 9)] }).expect(400);
    const many = Array.from({ length: 27 }, (_, i) => slot(BASE, 30 + i, 9));
    await frontdesk.post('/api/appointments/series').send({ ...body, slots: many }).expect(400);
  });
});

describe('status and rescheduling', () => {
  it('follows the visit lifecycle and stamps check-in and completion', async () => {
    const p = await createPatient(frontdesk);
    const a = await book(frontdesk, { patientId: p.id, therapistId: danielId, ...slot(BASE, 9, 9) });
    await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'CONFIRMED' }).expect(200);
    const checkedIn = await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'CHECKED_IN' }).expect(200);
    expect(checkedIn.body.checkedInAt).toBeTruthy();
    const done = await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'COMPLETED' }).expect(200);
    expect(done.body.completedAt).toBeTruthy();
  });

  it('refuses impossible transitions', async () => {
    const p = await createPatient(frontdesk);
    const a = await book(frontdesk, { patientId: p.id, therapistId: danielId, ...slot(BASE, 10, 9) });
    await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'COMPLETED' }).expect(400); // must check in first
    await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'NO_SHOW' }).expect(200);
    const res = await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'SCHEDULED' }).expect(400);
    expect(res.body.message).toMatch(/Cannot change an appointment from NO_SHOW/);
  });

  it('needs a reason to cancel', async () => {
    const p = await createPatient(frontdesk);
    const a = await book(frontdesk, { patientId: p.id, therapistId: danielId, ...slot(BASE, 11, 9) });
    await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'CANCELLED' }).expect(400);
    const res = await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'CANCELLED', cancellationReason: 'Clinic closed' }).expect(200);
    expect(res.body.cancellationReason).toBe('Clinic closed');
  });

  it('reschedules into a free slot but not into a clash or after the visit', async () => {
    const [p1, p2] = [await createPatient(frontdesk), await createPatient(frontdesk)];
    const a = await book(frontdesk, { patientId: p1.id, therapistId: aminaId, ...slot(BASE, 12, 9) });
    await book(frontdesk, { patientId: p2.id, therapistId: aminaId, ...slot(BASE, 12, 11) });

    await frontdesk.patch(`/api/appointments/${a.id}`).send(slot(BASE, 12, 14)).expect(200);
    await frontdesk.patch(`/api/appointments/${a.id}`).send(slot(BASE, 12, 11)).expect(409);
    // Moving within its own old time is not a clash with itself.
    await frontdesk.patch(`/api/appointments/${a.id}`).send({ ...slot(BASE, 12, 14), endsAt: slot(BASE, 12, 15).startsAt }).expect(200);

    await frontdesk.patch(`/api/appointments/${a.id}/status`).send({ status: 'CHECKED_IN' }).expect(200);
    await frontdesk.patch(`/api/appointments/${a.id}`).send(slot(BASE, 13, 9)).expect(400);
    // Non-time details can still change.
    await frontdesk.patch(`/api/appointments/${a.id}`).send({ room: 'Gym' }).expect(200);
  });

  it('shows a patient’s visit history, newest first', async () => {
    const p = await createPatient(frontdesk);
    await book(frontdesk, { patientId: p.id, therapistId: danielId, ...slot(BASE, 14, 9) });
    await book(frontdesk, { patientId: p.id, therapistId: danielId, ...slot(BASE, 16, 9) });
    const res = await admin.get(`/api/appointments/history?patientId=${p.id}`).expect(200);
    expect(res.body.items).toHaveLength(2);
    expect(new Date(res.body.items[0].startsAt) > new Date(res.body.items[1].startsAt)).toBe(true);
  });

  it('limits schedule queries to a sane range', async () => {
    await frontdesk.get(`/api/appointments?from=${slot(BASE, 0, 0).startsAt}&to=${slot(BASE, 100, 0).startsAt}`).expect(400);
    await frontdesk.get(`/api/appointments?from=${slot(BASE, 5, 0).startsAt}&to=${slot(BASE, 1, 0).startsAt}`).expect(400);
  });
});
