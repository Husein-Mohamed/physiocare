'use client';

import { APPOINTMENT_TYPE_LABELS, type Appointment } from '@physio/shared';
import { addDays, addWeeks, differenceInMinutes, endOfDay, format, isSameDay, isToday, setHours, startOfDay, startOfWeek } from 'date-fns';
import { CalendarPlus, ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useIsClient } from '@/lib/use-is-client';
import { AppointmentActions } from '@/components/app/appointment-actions';
import { AppointmentDialog } from '@/components/app/appointment-dialog';
import { useSession } from '@/components/app/session';
import { appointmentAccent, AppointmentStatusBadge } from '@/components/app/status';
import { Button } from '@/components/ui/button';
import { PageSkeleton } from '@/components/ui/feedback';
import { Select } from '@/components/ui/form';
import { Avatar, Card, Dialog, DialogContent, FilterBar, PageHeader, Segmented } from '@/components/ui/primitives';
import { useAppointments, useClinicians } from '@/lib/queries';
import { cn, fmtTime } from '@/lib/utils';

const DAY_START = 7;
const DAY_END = 20;
/** Height of one hour in rem, so the calendar scales with the rest of the UI. */
const HOUR_REM = 4;
const SLOT_MIN = 15;

type View = 'week' | 'day';
const VIEW_OPTIONS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
] as const satisfies readonly { value: View; label: string }[];

export default function SchedulePage() {
  // Dates depend on the browser's time zone, so the calendar renders only on the client.
  const isClient = useIsClient();
  if (!isClient) return <PageSkeleton />;
  return <Schedule />;
}

