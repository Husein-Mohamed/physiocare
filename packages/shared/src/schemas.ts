import { z } from 'zod';
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_TYPES,
  BODY_REGIONS,
  DIFFICULTIES,
  EXERCISE_CATEGORIES,
  GENDERS,
  GOAL_STATUSES,
  PATIENT_STATUSES,
  PAYMENT_METHODS,
  PLAN_STATUSES,
  ROLES,
} from './enums.js';

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

/** Email, trimmed and lower-cased *before* the format check, so a pasted " name@clinic.com " still works. */
const emailAddress = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));

/** Web links only: z.url() alone also accepts javascript:, data: and other schemes that are unsafe in an href. */
const webUrl = z.url({ protocol: /^https?$/, error: 'Enter a valid http(s) URL' });

/** Required, trimmed text. */
const text = (max: number) => z.string().trim().min(1, 'Required').max(max, `Max ${max} characters`);

/**
 * Update semantics used throughout: an omitted field stays `undefined` (Prisma leaves it
 * unchanged) while `""`/`null` becomes `null` (clears it). Zod 4 runs transforms and
 * defaults even inside `.partial()`, so no field schema here may use `.default()` or turn
 * `undefined` into a value — database defaults live in the Prisma schema instead.
 */
const keepUndefined = <T>(v: T | "" | null | undefined) => (v === undefined ? undefined : v ? v : null);

