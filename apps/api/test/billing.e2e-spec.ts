import type { INestApplication } from '@nestjs/common';
import { book, complete, createApp, createPatient, loginAll, me, slot, type Agent } from './helpers.js';

const BASE = 200;
let app: INestApplication;
let frontdesk: Agent;
let danielId: string;
let day = 0;

beforeAll(async () => {
  app = await createApp();
  const s = await loginAll(app);
  frontdesk = s.frontdesk;
  danielId = (await me(s.daniel)).id;
});
afterAll(() => app?.close());

/** A patient with one completed (billable) visit. */
async function patientWithVisit() {
  const p = await createPatient(frontdesk);
  const appt = await book(frontdesk, { patientId: p.id, therapistId: danielId, ...slot(BASE, day++, 9) });
  await complete(frontdesk, appt.id);
  return { patientId: p.id, appointmentId: appt.id };
}

const invoice = (patientId: string, items: Record<string, unknown>[], extra: Record<string, unknown> = {}) => ({
  patientId,
  dueDate: '2031-12-31',
  items,
  ...extra,
});

describe('invoices', () => {
  it('computes totals on the server, ignoring any totals the client sends', async () => {
    const p = await createPatient(frontdesk);
    const res = await frontdesk
      .post('/api/invoices')
      .send({
        ...invoice(p.id, [
          { description: 'Assessment', quantity: 1, unitPrice: 100 },
          { description: 'Follow-up', quantity: 2, unitPrice: 60.5 },
        ], { discount: 21, taxRate: 10 }),
        total: 1,
        subtotal: 1,
        status: 'PAID',
      })
      .expect(201);
    // 100 + 121 = 221; minus 21 = 200; 10% tax = 20; total 220.
    expect(res.body).toMatchObject({ subtotal: 221, discount: 21, tax: 20, total: 220, amountPaid: 0, status: 'ISSUED' });
    expect(res.body.items.map((i: { amount: number }) => i.amount)).toEqual([100, 121]);
    expect(res.body.number).toMatch(/^INV-\d{4}-\d{5}$/);
  });

  it('validates line items and dates', async () => {
    const p = await createPatient(frontdesk);
    await frontdesk.post('/api/invoices').send(invoice(p.id, [])).expect(400);
    await frontdesk.post('/api/invoices').send(invoice(p.id, [{ description: 'X', quantity: 0, unitPrice: 10 }])).expect(400);
    await frontdesk.post('/api/invoices').send(invoice(p.id, [{ description: 'X', quantity: 1, unitPrice: -5 }])).expect(400);
    await frontdesk.post('/api/invoices').send(invoice(p.id, [{ description: 'X', quantity: 1, unitPrice: 5 }], { issueDate: '2031-06-01', dueDate: '2031-05-01' })).expect(400);
  });

  it('bills a completed visit once, and lists only unbilled visits', async () => {
    const { patientId, appointmentId } = await patientWithVisit();
    const unbilled = await frontdesk.get(`/api/invoices/unbilled/${patientId}`).expect(200);
    expect(unbilled.body.map((a: { id: string }) => a.id)).toEqual([appointmentId]);

    const line = { description: 'Session', quantity: 1, unitPrice: 80, appointmentId };
    await frontdesk.post('/api/invoices').send(invoice(patientId, [line, line])).expect(400); // listed twice
    const first = await frontdesk.post('/api/invoices').send(invoice(patientId, [line])).expect(201);
    expect((await frontdesk.get(`/api/invoices/unbilled/${patientId}`)).body).toHaveLength(0);
    const dup = await frontdesk.post('/api/invoices').send(invoice(patientId, [line])).expect(400);
    expect(dup.body.message).toMatch(/already billed/);

    // Voiding the invoice frees the visit to be billed again.
    await frontdesk.post(`/api/invoices/${first.body.id}/void`).send({ reason: 'Wrong price' }).expect(200);
    await frontdesk.post('/api/invoices').send(invoice(patientId, [line])).expect(201);
  });

  it('refuses billing a visit that is not completed or belongs to someone else', async () => {
    const p = await createPatient(frontdesk);
    const upcoming = await book(frontdesk, { patientId: p.id, therapistId: danielId, ...slot(BASE, day++, 9) });
    await frontdesk.post('/api/invoices').send(invoice(p.id, [{ description: 'S', quantity: 1, unitPrice: 80, appointmentId: upcoming.id }])).expect(400);
    const other = await patientWithVisit();
    await frontdesk.post('/api/invoices').send(invoice(p.id, [{ description: 'S', quantity: 1, unitPrice: 80, appointmentId: other.appointmentId }])).expect(400);
  });
});

