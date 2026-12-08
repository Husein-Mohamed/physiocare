import type {
  AppointmentStatus,
  AppointmentType,
  BodyRegion,
  Difficulty,
  ExerciseCategory,
  Gender,
  GoalStatus,
  InvoiceStatus,
  PatientStatus,
  PaymentMethod,
  PlanStatus,
  Role,
} from './enums.js';

/** API response shapes. Dates are serialised as ISO-8601 strings. */
type ISODate = string;

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface UserSummary {
  id: string;
  name: string;
  color: string;
}

export interface User extends UserSummary {
  email: string;
  role: Role;
  phone: string | null;
  specialty: string | null;
  active: boolean;
  lastLoginAt: ISODate | null;
  createdAt: ISODate;
}

export interface Address {
  line1: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
}

export interface EmergencyContact {
  name: string | null;
  relationship: string | null;
  phone: string | null;
}

export interface Insurance {
  provider: string | null;
  policyNumber: string | null;
  groupNumber: string | null;
  notes: string | null;
}

export interface PatientSummary {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
}

export interface Patient extends PatientSummary {
  dateOfBirth: ISODate;
  gender: Gender;
  phone: string;
  email: string | null;
  occupation: string | null;
  address: Address | null;
  emergencyContact: EmergencyContact | null;
  insurance: Insurance | null;
  referralSource: string | null;
  referringPhysician: string | null;
  primaryTherapistId: string | null;
  primaryTherapist: UserSummary | null;
  medicalHistory: string | null;
  medications: string | null;
  allergies: string[];
  notes: string | null;
  tags: string[];
  status: PatientStatus;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface PatientListItem extends Patient {
  nextAppointment: { id: string; startsAt: ISODate } | null;
}

export interface Appointment {
  id: string;
  patientId: string;
  therapistId: string;
  patient: PatientSummary & { phone: string };
  therapist: UserSummary;
  startsAt: ISODate;
  endsAt: ISODate;
  type: AppointmentType;
  status: AppointmentStatus;
  room: string | null;
  notes: string | null;
  cancellationReason: string | null;
  checkedInAt: ISODate | null;
  completedAt: ISODate | null;
  hasNote: boolean;
  createdAt: ISODate;
}

export interface Goal {
  description: string;
  targetDate: ISODate | null;
  status: GoalStatus;
}

export interface TreatmentPlan {
  id: string;
  patientId: string;
  therapistId: string;
  therapist: UserSummary;
  diagnosis: string;
  icd10Code: string | null;
  bodyRegion: BodyRegion;
  startDate: ISODate;
  endDate: ISODate | null;
  plannedSessions: number;
  completedSessions: number;
  frequency: string;
  goals: Goal[];
  precautions: string | null;
  status: PlanStatus;
  createdAt: ISODate;
}

export interface Measurement {
  name: string;
  value: number;
  unit: string;
}

export interface ClinicalNote {
  id: string;
  patientId: string;
  therapistId: string;
  therapist: UserSummary;
  appointmentId: string | null;
  planId: string | null;
  sessionDate: ISODate;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  painLevel: number | null;
  interventions: string[];
  measurements: Measurement[];
  signedAt: ISODate | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Exercise {
  id: string;
  name: string;
  description: string | null;
  instructions: string;
  bodyRegion: BodyRegion;
  category: ExerciseCategory;
  difficulty: Difficulty;
  videoUrl: string | null;
  defaultSets: number | null;
  defaultReps: number | null;
  defaultHoldSeconds: number | null;
  createdAt: ISODate;
}

export interface ProgramItem {
  exerciseId: string;
  name: string;
  sets: number | null;
  reps: number | null;
  holdSeconds: number | null;
  frequency: string | null;
  notes: string | null;
}

export interface ExerciseProgram {
  id: string;
  patientId: string;
  planId: string | null;
  title: string;
  instructions: string | null;
  items: ProgramItem[];
  active: boolean;
  createdBy: UserSummary;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  appointmentId: string | null;
}

export interface Payment {
  id: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  paidAt: ISODate;
  recordedById: string;
}

export interface Invoice {
  id: string;
  number: string;
  patientId: string;
  patient: PatientSummary;
  issueDate: ISODate;
  dueDate: ISODate;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  taxRate: number;
  tax: number;
  total: number;
  amountPaid: number;
  balance: number;
  payments: Payment[];
  status: InvoiceStatus;
  isOverdue: boolean;
  notes: string | null;
  voidReason: string | null;
  createdAt: ISODate;
}

export interface DashboardSummary {
  today: {
    total: number;
    completed: number;
    checkedIn: number;
    remaining: number;
    appointments: Appointment[];
  };
  patients: { active: number; newThisMonth: number };
  month: {
    completed: number;
    cancelled: number;
    noShow: number;
    /** 0–1, share of booked appointments that ended in no-show. null when nothing is booked. */
    noShowRate: number | null;
  };
  /** null for roles without billing access. */
  billing: { collectedThisMonth: number; outstanding: number; overdueCount: number } | null;
  /** Tomorrow's bookings, so the front desk can confirm them a day ahead. */
  tomorrow: { total: number; unconfirmed: number };
  /** One entry per day for the next 7 days, starting today. */
  week: { date: ISODate; count: number }[];
  unsignedNotes: number;
}

export interface AuditLogEntry {
  id: string;
  userId: string | null;
  userName: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  statusCode: number;
  ip: string | null;
  createdAt: ISODate;
}

export interface ClinicSettings {
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  taxId: string | null;
  currency: string;
  sessionFee: number;
  taxRate: number;
  paymentTermsDays: number;
  defaultDurationMin: number;
  invoiceFooter: string | null;
}

export interface AppointmentSeriesResult {
  created: Appointment[];
  /** Occurrences not booked because they clashed with an existing appointment. */
  skipped: { startsAt: ISODate; endsAt: ISODate; reason: string }[];
}

export interface ReportsSummary {
  /** One entry per calendar month, oldest first. `month` is the first instant of the month (ISO). */
  months: {
    month: ISODate;
    collected: number;
    invoiced: number;
    completed: number;
    cancelled: number;
    noShow: number;
    newPatients: number;
  }[];
  clinicians: { id: string; name: string; color: string; completed: number; noShow: number; patients: number }[];
  appointmentTypes: { type: string; count: number }[];
  totals: { collected: number; completed: number; newPatients: number; noShowRate: number | null; avgVisitsPerPatient: number | null };
}

export interface PatientProgressReport {
  patient: Patient;
  plans: TreatmentPlan[];
  visits: { completed: number; cancelled: number; noShow: number; first: ISODate | null; last: ISODate | null };
  pain: { first: number | null; last: number | null; best: number | null; points: { date: ISODate; value: number }[] };
  /** Latest value of each measurement name, with its first recorded value for comparison. */
  measurements: { name: string; unit: string; first: number; last: number; firstDate: ISODate; lastDate: ISODate }[];
  programs: { title: string; active: boolean; items: number }[];
  latestAssessment: string | null;
  generatedAt: ISODate;
}
