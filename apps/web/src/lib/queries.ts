'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import type {
  Appointment,
  AppointmentSeriesResult,
  AppointmentStatusInput,
  AuditLogEntry,
  ChangePasswordInput,
  ClinicalNote,
  ClinicSettings,
  ClinicSettingsInput,
  CreateAppointmentInput,
  CreateAppointmentSeriesInput,
  CreateExerciseInput,
  CreateInvoiceInput,
  CreateNoteInput,
  CreatePatientInput,
  CreatePlanInput,
  CreateProgramInput,
  CreateUserInput,
  DashboardSummary,
  Exercise,
  ExerciseProgram,
  Invoice,
  Paginated,
  Patient,
  PatientListItem,
  PatientProgressReport,
  PaymentInput,
  ReportsSummary,
  Role,
  TreatmentPlan,
  UpdateAppointmentInput,
  UpdateExerciseInput,
  UpdateNoteInput,
  UpdatePatientInput,
  UpdatePlanInput,
  UpdateProgramInput,
  UpdateUserInput,
  User,
} from '@physio/shared';
import { api } from './api';

type Params = Record<string, string | number | boolean | undefined>;

/** Query-key factory: one place defines cache identity and invalidation scopes. */
export const qk = {
  me: ['me'] as const,
  clinicians: ['clinicians'] as const,
  dashboard: ['dashboard'] as const,
  patients: (p?: Params) => (p ? (['patients', 'list', p] as const) : (['patients'] as const)),
  patient: (id: string) => ['patients', 'detail', id] as const,
  appointments: (p?: Params) => (p ? (['appointments', 'range', p] as const) : (['appointments'] as const)),
  history: (patientId: string, page: number) => ['appointments', 'history', patientId, page] as const,
  plans: (patientId: string) => ['plans', patientId] as const,
  notes: (patientId: string) => ['notes', patientId] as const,
  unsignedNotes: ['notes', 'unsigned'] as const,
  exercises: (p?: Params) => (p ? (['exercises', p] as const) : (['exercises'] as const)),
  programs: (patientId: string) => ['programs', patientId] as const,
  invoices: (p?: Params) => (p ? (['invoices', 'list', p] as const) : (['invoices'] as const)),
  invoice: (id: string) => ['invoices', 'detail', id] as const,
  unbilled: (patientId: string) => ['invoices', 'unbilled', patientId] as const,
  users: (p?: Params) => (p ? (['users', p] as const) : (['users'] as const)),
  audit: (p: Params) => ['audit', p] as const,
  settings: ['settings'] as const,
  reports: (months: number) => ['reports', months] as const,
  progressReport: (patientId: string) => ['progress-report', patientId] as const,
};

function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: QueryKey[]) => Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

/* ── Session ──────────────────────────────────────────────────────────── */

export interface Me {
  id: string;
  email: string;
  name: string;
  role: Role;
  color: string;
  specialty: string | null;
  phone: string | null;
}

export const useMe = () =>
  useQuery({
    queryKey: qk.me,
    queryFn: () => api<Me>('/auth/me'),
    staleTime: 5 * 60_000,
  });

export const useChangePassword = () =>
  useMutation({
    mutationFn: (body: ChangePasswordInput) => api('/auth/change-password', { method: 'POST', body }),
  });

export async function logout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
  // A full load (not router.push) drops every cached patient record from memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign('/login');
}

/* ── Dashboard & reference data ───────────────────────────────────────── */

export const useDashboard = () =>
  useQuery({
    queryKey: qk.dashboard,
    queryFn: () =>
      api<DashboardSummary>('/dashboard', {
        query: { tzOffset: new Date().getTimezoneOffset() },
      }),
    refetchInterval: 60_000,
  });

export interface Clinician {
  id: string;
  name: string;
  color: string;
  specialty: string | null;
}
export const useClinicians = () =>
  useQuery({
    queryKey: qk.clinicians,
    queryFn: () => api<Clinician[]>('/users/clinicians'),
    staleTime: 5 * 60_000,
  });

/* ── Patients ─────────────────────────────────────────────────────────── */

export const usePatients = (params: Params, enabled = true) =>
  useQuery({
    queryKey: qk.patients(params),
    queryFn: ({ signal }) => api<Paginated<PatientListItem>>('/patients', { query: params, signal }),
    placeholderData: keepPreviousData,
    enabled,
  });

export const usePatient = (id: string) =>
  useQuery({
    queryKey: qk.patient(id),
    queryFn: () => api<Patient>(`/patients/${id}`),
  });

