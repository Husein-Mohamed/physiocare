import {
  APPOINTMENT_STATUS_LABELS,
  INVOICE_STATUS_LABELS,
  PATIENT_STATUS_LABELS,
  PLAN_STATUS_LABELS,
  type AppointmentStatus,
  type InvoiceStatus,
  type PatientStatus,
  type PlanStatus,
} from '@physio/shared';
import { Badge, type Tone } from '@/components/ui/primitives';

/** Status is always conveyed by text label + colour, never colour alone. */
const appointmentTone: Record<AppointmentStatus, Tone> = {
  SCHEDULED: 'neutral',
  CONFIRMED: 'info',
  CHECKED_IN: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'muted',
  NO_SHOW: 'danger',
};

export const AppointmentStatusBadge = ({ status }: { status: AppointmentStatus }) => (
  <Badge tone={appointmentTone[status]} dot>
    {APPOINTMENT_STATUS_LABELS[status]}
  </Badge>
);

const invoiceTone: Record<InvoiceStatus, Tone> = {
  ISSUED: 'warning',
  PARTIALLY_PAID: 'info',
  PAID: 'success',
  VOID: 'muted',
};

export const InvoiceStatusBadge = ({ status, overdue }: { status: InvoiceStatus; overdue?: boolean }) =>
  overdue ? (
    <Badge tone="danger" dot>
      Overdue
    </Badge>
  ) : (
    <Badge tone={invoiceTone[status]} dot>
      {INVOICE_STATUS_LABELS[status]}
    </Badge>
  );

const patientTone: Record<PatientStatus, Tone> = {
  ACTIVE: 'success',
  INACTIVE: 'muted',
  DISCHARGED: 'neutral',
};
export const PatientStatusBadge = ({ status }: { status: PatientStatus }) => (
  <Badge tone={patientTone[status]}>{PATIENT_STATUS_LABELS[status]}</Badge>
);

const planTone: Record<PlanStatus, Tone> = {
  ACTIVE: 'primary',
  ON_HOLD: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'muted',
};
export const PlanStatusBadge = ({ status }: { status: PlanStatus }) => <Badge tone={planTone[status]}>{PLAN_STATUS_LABELS[status]}</Badge>;

/** Colour accent for calendar blocks (left border), paired with the badge text. */
export const appointmentAccent: Record<AppointmentStatus, string> = {
  SCHEDULED: 'var(--border-strong)',
  CONFIRMED: 'var(--info)',
  CHECKED_IN: 'var(--warning)',
  COMPLETED: 'var(--success)',
  CANCELLED: 'var(--border)',
  NO_SHOW: 'var(--danger)',
};
