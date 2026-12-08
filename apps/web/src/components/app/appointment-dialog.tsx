'use client';

import {
  APPOINTMENT_TYPES,
  APPOINTMENT_TYPE_LABELS,
  type Appointment,
  type AppointmentSeriesResult,
  type AppointmentType,
} from '@physio/shared';
import { addMinutes, addWeeks, differenceInMinutes, format } from 'date-fns';
import { AlertTriangle, CalendarCheck2, CalendarX2, Repeat } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Dialog, DialogContent } from '@/components/ui/primitives';
import { ApiError } from '@/lib/api';
import { useBookSeries, useClinicSettings, useClinicians, useSaveAppointment } from '@/lib/queries';
import { cn, fmtTime, toDateInput } from '@/lib/utils';
import { PatientPicker, type PickedPatient } from './patient-picker';
import { useSession } from './session';

const DURATIONS = [30, 45, 60, 75, 90];
const REPEAT_OPTIONS = [
  { value: 0, label: 'Does not repeat' },
  { value: 1, label: 'Every week' },
  { value: 2, label: 'Every 2 weeks' },
  { value: 4, label: 'Every 4 weeks' },
];
const ROOMS = ['Room 1', 'Room 2', 'Room 3', 'Gym', 'Telehealth'];

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Edit mode. */
  appointment?: Appointment;
  /** Pre-fill for create mode. */
  defaults?: { patient?: PickedPatient; therapistId?: string; startsAt?: Date };
}