export function useSavePatient(id?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: CreatePatientInput | UpdatePatientInput) =>
      id ? api<Patient>(`/patients/${id}`, { method: 'PATCH', body }) : api<Patient>('/patients', { method: 'POST', body }),
    onSuccess: () => invalidate(qk.patients(), qk.dashboard),
  });
}

/* ── Appointments ─────────────────────────────────────────────────────── */

export const useAppointments = (params: { from: string; to: string; therapistId?: string; patientId?: string }) =>
  useQuery({
    queryKey: qk.appointments(params),
    queryFn: ({ signal }) => api<Appointment[]>('/appointments', { query: params, signal }),
    placeholderData: keepPreviousData,
  });

export const useAppointmentHistory = (patientId: string, page: number) =>
  useQuery({
    queryKey: qk.history(patientId, page),
    queryFn: () =>
      api<Paginated<Appointment>>('/appointments/history', {
        query: { patientId, page, pageSize: 10 },
      }),
    placeholderData: keepPreviousData,
  });

export function useSaveAppointment(id?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    meta: { silent: true }, // conflicts are shown inline in the dialog
    mutationFn: (body: CreateAppointmentInput | UpdateAppointmentInput) =>
      id ? api<Appointment>(`/appointments/${id}`, { method: 'PATCH', body }) : api<Appointment>('/appointments', { method: 'POST', body }),
    onSuccess: () => invalidate(qk.appointments(), qk.dashboard, qk.patients()),
  });
}

export function useAppointmentStatus() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: AppointmentStatusInput & { id: string }) =>
      api<Appointment>(`/appointments/${id}/status`, { method: 'PATCH', body }),
    onSuccess: () => invalidate(qk.appointments(), qk.dashboard, ['invoices', 'unbilled']),
  });
}

/* ── Clinical ─────────────────────────────────────────────────────────── */

export const usePlans = (patientId: string, enabled = true) =>
  useQuery({
    queryKey: qk.plans(patientId),
    queryFn: () => api<TreatmentPlan[]>(`/treatment-plans/patient/${patientId}`),
    enabled,
  });

export function useSavePlan(patientId: string, id?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: CreatePlanInput | UpdatePlanInput) =>
      id
        ? api<TreatmentPlan>(`/treatment-plans/${id}`, {
            method: 'PATCH',
            body,
          })
        : api<TreatmentPlan>('/treatment-plans', { method: 'POST', body }),
    onSuccess: () => invalidate(qk.plans(patientId)),
  });
}

export const useNotes = (patientId: string, enabled = true) =>
  useQuery({
    queryKey: qk.notes(patientId),
    queryFn: () => api<ClinicalNote[]>(`/notes/patient/${patientId}`),
    enabled,
  });

export type UnsignedNote = ClinicalNote & {
  patient: { id: string; mrn: string; firstName: string; lastName: string };
};
export const useUnsignedNotes = (enabled = true) =>
  useQuery({
    queryKey: qk.unsignedNotes,
    queryFn: () => api<UnsignedNote[]>('/notes/unsigned'),
    enabled,
  });

export function useSaveNote(patientId: string, id?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: CreateNoteInput | UpdateNoteInput) =>
      id ? api<ClinicalNote>(`/notes/${id}`, { method: 'PATCH', body }) : api<ClinicalNote>('/notes', { method: 'POST', body }),
    onSuccess: () => invalidate(['notes'], qk.appointments(), qk.dashboard),
  });
}

export function useSignNote(patientId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api<ClinicalNote>(`/notes/${id}/sign`, { method: 'POST' }),
    onSuccess: () => invalidate(['notes'], qk.plans(patientId), qk.dashboard),
  });
}

export function useDeleteNote() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api(`/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(['notes'], qk.appointments(), qk.dashboard),
  });
}

/* ── Exercises & programmes ───────────────────────────────────────────── */

export const useExercises = (params: Params, enabled = true) =>
  useQuery({
    queryKey: qk.exercises(params),
    queryFn: ({ signal }) => api<Paginated<Exercise>>('/exercises', { query: params, signal }),
    placeholderData: keepPreviousData,
    enabled,
  });

export function useSaveExercise(id?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: CreateExerciseInput | UpdateExerciseInput) =>
      id ? api<Exercise>(`/exercises/${id}`, { method: 'PATCH', body }) : api<Exercise>('/exercises', { method: 'POST', body }),
    onSuccess: () => invalidate(qk.exercises()),
  });
}

export function useArchiveExercise() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api(`/exercises/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(qk.exercises()),
  });
}

export const usePrograms = (patientId: string, enabled = true) =>
  useQuery({
    queryKey: qk.programs(patientId),
    queryFn: () => api<ExerciseProgram[]>(`/programs/patient/${patientId}`),
    enabled,
  });