function Schedule() {
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const { user } = useSession();
  const clinicians = useClinicians();
  // Phones open on a single day; six columns don't fit a narrow screen.
  const [view, setView] = useState<View>(() => (window.matchMedia('(max-width: 767px)').matches ? 'day' : 'week'));
  const [therapistId, setTherapistId] = useState(user.role === 'THERAPIST' ? user.id : '');
  const [booking, setBooking] = useState<{ startsAt: Date } | null>(null);
  const [selected, setSelected] = useState<Appointment | null>(null);

  const days = useMemo(() => {
    if (view === 'day') return [anchor];
    const start = startOfWeek(anchor, { weekStartsOn: 1 });
    return Array.from({ length: 6 }, (_, i) => addDays(start, i)); // Mon–Sat
  }, [anchor, view]);

  const range = {
    from: startOfDay(days[0]).toISOString(),
    to: endOfDay(days[days.length - 1]).toISOString(),
  };
  const { data: appointments = [], isFetching } = useAppointments({
    ...range,
    therapistId: therapistId || undefined,
  });

  // Keep the open detail panel in sync after mutations.
  const current = selected ? (appointments.find((a) => a.id === selected.id) ?? selected) : null;

  const step = (dir: 1 | -1) => setAnchor(view === 'week' ? addWeeks(anchor, dir) : addDays(anchor, dir));
  const title =
    view === 'week' ? `${format(days[0], 'd MMM')} – ${format(days[days.length - 1], 'd MMM yyyy')}` : format(anchor, 'EEEE, d MMMM yyyy');

  return (
    <>
      <PageHeader
        title="Schedule"
        description="Click an empty slot to book. Overlaps are checked automatically."
        actions={
          <Button onClick={() => setBooking({ startsAt: setHours(anchor, 9) })}>
            <CalendarPlus /> Book appointment
          </Button>
        }
      />

      <Card className="overflow-hidden">
        {/* Toolbar */}
        <FilterBar>
          <div className="flex items-center gap-1">
            <Button variant="secondary" size="icon-sm" onClick={() => step(-1)} aria-label={`Previous ${view}`}>
              <ChevronLeft />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setAnchor(startOfDay(new Date()))}>
              Today
            </Button>
            <Button variant="secondary" size="icon-sm" onClick={() => step(1)} aria-label={`Next ${view}`}>
              <ChevronRight />
            </Button>
          </div>
          <h2 className="font-semibold" aria-live="polite">
            {title}
          </h2>
          {isFetching && <span className="text-xs text-muted">Updating…</span>}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="w-52">
              <Select value={therapistId} onChange={(e) => setTherapistId(e.target.value)} aria-label="Filter by clinician">
                <option value="">All clinicians</option>
                {clinicians.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <Segmented value={view} onChange={setView} options={VIEW_OPTIONS} label="View" />
          </div>
        </FilterBar>

        <CalendarGrid days={days} appointments={appointments} onSlot={(d) => setBooking({ startsAt: d })} onSelect={setSelected} />
      </Card>

      {/* Clinician legend: identity is also printed on each block, never colour alone. */}
      {!therapistId && !!clinicians.data?.length && (
        <div className="mt-3 flex flex-wrap items-center gap-4 text-[0.8125rem] text-muted">
          {clinicians.data.map((c) => (
            <span key={c.id} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
              {c.name}
            </span>
          ))}
        </div>
      )}

      <AppointmentDialog
        open={!!booking}
        onOpenChange={(o) => !o && setBooking(null)}
        defaults={
          booking
            ? {
                startsAt: booking.startsAt,
                therapistId: therapistId || undefined,
              }
            : undefined
        }
      />

      <Dialog open={!!current} onOpenChange={(o) => !o && setSelected(null)}>
        {current && (
          <DialogContent
            size="sm"
            title={`${current.patient.firstName} ${current.patient.lastName}`}
            description={`${format(new Date(current.startsAt), 'EEEE d MMM')} · ${fmtTime(current.startsAt)}–${fmtTime(current.endsAt)}`}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <AppointmentStatusBadge status={current.status} />
                <span className="text-sm text-muted">{APPOINTMENT_TYPE_LABELS[current.type]}</span>
                {current.room && <span className="text-sm text-muted">· {current.room}</span>}
              </div>
              <div className="space-y-2 rounded-lg bg-surface-2 p-3 text-sm">
                <p className="flex items-center gap-2">
                  <Avatar name={current.therapist.name} color={current.therapist.color} size="sm" />
                  {current.therapist.name}
                </p>
                <p className="flex items-center gap-2 text-muted">
                  <Phone className="size-4" aria-hidden="true" />
                  <a href={`tel:${current.patient.phone}`} className="hover:text-fg">
                    {current.patient.phone}
                  </a>
                </p>
                {current.notes && <p className="text-fg-2">“{current.notes}”</p>}
                {current.cancellationReason && <p className="text-danger">Cancelled: {current.cancellationReason}</p>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button variant="link" asChild>
                  <Link href={`/patients/${current.patientId}`}>Open patient record</Link>
                </Button>
                <AppointmentActions appointment={current} />
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

/** Assigns side-by-side lanes to overlapping appointments within a day. */
function layoutDay(items: Appointment[]) {
  const sorted = [...items].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
  const placed: { a: Appointment; lane: number; lanes: number }[] = [];
  let cluster: typeof placed = [];
  let clusterEnd = 0;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    cluster.forEach((c) => (c.lanes = lanes));
    placed.push(...cluster);
    cluster = [];
  };
  for (const a of sorted) {
    const start = +new Date(a.startsAt);
    const end = +new Date(a.endsAt);
    if (cluster.length && start >= clusterEnd) flush();
    const used = new Set(cluster.filter((c) => +new Date(c.a.endsAt) > start).map((c) => c.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    cluster.push({ a, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, end);
  }
  flush();
  return placed;
}

function CalendarGrid({
  days,
  appointments,
  onSlot,
  onSelect,
}: {
  days: Date[];
  appointments: Appointment[];
  onSlot: (d: Date) => void;
  onSelect: (a: Appointment) => void;
}) {
  const hours = Array.from({ length: DAY_END - DAY_START }, (_, i) => DAY_START + i);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  /** Offset from the top of the grid, in rem. */
  const top = (d: Date) => ((d.getHours() - DAY_START) * 60 + d.getMinutes()) * (HOUR_REM / 60);

  return (
    // The grid scrolls inside its own box so the day headers stay pinned; it opens at 08:00.
    <div
      className="max-h-[calc(100dvh-15rem)] min-h-96 overflow-auto"
      ref={(el) => {
        if (el && el.dataset.scrolled !== '1') {
          el.dataset.scrolled = '1';
          const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
          el.scrollTop = HOUR_REM * rootPx - 12; // keep the 08:00 label clear of the header
        }
      }}
    >
      <div className={cn(days.length > 1 && 'min-w-[47.5rem]')}>
        {/* Day headers */}
        <div
          className="sticky top-0 z-30 grid border-b border-border bg-surface"
          style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, 1fr)` }}
        >
          <div />
          {days.map((d) => (
            <div key={d.toISOString()} className="border-l border-border px-3 py-2.5 text-center">
              <p className="text-xs font-medium text-muted uppercase">{format(d, 'EEE')}</p>
              <p
                className={cn(
                  'mx-auto mt-0.5 grid size-7 place-items-center rounded-full text-sm font-semibold',
                  isToday(d) && 'bg-primary text-primary-fg',
                )}
              >
                {format(d, 'd')}
              </p>
            </div>
          ))}
        </div>

        <div className="relative grid" style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, 1fr)` }}>
          {/* Hour gutter */}
          <div>
            {hours.map((h) => (
              <div key={h} className="relative text-right" style={{ height: `${HOUR_REM}rem` }}>
                <span className="absolute -top-2 right-2 text-[0.6875rem] text-muted tabular">
                  {h === DAY_START ? '' : `${String(h).padStart(2, '0')}:00`}
                </span>
              </div>
            ))}
          </div>

          {days.map((day) => {
            const dayItems = layoutDay(appointments.filter((a) => isSameDay(new Date(a.startsAt), day)));
            return (
              <div key={day.toISOString()} className={cn('relative border-l border-border', isToday(day) && 'bg-primary-soft/25')}>
                {/* Clickable 15-minute slots */}
                {hours.map((h) => (
                  <div key={h} className="border-b border-border/70" style={{ height: `${HOUR_REM}rem` }}>
                    {[0, 15, 30, 45].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          const d = new Date(day);
                          d.setHours(h, m, 0, 0);
                          onSlot(d);
                        }}
                        className="block w-full hover:bg-primary-soft/60 focus-visible:bg-primary-soft focus-visible:outline-none"
                        style={{ height: `${HOUR_REM / (60 / SLOT_MIN)}rem` }}
                        aria-label={`Book ${format(day, 'EEEE d MMM')} at ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`}
                        tabIndex={m === 0 ? 0 : -1}
                      />
                    ))}
                  </div>
                ))}

                {/* Appointments */}
                {dayItems.map(({ a, lane, lanes }) => {
                  const start = new Date(a.startsAt);
                  const minutes = differenceInMinutes(new Date(a.endsAt), start);
                  const inactive = a.status === 'CANCELLED' || a.status === 'NO_SHOW';
                  return (
                    <button
                      key={a.id}
                      onClick={() => onSelect(a)}
                      className={cn(
                        '@container absolute overflow-hidden rounded-md border border-border bg-surface px-1.5 py-1 text-left shadow-sm transition-shadow hover:z-10 hover:shadow-md',
                        inactive && 'opacity-55',
                      )}
                      style={{
                        top: `calc(${top(start)}rem + 1px)`,
                        height: `max(calc(${minutes * (HOUR_REM / 60)}rem - 2px), 1.375rem)`,
                        left: `calc(${(lane / lanes) * 100}% + 2px)`,
                        width: `calc(${100 / lanes}% - 4px)`,
                        borderLeft: `3px solid ${appointmentAccent[a.status]}`,
                      }}
                      aria-label={`${a.patient.firstName} ${a.patient.lastName}, ${fmtTime(a.startsAt)} to ${fmtTime(a.endsAt)}, with ${a.therapist.name}, ${a.status.toLowerCase().replace('_', ' ')}`}
                    >
                      {/* Narrow lanes (several clinicians at once) show the first name; wider blocks the full name. */}
                      <p className={cn('flex min-w-0 items-center gap-1 text-xs font-semibold', inactive && 'line-through')}>
                        <span
                          className="size-1.5 shrink-0 rounded-full @[7.5rem]:hidden"
                          style={{ backgroundColor: a.therapist.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate @[7.5rem]:hidden">{a.patient.firstName}</span>
                        <span className="hidden truncate @[7.5rem]:inline">
                          {a.patient.firstName} {a.patient.lastName}
                        </span>
                      </p>
                      {minutes >= 30 && (
                        <p className="flex items-center gap-1 truncate text-[0.6875rem] text-muted tabular">
                          <span
                            className="hidden size-1.5 shrink-0 rounded-full @[7.5rem]:inline-block"
                            style={{ backgroundColor: a.therapist.color }}
                            aria-hidden="true"
                          />
                          {fmtTime(a.startsAt)}
                          <span className="hidden @[7.5rem]:inline">· {a.therapist.name.split(' ')[0]}</span>
                        </p>
                      )}
                    </button>
                  );
                })}

                {/* Now indicator */}
                {isToday(day) && now.getHours() >= DAY_START && now.getHours() < DAY_END && (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                    style={{ top: `${top(now)}rem` }}
                    aria-hidden="true"
                  >
                    <span className="-ml-1 size-2 rounded-full bg-danger" />
                    <span className="h-px flex-1 bg-danger" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
