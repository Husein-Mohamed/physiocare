/**
 * Domain enums shared by the API and the web app.
 * Values mirror the Prisma enums in apps/api/prisma/schema.prisma — keep them in sync.
 */

const labels = <T extends string>(map: Record<T, string>) => map;

export const ROLES = ['ADMIN', 'THERAPIST', 'RECEPTIONIST'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS = labels<Role>({
  ADMIN: 'Administrator',
  THERAPIST: 'Physiotherapist',
  RECEPTIONIST: 'Front desk',
});

export const GENDERS = ['FEMALE', 'MALE', 'OTHER', 'UNDISCLOSED'] as const;
export type Gender = (typeof GENDERS)[number];
export const GENDER_LABELS = labels<Gender>({
  FEMALE: 'Female',
  MALE: 'Male',
  OTHER: 'Other',
  UNDISCLOSED: 'Prefer not to say',
});

export const PATIENT_STATUSES = ['ACTIVE', 'INACTIVE', 'DISCHARGED'] as const;
export type PatientStatus = (typeof PATIENT_STATUSES)[number];
export const PATIENT_STATUS_LABELS = labels<PatientStatus>({
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  DISCHARGED: 'Discharged',
});

export const APPOINTMENT_TYPES = [
  'INITIAL_ASSESSMENT',
  'FOLLOW_UP',
  'REASSESSMENT',
  'TELEHEALTH',
  'DISCHARGE',
] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];
export const APPOINTMENT_TYPE_LABELS = labels<AppointmentType>({
  INITIAL_ASSESSMENT: 'Initial assessment',
  FOLLOW_UP: 'Follow-up',
  REASSESSMENT: 'Reassessment',
  TELEHEALTH: 'Telehealth',
  DISCHARGE: 'Discharge',
});

export const APPOINTMENT_STATUSES = [
  'SCHEDULED',
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const APPOINTMENT_STATUS_LABELS = labels<AppointmentStatus>({
  SCHEDULED: 'Scheduled',
  CONFIRMED: 'Confirmed',
  CHECKED_IN: 'Checked in',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
});
/** Statuses that no longer occupy a slot in the calendar. */
export const INACTIVE_APPOINTMENT_STATUSES: AppointmentStatus[] = ['CANCELLED', 'NO_SHOW'];
/** Allowed status transitions. Terminal states cannot change. */
export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  SCHEDULED: ['CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW', 'SCHEDULED'],
  CHECKED_IN: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export const BODY_REGIONS = [
  'NECK',
  'SHOULDER',
  'ELBOW',
  'WRIST_HAND',
  'UPPER_BACK',
  'LOWER_BACK',
  'HIP',
  'KNEE',
  'ANKLE_FOOT',
  'GENERAL',
] as const;
export type BodyRegion = (typeof BODY_REGIONS)[number];
export const BODY_REGION_LABELS = labels<BodyRegion>({
  NECK: 'Neck',
  SHOULDER: 'Shoulder',
  ELBOW: 'Elbow',
  WRIST_HAND: 'Wrist & hand',
  UPPER_BACK: 'Upper back',
  LOWER_BACK: 'Lower back',
  HIP: 'Hip',
  KNEE: 'Knee',
  ANKLE_FOOT: 'Ankle & foot',
  GENERAL: 'General / multiple',
});

export const PLAN_STATUSES = ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export const PLAN_STATUS_LABELS = labels<PlanStatus>({
  ACTIVE: 'Active',
  ON_HOLD: 'On hold',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
});

export const GOAL_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'ACHIEVED', 'NOT_ACHIEVED'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export const GOAL_STATUS_LABELS = labels<GoalStatus>({
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  ACHIEVED: 'Achieved',
  NOT_ACHIEVED: 'Not achieved',
});

export const EXERCISE_CATEGORIES = [
  'STRENGTH',
  'MOBILITY',
  'STRETCHING',
  'BALANCE',
  'CARDIO',
  'FUNCTIONAL',
] as const;
export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];
export const EXERCISE_CATEGORY_LABELS = labels<ExerciseCategory>({
  STRENGTH: 'Strength',
  MOBILITY: 'Mobility',
  STRETCHING: 'Stretching',
  BALANCE: 'Balance',
  CARDIO: 'Cardio',
  FUNCTIONAL: 'Functional',
});

export const DIFFICULTIES = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_LABELS = labels<Difficulty>({
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
});

export const INVOICE_STATUSES = ['ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOID'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_STATUS_LABELS = labels<InvoiceStatus>({
  ISSUED: 'Unpaid',
  PARTIALLY_PAID: 'Partially paid',
  PAID: 'Paid',
  VOID: 'Void',
});

export const PAYMENT_METHODS = ['CASH', 'CARD', 'BANK_TRANSFER', 'INSURANCE', 'OTHER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS = labels<PaymentMethod>({
  CASH: 'Cash',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
  INSURANCE: 'Insurance',
  OTHER: 'Other',
});