export function AppointmentDialog({ open, onOpenChange, appointment, defaults }: Props) {
  const save = useSaveAppointment(appointment?.id);
  const series = useBookSeries();
  const editing = !!appointment;
  // A repeat booking with clashes stays open to show which dates were skipped.
  const [result, setResult] = useState<AppointmentSeriesResult | null>(null);
  const [repeating, setRepeating] = useState(false);
  const close = (o: boolean) => {
    if (!o) {
      setResult(null);
      setRepeating(false);
    }
    onOpenChange(o);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      {result ? (
        <DialogContent
          title="Repeat booking"
          description={`${result.created.length} of ${result.created.length + result.skipped.length} visits booked.`}
          footer={<Button onClick={() => close(false)}>Done</Button>}
        >
          <SeriesSummary result={result} />
        </DialogContent>
      ) : (
        <DialogContent
          title={editing ? 'Edit appointment' : 'Book appointment'}
          description={editing ? 'Reschedule or update the details.' : 'The time is checked against everyone’s calendar before booking.'}
          footer={
            <>
              <Button variant="secondary" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button type="submit" form="appointment-form" loading={save.isPending || series.isPending}>
                {editing ? 'Save changes' : repeating ? 'Book visits' : 'Book appointment'}
              </Button>
            </>
          }
        >
          {/* Mounted only while open, so every opening starts from the props. */}
          <AppointmentForm
            appointment={appointment}
            defaults={defaults}
            save={save}
            series={series}
            onRepeatChange={setRepeating}
            onSeriesBooked={(r) => (r.skipped.length ? setResult(r) : close(false))}
            onDone={() => close(false)}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

function SeriesSummary({ result }: { result: AppointmentSeriesResult }) {
  const rows = [
    ...result.created.map((a) => ({ startsAt: a.startsAt, ok: true, reason: '' })),
    ...result.skipped.map((s) => ({ startsAt: s.startsAt, ok: false, reason: s.reason })),
  ].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
  return (
    <div className="space-y-3">
      <p className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {result.skipped.length === 1 ? 'One date clashed' : `${result.skipped.length} dates clashed`} with another booking and{' '}
        {result.skipped.length === 1 ? 'was' : 'were'} skipped. Book {result.skipped.length === 1 ? 'it' : 'them'} separately from the
        schedule.
      </p>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {rows.map((r) => (
          <li key={r.startsAt} className="flex items-center gap-3 px-3 py-2 text-sm">
            {r.ok ? (
              <CalendarCheck2 className="size-4 shrink-0 text-success" aria-label="Booked" />
            ) : (
              <CalendarX2 className="size-4 shrink-0 text-danger" aria-label="Skipped" />
            )}
            <span className="w-36 shrink-0 tabular">{format(new Date(r.startsAt), 'EEE d MMM, HH:mm')}</span>
            <span className={cn('min-w-0 truncate', r.ok ? 'text-muted' : 'text-danger')}>{r.ok ? 'Booked' : r.reason}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AppointmentForm({
  appointment,
  defaults,
  save,
  series,
  onRepeatChange,
  onSeriesBooked,
  onDone,
}: Pick<Props, 'appointment' | 'defaults'> & {
  save: ReturnType<typeof useSaveAppointment>;
  series: ReturnType<typeof useBookSeries>;
  onRepeatChange: (repeating: boolean) => void;
  onSeriesBooked: (result: AppointmentSeriesResult) => void;
  onDone: () => void;
}) {
  const { user } = useSession();
  const clinicians = useClinicians();
  const defaultDuration = useClinicSettings().data?.defaultDurationMin ?? 45;
  const editing = !!appointment;
  const start = appointment ? new Date(appointment.startsAt) : defaults?.startsAt;
  const [everyWeeks, setEveryWeeks] = useState(0);
  const [visits, setVisits] = useState(6);

  const [patient, setPatient] = useState<PickedPatient | null>(appointment?.patient ?? defaults?.patient ?? null);
  const [therapistId, setTherapistId] = useState(
    appointment?.therapistId ?? defaults?.therapistId ?? (user.role === 'THERAPIST' ? user.id : ''),
  );
  const [date, setDate] = useState(() => toDateInput(start ?? new Date()));
  const [time, setTime] = useState(start ? format(start, 'HH:mm') : '09:00');
  const [duration, setDuration] = useState(
    appointment ? differenceInMinutes(new Date(appointment.endsAt), new Date(appointment.startsAt)) : defaultDuration,
  );
  const [type, setType] = useState<AppointmentType>(appointment?.type ?? 'FOLLOW_UP');
  const [room, setRoom] = useState(appointment?.room ?? '');
  const [notes, setNotes] = useState(appointment?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState<{
    message: string;
    startsAt?: string;
    endsAt?: string;
  } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!patient) errs.patient = 'Choose a patient';
    if (!therapistId) errs.therapist = 'Choose a physiotherapist';
    if (!date) errs.date = 'Choose a date';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const startsAt = new Date(`${date}T${time}`);
    const endsAt = addMinutes(startsAt, duration);

    if (!editing && everyWeeks > 0) {
      // Slots are computed here, in local time, so 09:00 stays 09:00 across daylight-saving changes.
      const slots = repeatDates(startsAt, everyWeeks, visits).map((s) => ({
        startsAt: s.toISOString(),
        endsAt: addMinutes(s, duration).toISOString(),
      }));
      try {
        setConflict(null);
        const result = await series.mutateAsync({
          patientId: patient!.id,
          therapistId,
          type,
          room: room || null,
          notes: notes || null,
          slots,
        });
        if (!result.created.length) {
          setConflict({ message: 'Every date in this series clashes with an existing booking.' });
          return;
        }
        if (!result.skipped.length) toast.success(`Booked ${result.created.length} visits for ${patient!.firstName}`);
        onSeriesBooked(result);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not book');
      }
      return;
    }

    const body = {
      ...(editing ? {} : { patientId: patient!.id }),
      therapistId,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      type,
      room: room || null,
      notes: notes || null,
    };

    try {
      setConflict(null);
      await save.mutateAsync(body as never);
      toast.success(editing ? 'Appointment updated' : `Booked ${patient!.firstName} for ${format(startsAt, 'EEE d MMM, HH:mm')}`);
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const c = err.data.conflict as { startsAt: string; endsAt: string } | undefined;
        setConflict({
          message: err.message,
          startsAt: c?.startsAt,
          endsAt: c?.endsAt,
        });
      } else {
        toast.error(err instanceof Error ? err.message : 'Could not save');
      }
    }
  };

  return (
    <form id="appointment-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
      {conflict && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning sm:col-span-2"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-medium">That time isn’t available.</span> {conflict.message}
            {conflict.startsAt && conflict.endsAt && (
              <>
                {' '}
                ({fmtTime(conflict.startsAt)}–{fmtTime(conflict.endsAt)}).
              </>
            )}{' '}
            Try another time or clinician.
          </span>
        </div>
      )}
      <Field label="Patient" required error={errors.patient} className="sm:col-span-2">
        <PatientPicker value={patient} onChange={setPatient} invalid={!!errors.patient} disabled={editing} />
      </Field>
      <Field label="Physiotherapist" required error={errors.therapist} className="sm:col-span-2">
        <Select value={therapistId} onChange={(e) => setTherapistId(e.target.value)}>
          <option value="">Select…</option>
          {clinicians.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.specialty ? ` — ${c.specialty}` : ''}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Date" required error={errors.date}>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start">
          <Input type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Field label="Duration">
          <Select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
            {[...new Set([...DURATIONS, duration])]
              .sort((a, b) => a - b)
              .map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
          </Select>
        </Field>
      </div>
      <Field label="Visit type">
        <Select value={type} onChange={(e) => setType(e.target.value as AppointmentType)}>
          {APPOINTMENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {APPOINTMENT_TYPE_LABELS[t]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Room">
        <Select value={room} onChange={(e) => setRoom(e.target.value)}>
          <option value="">Not assigned</option>
          {ROOMS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
      </Field>
      {!editing && (
        <fieldset className="rounded-xl border border-border bg-surface-2/50 p-3.5 sm:col-span-2">
          <legend className="sr-only">Repeat</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Repeat">
              <Select
                value={everyWeeks}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setEveryWeeks(v);
                  onRepeatChange(v > 0);
                }}
              >
                {REPEAT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            {everyWeeks > 0 && (
              <Field label="Number of visits" hint="Including the first one. Up to 26.">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={26}
                  value={visits}
                  onChange={(e) => setVisits(Math.min(26, Math.max(2, Number(e.target.value) || 2)))}
                />
              </Field>
            )}
          </div>
          {everyWeeks > 0 && date && time && (
            <p className="mt-3 flex items-center gap-2 text-[0.8125rem] text-fg-2">
              <Repeat className="size-3.5 text-muted" aria-hidden="true" />
              {(() => {
                const dates = repeatDates(new Date(`${date}T${time}`), everyWeeks, visits);
                return (
                  <span>
                    {visits} visits on {format(dates[0], 'EEEE')}s at {time}, {format(dates[0], 'd MMM')} to{' '}
                    {format(dates.at(-1)!, 'd MMM yyyy')}. Dates that clash are skipped and listed.
                  </span>
                );
              })()}
            </p>
          )}
        </fieldset>
      )}
      <Field label="Booking notes" hint="Visible to staff. Not part of the clinical record." className="sm:col-span-2">
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Bring MRI report" />
      </Field>
    </form>
  );
}

/** `count` dates, `everyWeeks` weeks apart, starting with `first`. Local-time arithmetic (DST-safe). */
const repeatDates = (first: Date, everyWeeks: number, count: number) =>
  Array.from({ length: count }, (_, i) => addWeeks(first, i * everyWeeks));