export function useSaveProgram(patientId: string, id?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: CreateProgramInput | UpdateProgramInput) =>
      id ? api<ExerciseProgram>(`/programs/${id}`, { method: 'PATCH', body }) : api<ExerciseProgram>('/programs', { method: 'POST', body }),
    onSuccess: () => invalidate(qk.programs(patientId)),
  });
}

/* ── Billing ──────────────────────────────────────────────────────────── */

export const useInvoices = (params: Params, enabled = true) =>
  useQuery({
    queryKey: qk.invoices(params),
    queryFn: ({ signal }) => api<Paginated<Invoice>>('/invoices', { query: params, signal }),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useInvoice = (id: string) =>
  useQuery({
    queryKey: qk.invoice(id),
    queryFn: () => api<Invoice>(`/invoices/${id}`),
  });

export interface UnbilledAppointment {
  id: string;
  startsAt: string;
  type: Appointment['type'];
  therapist: { name: string };
}
export const useUnbilled = (patientId: string | undefined) =>
  useQuery({
    queryKey: qk.unbilled(patientId ?? ''),
    queryFn: () => api<UnbilledAppointment[]>(`/invoices/unbilled/${patientId}`),
    enabled: !!patientId,
  });

export function useCreateInvoice() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: CreateInvoiceInput) => api<Invoice>('/invoices', { method: 'POST', body }),
    onSuccess: () => invalidate(qk.invoices(), qk.dashboard),
  });
}

export function useRecordPayment(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: PaymentInput) => api<Invoice>(`/invoices/${id}/payments`, { method: 'POST', body }),
    onSuccess: () => invalidate(qk.invoices(), qk.dashboard),
  });
}

export function useVoidInvoice(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (reason: string) =>
      api<Invoice>(`/invoices/${id}/void`, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => invalidate(qk.invoices(), qk.dashboard),
  });
}

/* ── Administration ───────────────────────────────────────────────────── */

export const useUsers = (params: Params) =>
  useQuery({
    queryKey: qk.users(params),
    queryFn: () => api<Paginated<User>>('/users', { query: params }),
    placeholderData: keepPreviousData,
  });

export function useSaveUser(id?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: CreateUserInput | UpdateUserInput) =>
      id ? api<User>(`/users/${id}`, { method: 'PATCH', body }) : api<User>('/users', { method: 'POST', body }),
    onSuccess: () => invalidate(qk.users(), qk.clinicians),
  });
}

export const useResetPassword = () =>
  useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      api(`/users/${id}/reset-password`, {
        method: 'POST',
        body: { password },
      }),
  });

export const useAuditLogs = (params: Params) =>
  useQuery({
    queryKey: qk.audit(params),
    queryFn: () => api<Paginated<AuditLogEntry>>('/audit-logs', { query: params }),
    placeholderData: keepPreviousData,
  });

/* ── Clinic settings, reports & care ──────────────────────────────────── */

export const useClinicSettings = () =>
  useQuery({
    queryKey: qk.settings,
    queryFn: () => api<ClinicSettings>('/settings'),
    staleTime: 10 * 60_000,
  });

export function useSaveClinicSettings() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: ClinicSettingsInput) => api<ClinicSettings>('/settings', { method: 'PUT', body }),
    onSuccess: () => invalidate(qk.settings),
  });
}

export const useReports = (months: number, enabled = true) =>
  useQuery({
    queryKey: qk.reports(months),
    queryFn: () => api<ReportsSummary>('/reports/summary', { query: { months, tzOffset: new Date().getTimezoneOffset() } }),
    enabled,
    placeholderData: keepPreviousData,
  });

export const useProgressReport = (patientId: string) =>
  useQuery({
    queryKey: qk.progressReport(patientId),
    queryFn: () => api<PatientProgressReport>(`/patients/${patientId}/progress-report`),
  });

export function useBookSeries() {
  const invalidate = useInvalidate();
  return useMutation({
    meta: { silent: true }, // the outcome is shown inline in the dialog
    mutationFn: (body: CreateAppointmentSeriesInput) => api<AppointmentSeriesResult>('/appointments/series', { method: 'POST', body }),
    onSuccess: () => invalidate(qk.appointments(), qk.dashboard, qk.patients()),
  });
}

export function useDischargePatient(patientId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () =>
      api<{ plansClosed: number; programsEnded: number; appointmentsCancelled: number }>(`/patients/${patientId}/discharge`, {
        method: 'POST',
      }),
    onSuccess: () =>
      invalidate(qk.patients(), qk.plans(patientId), qk.programs(patientId), qk.appointments(), qk.dashboard, ['appointments', 'history']),
  });
}
