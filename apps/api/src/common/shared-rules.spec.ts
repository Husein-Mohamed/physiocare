import {
  appointmentStatusSchema,
  canTransition,
  clinicSettingsSchema,
  computeInvoiceTotals,
  createAppointmentSchema,
  createAppointmentSeriesSchema,
  createPatientSchema,
  updateNoteSchema,
  updatePatientSchema,
  updateUserSchema,
} from '@physio/shared';

describe('partial update schemas', () => {
  // Regression: Zod 4 applies defaults/transforms inside .partial(), which used to
  // turn a one-field PATCH into "reset every other field".
  it('leaves omitted note fields undefined so Prisma keeps them', () => {
    const out = updateNoteSchema.parse({ objective: 'ROM 90°' });
    expect(out).toEqual({ objective: 'ROM 90°' });
    expect('subjective' in out && out.subjective !== undefined).toBe(false);
  });

  it('leaves omitted patient lists and text untouched', () => {
    const out = updatePatientSchema.parse({ phone: '555-0101' });
    expect(out.allergies).toBeUndefined();
    expect(out.tags).toBeUndefined();
    expect(out.email).toBeUndefined();
    expect(out.medicalHistory).toBeUndefined();
  });

  it('clears a field when sent empty', () => {
    const out = updatePatientSchema.parse({
      email: '',
      medicalHistory: '  ',
      primaryTherapistId: '',
    });
    expect(out.email).toBeNull();
    expect(out.medicalHistory).toBeNull();
    expect(out.primaryTherapistId).toBeNull();
  });

  it('does not reset a user colour on unrelated updates', () => {
    expect(updateUserSchema.parse({ name: 'New name' }).color).toBeUndefined();
  });

  it('keeps an omitted pain score but allows clearing it', () => {
    expect(updateNoteSchema.parse({}).painLevel).toBeUndefined();
    expect(updateNoteSchema.parse({ painLevel: '' }).painLevel).toBeNull();
    expect(updateNoteSchema.parse({ painLevel: '7' }).painLevel).toBe(7);
  });
});

describe('createPatientSchema', () => {
  const base = {
    firstName: 'Ana',
    lastName: 'Silva',
    dateOfBirth: '1990-01-01',
    gender: 'FEMALE',
    phone: '555',
  };

  it('normalises email and rejects future birth dates', () => {
    expect(createPatientSchema.parse({ ...base, email: 'Ana@Example.COM' }).email).toBe('ana@example.com');
    expect(createPatientSchema.safeParse({ ...base, dateOfBirth: '2999-01-01' }).success).toBe(false);
  });
});

describe('appointment rules', () => {
  const ids = {
    patientId: 'a'.repeat(24),
    therapistId: 'b'.repeat(24),
    type: 'FOLLOW_UP',
  };

  it('rejects an end time before the start time', () => {
    const r = createAppointmentSchema.safeParse({
      ...ids,
      startsAt: '2026-01-01T10:00Z',
      endsAt: '2026-01-01T09:00Z',
    });
    expect(r.success).toBe(false);
  });

  it('requires a reason when cancelling', () => {
    expect(appointmentStatusSchema.safeParse({ status: 'CANCELLED' }).success).toBe(false);
    expect(
      appointmentStatusSchema.safeParse({
        status: 'CANCELLED',
        cancellationReason: 'Ill',
      }).success,
    ).toBe(true);
  });

  it.each([
    ['SCHEDULED', 'CHECKED_IN', true],
    ['CHECKED_IN', 'COMPLETED', true],
    ['SCHEDULED', 'COMPLETED', false],
    ['COMPLETED', 'CANCELLED', false],
    ['NO_SHOW', 'SCHEDULED', false],
  ] as const)('%s → %s allowed: %s', (from, to, ok) => {
    expect(canTransition(from, to)).toBe(ok);
  });
});

describe('computeInvoiceTotals', () => {
  it('applies discount before tax and rounds to cents', () => {
    const t = computeInvoiceTotals({
      items: [
        { quantity: 1, unitPrice: 120 },
        { quantity: 2, unitPrice: 19.99 },
      ],
      discount: 10,
      taxRate: 5,
    });
    expect(t).toEqual({
      lines: [120, 39.98],
      subtotal: 159.98,
      discount: 10,
      tax: 7.5,
      total: 157.48,
    });
  });

  it('caps the discount at the subtotal', () => {
    const t = computeInvoiceTotals({
      items: [{ quantity: 1, unitPrice: 50 }],
      discount: 80,
      taxRate: 10,
    });
    expect(t.discount).toBe(50);
    expect(t.total).toBe(0);
  });

  it('avoids floating point drift', () => {
    const t = computeInvoiceTotals({
      items: [{ quantity: 3, unitPrice: 0.1 }],
      discount: 0,
      taxRate: 0,
    });
    expect(t.total).toBe(0.3);
  });
});

describe('clinic settings', () => {
  const base = { name: 'Clinic', currency: 'eur', sessionFee: '90', taxRate: '5', paymentTermsDays: '30', defaultDurationMin: '45' };

  it('normalises the currency code and coerces numbers from form strings', () => {
    const out = clinicSettingsSchema.parse({ ...base, phone: '', email: '' });
    expect(out.currency).toBe('EUR');
    expect(out.sessionFee).toBe(90);
    expect(out.phone).toBeNull();
    expect(out.email).toBeNull();
  });

  it('rejects an invalid currency, fee or email', () => {
    expect(clinicSettingsSchema.safeParse({ ...base, currency: 'EURO' }).success).toBe(false);
    expect(clinicSettingsSchema.safeParse({ ...base, sessionFee: -5 }).success).toBe(false);
    expect(clinicSettingsSchema.safeParse({ ...base, email: 'not-an-email' }).success).toBe(false);
  });
});

describe('repeat bookings', () => {
  const ids = { patientId: 'a'.repeat(24), therapistId: 'b'.repeat(24), type: 'FOLLOW_UP' };
  const slot = (day: number) => ({ startsAt: `2026-12-${day}T09:00:00Z`, endsAt: `2026-12-${day}T09:45:00Z` });

  it('needs between 2 and 26 slots', () => {
    expect(createAppointmentSeriesSchema.safeParse({ ...ids, slots: [slot(10)] }).success).toBe(false);
    expect(createAppointmentSeriesSchema.safeParse({ ...ids, slots: [slot(10), slot(17)] }).success).toBe(true);
    expect(createAppointmentSeriesSchema.safeParse({ ...ids, slots: Array.from({ length: 27 }, () => slot(10)) }).success).toBe(false);
  });

  it('rejects a slot that ends before it starts', () => {
    const bad = { startsAt: '2026-12-10T10:00:00Z', endsAt: '2026-12-10T09:00:00Z' };
    expect(createAppointmentSeriesSchema.safeParse({ ...ids, slots: [slot(17), bad] }).success).toBe(false);
  });
});