describe('payments and voiding', () => {
  async function newInvoice(total = 100) {
    const p = await createPatient(frontdesk);
    return (await frontdesk.post('/api/invoices').send(invoice(p.id, [{ description: 'Session', quantity: 1, unitPrice: total }])).expect(201)).body as { id: string };
  }

  it('records part and full payments and moves the status along', async () => {
    const inv = await newInvoice(100);
    const part = await frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: 40, method: 'CARD' }).expect(200);
    expect(part.body).toMatchObject({ amountPaid: 40, status: 'PARTIALLY_PAID' });
    const full = await frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: 60, method: 'CASH', reference: 'R-1' }).expect(200);
    expect(full.body).toMatchObject({ amountPaid: 100, status: 'PAID' });
    expect(full.body.payments).toHaveLength(2);
    await frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: 1, method: 'CASH' }).expect(400);
  });

  it('refuses overpayment, zero and negative amounts', async () => {
    const inv = await newInvoice(50);
    const res = await frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: 50.01, method: 'CARD' }).expect(400);
    expect(res.body.message).toMatch(/exceeds the outstanding balance of 50\.00/);
    await frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: 0, method: 'CARD' }).expect(400);
    await frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: -10, method: 'CARD' }).expect(400);
    await frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: 10, method: 'BITCOIN' }).expect(400);
  });

  it('handles two payments racing for the same balance', async () => {
    const inv = await newInvoice(100);
    const results = await Promise.all([
      frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: 100, method: 'CARD' }),
      frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: 100, method: 'CASH' }),
    ]);
    // Exactly one wins; the other is refused (already paid, or changed while saving), never applied twice.
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.find((s) => s !== 200)).toBeOneOf([400, 409]);
    const final = (await frontdesk.get(`/api/invoices/${inv.id}`).expect(200)).body;
    expect(final.amountPaid).toBe(100);
    expect(final.payments).toHaveLength(1);
  });

  it('voids only unpaid invoices, with a reason, and never takes payment after', async () => {
    const paid = await newInvoice(100);
    await frontdesk.post(`/api/invoices/${paid.id}/payments`).send({ amount: 10, method: 'CARD' }).expect(200);
    const res = await frontdesk.post(`/api/invoices/${paid.id}/void`).send({ reason: 'Oops' }).expect(400);
    expect(res.body.message).toMatch(/refund/);

    const inv = await newInvoice(100);
    await frontdesk.post(`/api/invoices/${inv.id}/void`).send({}).expect(400);
    const voided = await frontdesk.post(`/api/invoices/${inv.id}/void`).send({ reason: 'Duplicate' }).expect(200);
    expect(voided.body).toMatchObject({ status: 'VOID', voidReason: 'Duplicate' });
    await frontdesk.post(`/api/invoices/${inv.id}/void`).send({ reason: 'Again' }).expect(400);
    await frontdesk.post(`/api/invoices/${inv.id}/payments`).send({ amount: 10, method: 'CARD' }).expect(400);
  });

  it('filters invoices by status and patient', async () => {
    const inv = await newInvoice(30);
    const detail = (await frontdesk.get(`/api/invoices/${inv.id}`).expect(200)).body;
    const res = await frontdesk.get(`/api/invoices?patientId=${detail.patientId}&status=OUTSTANDING`).expect(200);
    expect(res.body.items.map((i: { id: string }) => i.id)).toEqual([inv.id]);
    const paidOnly = await frontdesk.get(`/api/invoices?patientId=${detail.patientId}&status=PAID`).expect(200);
    expect(paidOnly.body.items).toHaveLength(0);
  });
});