/** Optional text. */
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Max ${max} characters`)
    .nullish()
    .transform(keepUndefined);

/** Optional reference. */
const optId = z
  .union([objectId, z.literal(''), z.null()])
  .optional()
  .transform(keepUndefined);

/** Optional date accepting ISO strings, `YYYY-MM-DD`, Date objects, '' or null. */
const optDate = z.preprocess(
  (v) => (v === '' || v === null ? null : v),
  z.coerce.date().nullable().optional(),
);

const reqDate = z.coerce.date({ error: 'Valid date required' });

const stringList = z.array(z.string().trim().min(1).max(120)).max(50);

const money = z.coerce.number().min(0, 'Must be positive').max(1_000_000);

/* ------------------------------------------------------------------ */
/* Common                                                              */
/* ------------------------------------------------------------------ */

export const idParam = objectId;

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;

/* ------------------------------------------------------------------ */
/* Auth & users                                                        */
/* ------------------------------------------------------------------ */

export const loginSchema = z.object({
  email: emailAddress,
  password: z.string().min(1, 'Password is required').max(200),
});
export type LoginInput = z.input<typeof loginSchema>;

const password = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Include a letter')
  .regex(/\d/, 'Include a number');

export const createUserSchema = z.object({
  name: text(100),
  email: emailAddress,
  password,
  role: z.enum(ROLES),
  phone: optText(30),
  specialty: optText(100),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i, 'Use a hex colour')
    .optional(),
});
export type CreateUserInput = z.input<typeof createUserSchema>;

export const updateUserSchema = createUserSchema
  .omit({ password: true })
  .partial()
  .extend({ active: z.boolean().optional() });
export type UpdateUserInput = z.input<typeof updateUserSchema>;

export const resetPasswordSchema = z.object({ password });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Required'),
  newPassword: password,
});
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

export const userQuery = paginationQuery.extend({
  role: z.enum(ROLES).optional(),
  active: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
});

/* ------------------------------------------------------------------ */
/* Patients                                                            */
/* ------------------------------------------------------------------ */

export const addressSchema = z.object({
  line1: optText(200),
  city: optText(100),
  state: optText(100),
  postalCode: optText(20),
  country: optText(100),
});

export const emergencyContactSchema = z.object({
  name: optText(100),
  relationship: optText(50),
  phone: optText(30),
});

export const insuranceSchema = z.object({
  provider: optText(100),
  policyNumber: optText(60),
  groupNumber: optText(60),
  notes: optText(500),
});

const patientFields = {
  firstName: text(80),
  lastName: text(80),
  dateOfBirth: reqDate.refine((d) => d <= new Date(), 'Date of birth cannot be in the future'),
  gender: z.enum(GENDERS),
  phone: text(30),
  email: z
    .union([z.email('Enter a valid email'), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === undefined ? undefined : v ? v.toLowerCase() : null)),
  occupation: optText(100),
  address: addressSchema.nullish(),
  emergencyContact: emergencyContactSchema.nullish(),
  insurance: insuranceSchema.nullish(),
  referralSource: optText(100),
  referringPhysician: optText(100),
  primaryTherapistId: optId,
  medicalHistory: optText(5000),
  medications: optText(2000),
  allergies: stringList.optional(),
  notes: optText(5000),
  tags: stringList.optional(),
};

export const createPatientSchema = z.object(patientFields);
export type CreatePatientInput = z.input<typeof createPatientSchema>;

export const updatePatientSchema = z
  .object(patientFields)
  .partial()
  .extend({ status: z.enum(PATIENT_STATUSES).optional() });
export type UpdatePatientInput = z.input<typeof updatePatientSchema>;

export const patientQuery = paginationQuery.extend({
  status: z.enum(PATIENT_STATUSES).optional(),
  therapistId: objectId.optional(),
});

/* ------------------------------------------------------------------ */
/* Appointments                                                        */
/* ------------------------------------------------------------------ */

const appointmentFields = z.object({
  patientId: objectId,
  therapistId: objectId,
  startsAt: reqDate,
  endsAt: reqDate,
  type: z.enum(APPOINTMENT_TYPES),
  room: optText(50),
  notes: optText(2000),
});

const endsAfterStart = (v: { startsAt?: Date; endsAt?: Date }) =>
  !v.startsAt || !v.endsAt || v.endsAt > v.startsAt;
const maxDuration = (v: { startsAt?: Date; endsAt?: Date }) =>
  !v.startsAt || !v.endsAt || v.endsAt.getTime() - v.startsAt.getTime() <= 8 * 60 * 60 * 1000;

export const createAppointmentSchema = appointmentFields
  .refine(endsAfterStart, { message: 'End time must be after start time', path: ['endsAt'] })
  .refine(maxDuration, { message: 'Appointments cannot exceed 8 hours', path: ['endsAt'] });
export type CreateAppointmentInput = z.input<typeof createAppointmentSchema>;

export const updateAppointmentSchema = appointmentFields
  .omit({ patientId: true })
  .partial()
  .refine(endsAfterStart, { message: 'End time must be after start time', path: ['endsAt'] })
  .refine(maxDuration, { message: 'Appointments cannot exceed 8 hours', path: ['endsAt'] });
export type UpdateAppointmentInput = z.input<typeof updateAppointmentSchema>;

export const appointmentStatusSchema = z
  .object({
    status: z.enum(APPOINTMENT_STATUSES),
    cancellationReason: optText(500),
  })
  .refine((v) => v.status !== 'CANCELLED' || !!v.cancellationReason, {
    message: 'A reason is required when cancelling',
    path: ['cancellationReason'],
  });
export type AppointmentStatusInput = z.input<typeof appointmentStatusSchema>;

export const appointmentQuery = z
  .object({
    from: reqDate,
    to: reqDate,
    therapistId: objectId.optional(),
    patientId: objectId.optional(),
    status: z.enum(APPOINTMENT_STATUSES).optional(),
  })
  .refine((v) => v.to > v.from, { message: '`to` must be after `from`', path: ['to'] })
  .refine((v) => v.to.getTime() - v.from.getTime() <= 92 * 24 * 60 * 60 * 1000, {
    message: 'Range cannot exceed 92 days',
    path: ['to'],
  });

export const patientHistoryQuery = paginationQuery.extend({
  patientId: objectId,
});

/* ------------------------------------------------------------------ */
/* Treatment plans                                                     */
/* ------------------------------------------------------------------ */

export const goalSchema = z.object({
  description: text(300),
  targetDate: optDate,
  status: z.enum(GOAL_STATUSES).default('NOT_STARTED'),
});

const planFields = {
  therapistId: optId,
  diagnosis: text(300),
  icd10Code: optText(20),
  bodyRegion: z.enum(BODY_REGIONS),
  startDate: reqDate,
  endDate: optDate,
  plannedSessions: z.coerce.number().int().min(1).max(200),
  frequency: text(50),
  goals: z.array(goalSchema).max(20).optional(),
  precautions: optText(2000),
};

export const createPlanSchema = z.object({ patientId: objectId, ...planFields });
export type CreatePlanInput = z.input<typeof createPlanSchema>;

export const updatePlanSchema = z
  .object(planFields)
  .partial()
  .extend({ status: z.enum(PLAN_STATUSES).optional() });
export type UpdatePlanInput = z.input<typeof updatePlanSchema>;

/* ------------------------------------------------------------------ */
/* Clinical (SOAP) notes                                               */
/* ------------------------------------------------------------------ */

export const measurementSchema = z.object({
  name: text(80),
  value: z.coerce.number().min(-1000).max(10000),
  unit: z.string().trim().max(20).default(''),
});

const noteFields = {
  appointmentId: optId,
  planId: optId,
  sessionDate: reqDate,
  subjective: z.string().trim().max(10000).optional(),
  objective: z.string().trim().max(10000).optional(),
  assessment: z.string().trim().max(10000).optional(),
  plan: z.string().trim().max(10000).optional(),
  painLevel: z.preprocess(
    (v) => (v === '' ? null : v),
    z.coerce.number().int().min(0).max(10).nullable().optional(),
  ),
  interventions: stringList.optional(),
  measurements: z.array(measurementSchema).max(40).optional(),
};

export const createNoteSchema = z.object({ patientId: objectId, ...noteFields });
export type CreateNoteInput = z.input<typeof createNoteSchema>;

export const updateNoteSchema = z.object(noteFields).partial();
export type UpdateNoteInput = z.input<typeof updateNoteSchema>;

/* ------------------------------------------------------------------ */
/* Exercises & home programmes                                         */
/* ------------------------------------------------------------------ */

const exerciseFields = {
  name: text(120),
  description: optText(1000),
  instructions: text(5000),
  bodyRegion: z.enum(BODY_REGIONS),
  category: z.enum(EXERCISE_CATEGORIES),
  difficulty: z.enum(DIFFICULTIES),
  videoUrl: z
    .union([webUrl, z.literal(''), z.null()])
    .optional()
    .transform(keepUndefined),
  defaultSets: z.coerce.number().int().min(1).max(20).nullish(),
  defaultReps: z.coerce.number().int().min(1).max(200).nullish(),
  defaultHoldSeconds: z.coerce.number().int().min(1).max(600).nullish(),
};

export const createExerciseSchema = z.object(exerciseFields);
export type CreateExerciseInput = z.input<typeof createExerciseSchema>;
export const updateExerciseSchema = z.object(exerciseFields).partial();
export type UpdateExerciseInput = z.input<typeof updateExerciseSchema>;

export const exerciseQuery = paginationQuery.extend({
  bodyRegion: z.enum(BODY_REGIONS).optional(),
  category: z.enum(EXERCISE_CATEGORIES).optional(),
});

export const programItemSchema = z.object({
  exerciseId: objectId,
  sets: z.coerce.number().int().min(1).max(20).nullish(),
  reps: z.coerce.number().int().min(1).max(200).nullish(),
  holdSeconds: z.coerce.number().int().min(1).max(600).nullish(),
  frequency: optText(60),
  notes: optText(500),
});

const programFields = {
  planId: optId,
  title: text(120),
  instructions: optText(2000),
  items: z.array(programItemSchema).min(1, 'Add at least one exercise').max(30),
  active: z.boolean().optional(),
};

export const createProgramSchema = z.object({ patientId: objectId, ...programFields });
export type CreateProgramInput = z.input<typeof createProgramSchema>;
export const updateProgramSchema = z.object(programFields).partial();
export type UpdateProgramInput = z.input<typeof updateProgramSchema>;

/* ------------------------------------------------------------------ */
/* Billing                                                             */
/* ------------------------------------------------------------------ */

export const invoiceItemSchema = z.object({
  description: text(200),
  quantity: z.coerce.number().int().min(1).max(100),
  unitPrice: money,
  appointmentId: optId,
});

export const createInvoiceSchema = z
  .object({
    patientId: objectId,
    issueDate: optDate,
    dueDate: reqDate,
    items: z.array(invoiceItemSchema).min(1, 'Add at least one line item').max(50),
    discount: money.default(0),
    taxRate: z.coerce.number().min(0).max(100).default(0),
    notes: optText(2000),
  })
  .refine((v) => !v.issueDate || v.dueDate >= v.issueDate, {
    message: 'Due date must be on or after the issue date',
    path: ['dueDate'],
  });
export type CreateInvoiceInput = z.input<typeof createInvoiceSchema>;

export const paymentSchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than zero').max(1_000_000),
  method: z.enum(PAYMENT_METHODS),
  reference: optText(100),
  paidAt: optDate,
});
export type PaymentInput = z.input<typeof paymentSchema>;

export const voidInvoiceSchema = z.object({ reason: text(500) });

export const invoiceQuery = paginationQuery.extend({
  status: z.enum(['ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOID', 'OUTSTANDING', 'OVERDUE']).optional(),
  patientId: objectId.optional(),
});

/* ------------------------------------------------------------------ */
/* Recurring appointments                                              */
/* ------------------------------------------------------------------ */

const slotSchema = z
  .object({ startsAt: reqDate, endsAt: reqDate })
  .refine(endsAfterStart, { message: 'End time must be after start time', path: ['endsAt'] })
  .refine(maxDuration, { message: 'Appointments cannot exceed 8 hours', path: ['endsAt'] });

/**
 * A run of repeat bookings. The browser computes the slots in the clinic's local time
 * (so a weekly 09:00 visit stays at 09:00 across daylight-saving changes).
 */
export const createAppointmentSeriesSchema = appointmentFields.omit({ startsAt: true, endsAt: true }).extend({
  slots: z.array(slotSchema).min(2, 'At least 2 visits').max(26, 'At most 26 visits'),
});
export type CreateAppointmentSeriesInput = z.input<typeof createAppointmentSeriesSchema>;

/* ------------------------------------------------------------------ */
/* Clinic settings                                                     */
/* ------------------------------------------------------------------ */

export const clinicSettingsSchema = z.object({
  name: text(120),
  phone: optText(40),
  email: z
    .union([z.email('Enter a valid email'), z.literal(''), z.null()])
    .optional()
    .transform(keepUndefined),
  address: optText(300),
  taxId: optText(60),
  currency: z.string().trim().length(3, 'Use a 3-letter code, e.g. USD').toUpperCase(),
  sessionFee: money,
  taxRate: z.coerce.number().min(0).max(100),
  paymentTermsDays: z.coerce.number().int().min(0).max(120),
  defaultDurationMin: z.coerce.number().int().min(10).max(240),
  invoiceFooter: optText(500),
});
export type ClinicSettingsInput = z.input<typeof clinicSettingsSchema>;

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

export const reportQuery = z.object({
  months: z.coerce.number().int().min(3).max(24).default(6),
  tzOffset: z.coerce.number().int().min(-840).max(840).default(0),
});
