'use client';

import { APPOINTMENT_TYPE_LABELS, type DashboardSummary } from '@physio/shared';
import { format } from 'date-fns';
import {
  AlarmClock,
  ArrowRight,
  CalendarCheck,
  CalendarPlus,
  ChevronRight,
  CircleCheck,
  DoorOpen,
  ClipboardList,
  Coins,
  FilePen,
  Phone,
  PhoneCall,
  UserPlus,
  Users,
  UserX,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AppointmentActions } from '@/components/app/appointment-actions';
import { AppointmentDialog } from '@/components/app/appointment-dialog';
import { WeekLoadChart } from '@/components/app/charts';
import { useSession } from '@/components/app/session';
import { CountUp } from '@/components/ui/count-up';
import { appointmentAccent, AppointmentStatusBadge } from '@/components/app/status';
import { Button } from '@/components/ui/button';
import { ErrorState, PageSkeleton } from '@/components/ui/feedback';
import { Avatar, Badge, Card } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useDashboard } from '@/lib/queries';
import { useNow } from '@/lib/use-now';
import { cn, fmtTime, money } from '@/lib/utils';

type Appt = DashboardSummary['today']['appointments'][number];

/** A patient counts as late this long after their start time without being checked in. */
const LATE_AFTER_MIN = 10;

const isOpen = (a: Appt) => a.status === 'SCHEDULED' || a.status === 'CONFIRMED';
const isDone = (a: Appt) => a.status === 'COMPLETED' || a.status === 'CANCELLED' || a.status === 'NO_SHOW';
const minutesUntil = (iso: string, now: Date) => Math.round((new Date(iso).getTime() - now.getTime()) / 60_000);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function DashboardPage() {
  const { data, isPending, isError, error, refetch } = useDashboard();
  if (isPending) return <PageSkeleton />;
  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;
  return <Dashboard data={data} />;
}

function Dashboard({ data }: { data: DashboardSummary }) {
  const { user, canBill } = useSession();
  const now = useNow();
  const [booking, setBooking] = useState(false);
  const isTherapist = user.role === 'THERAPIST';

  const appts = data.today.appointments;
  const inSession = appts.filter((a) => a.status === 'CHECKED_IN');
  const upcoming = appts.filter(isOpen);
  const late = upcoming.filter((a) => minutesUntil(a.startsAt, now) <= -LATE_AFTER_MIN);
  const missingNotes = isTherapist ? appts.filter((a) => a.status === 'COMPLETED' && !a.hasNote).length : 0;

  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="stagger">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-primary-soft-fg">{format(now, 'EEEE, d MMMM yyyy')}</p>
          <h1 className="title-fx mt-1 text-[2rem] leading-tight font-bold tracking-tight">
            {greeting}, {user.name.split(' ')[0]}
          </h1>
          <p className="mt-1 text-[0.9375rem] text-muted">{daySummary(data, inSession.length, upcoming[0], isTherapist)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" asChild>
            <Link href="/patients/new">
              <UserPlus /> New patient
            </Link>
          </Button>
          <Button onClick={() => setBooking(true)}>
            <CalendarPlus /> Book appointment
          </Button>
        </div>
      </header>

      {/* 1 · What's happening right now */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <NowAndNext upcoming={upcoming} inSession={inSession} now={now} isTherapist={isTherapist} onBook={() => setBooking(true)} />
        <DayProgress appts={appts} />
      </div>

      {/* 2 · Key numbers, each one a way into the detail */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Users}
          label="Active patients"
          value={<CountUp value={data.patients.active} />}
          valueText={String(data.patients.active)}
          accent="blue"
          context="New this month"
          meter={{
            label: 'New patients this month',
            value: `+${data.patients.newThisMonth}`,
            pct: pctOf(data.patients.newThisMonth, data.patients.active),
            tone: 'primary',
          }}
          href="/patients"
        />
        <Kpi
          icon={UserX}
          label="No-show rate"
          value={
            data.month.noShowRate === null ? '—' : <CountUp value={Math.round(data.month.noShowRate * 100)} format={(n) => `${Math.round(n)}%`} />
          }
          valueText={data.month.noShowRate === null ? 'not available' : `${Math.round(data.month.noShowRate * 100)}%`}
          accent="rose"
          context="Missed this month"
          tone={data.month.noShowRate !== null && data.month.noShowRate > 0.1 ? 'warning' : undefined}
          meter={{
            label: 'No-show rate',
            value: plural(data.month.noShow, 'visit'),
            pct: Math.round((data.month.noShowRate ?? 0) * 100),
            tone: 'danger',
          }}
        />
        {canBill && data.billing ? (
          <>
            <Kpi
              icon={Wallet}
              label="Outstanding"
              value={<CountUp value={data.billing.outstanding} format={money} />}
              valueText={money(data.billing.outstanding)}
              accent="amber"
              context={data.billing.overdueCount ? `${data.billing.overdueCount} overdue` : 'Nothing overdue'}
              tone={data.billing.overdueCount ? 'warning' : undefined}
              meter={{
                label: 'Unpaid share of this month’s billing',
                value: 'Unpaid',
                pct: pctOf(data.billing.outstanding, data.billing.outstanding + data.billing.collectedThisMonth),
                tone: 'warning',
              }}
              href="/billing?status=OUTSTANDING"
            />
            <Kpi
              icon={Coins}
              label="Collected"
              value={<CountUp value={data.billing.collectedThisMonth} format={money} />}
              valueText={money(data.billing.collectedThisMonth)}
              accent="emerald"
              context={`Since 1 ${format(now, 'MMM')}`}
              meter={{
                label: 'Collected share of this month’s billing',
                value: 'Collected',
                pct: pctOf(data.billing.collectedThisMonth, data.billing.outstanding + data.billing.collectedThisMonth),
                tone: 'success',
              }}
              href="/billing?status=PAID"
            />
          </>
        ) : (
          <>
            <Kpi
              icon={ClipboardList}
              label="Notes to sign"
              value={<CountUp value={data.unsignedNotes} />}
              valueText={String(data.unsignedNotes)}
              accent="amber"
              context={data.unsignedNotes ? 'Sign within 24 h of the visit' : 'All signed'}
              tone={data.unsignedNotes ? 'warning' : undefined}
              href="/notes"
            />
            <Kpi
              icon={CalendarCheck}
              label="Visits this month"
              value={<CountUp value={data.month.completed} />}
              valueText={String(data.month.completed)}
              accent="emerald"
              context={`${plural(data.month.cancelled, 'cancellation')}`}
              meter={{
                label: 'Completed share of booked visits',
                value: 'Completed',
                pct: pctOf(data.month.completed, data.month.completed + data.month.cancelled + data.month.noShow),
                tone: 'success',
              }}
            />
          </>
        )}
      </div>

      {/* 3 · The full day, plus what needs attention */}
      <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <TodaySchedule appts={appts} now={now} isTherapist={isTherapist} onBook={() => setBooking(true)} />
        <div className="space-y-4">
          <NeedsAttention
            items={[
              late.length > 0 && {
                icon: AlarmClock,
                tone: 'warning' as const,
                title: `${plural(late.length, 'patient')} not checked in`,
                detail: 'Past their start time. Check in or mark as no-show.',
                href: '#today-schedule',
              },
              missingNotes > 0 && {
                icon: FilePen,
                title: `Write ${plural(missingNotes, 'note')} for today`,
                detail: 'Completed visits without a clinical note.',
                href: '#today-schedule',
              },
              isTherapist &&
                data.unsignedNotes > 0 && {
                  icon: ClipboardList,
                  title: `Sign ${plural(data.unsignedNotes, 'draft note')}`,
                  detail: 'Drafts become part of the record once signed.',
                  href: '/notes',
                },
              !!data.billing?.overdueCount && {
                icon: Wallet,
                tone: 'danger' as const,
                title: `${plural(data.billing.overdueCount, 'overdue invoice')}`,
                detail: `${money(data.billing.outstanding)} outstanding in total.`,
                href: '/billing?status=OVERDUE',
              },
              !isTherapist &&
                data.tomorrow.unconfirmed > 0 && {
                  icon: PhoneCall,
                  title: `Confirm ${data.tomorrow.unconfirmed} of tomorrow's ${plural(data.tomorrow.total, 'booking')}`,
                  detail: 'A reminder call the day before cuts no-shows.',
                  href: '/schedule',
                },
            ]}
          />
          <Card>
            <SectionTitle title="Next 7 days" detail={isTherapist ? 'Your bookings per day' : 'Clinic bookings per day'} />
            <div className="px-3 pt-2 pb-3">
              <WeekLoadChart data={data.week} />
            </div>
          </Card>
        </div>
      </div>

      <AppointmentDialog open={booking} onOpenChange={setBooking} />
    </div>
  );
}

function daySummary(data: DashboardSummary, inSession: number, next: Appt | undefined, isTherapist: boolean) {
  const { total, completed } = data.today;
  if (total === 0) return isTherapist ? 'Nothing on your list today.' : 'Nothing booked in the clinic today.';
  const parts = [`${completed} of ${plural(total, 'visit')} done`];
  if (inSession) parts.push(`${inSession} in session`);
  parts.push(next ? `next at ${fmtTime(next.startsAt)}` : 'no more visits to start');
  return parts.join(' · ');
}

/* ── Now & next ───────────────────────────────────────────────────────── */

function NowAndNext({
  upcoming,
  inSession,
  now,
  isTherapist,
  onBook,
}: {
  upcoming: Appt[];
  inSession: Appt[];
  now: Date;
  isTherapist: boolean;
  onBook: () => void;
}) {
  const next = upcoming[0];
  const after = upcoming.slice(1);

  return (
    <Card className="grid overflow-hidden md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      {/* Up next */}
      <section className="p-5" aria-labelledby="up-next">
        <Eyebrow id="up-next">Up next</Eyebrow>
        {next ? (
          <>
            <div className="mt-3 flex items-start gap-4">
              <StartsIn appt={next} now={now} />
              <div className="min-w-0 flex-1">
                <Link href={`/patients/${next.patient.id}`} className="block truncate text-lg font-semibold hover:text-primary-ink">
                  {next.patient.firstName} {next.patient.lastName}
                </Link>
                {/* Each detail stays whole, so a narrow card wraps between them rather than mid-item. */}
                <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-sm text-muted">
                  <span className="whitespace-nowrap">{APPOINTMENT_TYPE_LABELS[next.type]}</span>
                  <span className="whitespace-nowrap">
                    · {fmtTime(next.startsAt)}–{fmtTime(next.endsAt)}
                  </span>
                  {next.room && <span className="whitespace-nowrap">· {next.room}</span>}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-2">
                  {!isTherapist && (
                    <span className="flex items-center gap-1.5">
                      <Avatar name={next.therapist.name} color={next.therapist.color} size="sm" />
                      {next.therapist.name}
                    </span>
                  )}
                  {next.patient.phone && (
                    <a href={`tel:${next.patient.phone}`} className="flex items-center gap-1.5 hover:text-primary-ink">
                      <Phone className="size-3.5 text-muted" aria-hidden="true" />
                      {next.patient.phone}
                    </a>
                  )}
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <AppointmentActions appointment={next} />
              {next.status === 'CONFIRMED' && <span className="text-xs text-muted">Confirmed by patient</span>}
            </div>
            {after.length > 0 && (
              <p className="mt-4 border-t border-border pt-3 text-sm text-muted">
                Then{' '}
                <span className="font-medium text-fg-2">
                  {after[0].patient.firstName} {after[0].patient.lastName}
                </span>{' '}
                at <span className="tabular">{fmtTime(after[0].startsAt)}</span>
                {after.length > 1 && <> and {plural(after.length - 1, 'more visit')}</>}
              </p>
            )}
          </>
        ) : (
          <div className="mt-4 flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-success-soft text-success">
              <CircleCheck className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-medium">No more visits to start today</p>
              <p className="mt-0.5 text-sm text-muted">New bookings for today will show up here.</p>
              <Button variant="soft" size="sm" className="mt-3" onClick={onBook}>
                <CalendarPlus /> Book a visit
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* In session */}
      <section className="flex flex-col border-t border-border bg-surface-2/40 p-5 md:border-t-0 md:border-l" aria-labelledby="in-session">
        <Eyebrow id="in-session">
          In session{inSession.length > 0 && <span className="ml-1.5 text-fg-2 tabular">{inSession.length}</span>}
        </Eyebrow>
        {inSession.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
            <span className="grid size-10 place-items-center rounded-full border border-dashed border-border-strong text-muted">
              <DoorOpen className="size-4.5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-medium text-fg-2">No one checked in</p>
            <p className="mt-0.5 max-w-60 text-[0.8125rem] text-muted">
              Patients appear here when you check them in, with a one-click Complete.
            </p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {inSession.map((a) => (
              <li key={a.id} className="@container flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2.5">
                <span className="relative flex size-2.5 shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-warning opacity-60 motion-reduce:hidden" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-warning" />
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/patients/${a.patient.id}`} className="block truncate text-sm font-medium hover:text-primary-ink">
                    {a.patient.firstName} {a.patient.lastName}
                  </Link>
                  <p className="truncate text-xs text-muted">
                    Until {fmtTime(a.endsAt)}
                    {a.room && ` · ${a.room}`}
                    {!isTherapist && ` · ${a.therapist.name.split(' ')[0]}`}
                  </p>
                </div>
                <AppointmentActions appointment={a} compact collapseLabel />
              </li>
            ))}
          </ul>
        )}
      </section>
    </Card>
  );
}

function StartsIn({ appt, now }: { appt: Appt; now: Date }) {
  const mins = minutesUntil(appt.startsAt, now);
  const late = mins <= -LATE_AFTER_MIN;
  const label =
    mins > 90
      ? `in ${Math.floor(mins / 60)} h ${mins % 60 ? `${mins % 60} min` : ''}`
      : mins > 0
        ? `in ${mins} min`
        : late
          ? `${-mins} min late`
          : 'now';
  return (
    <div
      className={cn(
        'w-21 shrink-0 rounded-xl px-2 py-2.5 text-center',
        late ? 'bg-warning-soft text-warning' : 'bg-primary-soft text-primary-soft-fg',
      )}
    >
      <p className="text-xl leading-none font-semibold tabular">{fmtTime(appt.startsAt)}</p>
      <p className="mt-1 text-xs font-medium">{label}</p>
    </div>
  );
}

/* ── Day progress ─────────────────────────────────────────────────────── */

function DayProgress({ appts }: { appts: Appt[] }) {
  const count = (fn: (a: Appt) => boolean) => appts.filter(fn).length;
  const completed = count((a) => a.status === 'COMPLETED');
  const inSession = count((a) => a.status === 'CHECKED_IN');
  const toCome = count(isOpen);
  const dropped = count((a) => a.status === 'CANCELLED' || a.status === 'NO_SHOW');
  const total = completed + inSession + toCome;
  const pct = total ? Math.round((completed / total) * 100) : 0;

  const rows = [
    { label: 'Completed', value: completed, color: 'var(--success)' },
    { label: 'In session', value: inSession, color: 'var(--warning)' },
    { label: 'Still to come', value: toCome, color: 'var(--border-strong)' },
  ];

  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-baseline justify-between">
        <Eyebrow>Today&rsquo;s progress</Eyebrow>
        <span className="text-sm font-medium text-fg-2 tabular">{pct}%</span>
      </div>
      <div
        className="relative mx-auto mt-3 size-36"
        role="img"
        aria-label={`${completed} completed, ${inSession} in session, ${toCome} still to come`}
      >
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r="52" fill="none" strokeWidth="11" className="stroke-border-strong/70" />
          {/* Completed, then the visits in session continuing from where it ends. */}
          <RingArc length={total ? (completed / total) * 100 : 0} offset={0} color="var(--success)" />
          <RingArc length={total ? (inSession / total) * 100 : 0} offset={total ? (completed / total) * 100 : 0} color="var(--warning)" />
        </svg>
        <p className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="title-fx text-4xl leading-none font-bold tracking-tight tabular">{completed}</span>
          <span className="mt-1.5 text-[0.8125rem] font-medium text-muted">of {plural(total, 'visit')}</span>
        </p>
      </div>
      <dl className="mt-4 space-y-2 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-2.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: r.color }} aria-hidden="true" />
            <dt className="flex-1 text-fg-2">{r.label}</dt>
            <dd className="font-medium tabular">{r.value}</dd>
          </div>
        ))}
        {dropped > 0 && (
          <div className="flex items-center gap-2.5 border-t border-border pt-2 text-muted">
            <span className="size-2" aria-hidden="true" />
            <dt className="flex-1">Cancelled or no-show</dt>
            <dd className="tabular">{dropped}</dd>
          </div>
        )}
      </dl>
    </Card>
  );
}

function RingArc({ length, offset, color }: { length: number; offset: number; color: string }) {
  if (!length) return null;
  return (
    <circle
      cx="60"
      cy="60"
      r="52"
      fill="none"
      strokeWidth="11"
      strokeLinecap="round"
      pathLength={100}
      stroke={color}
      strokeDasharray={`${length} 100`}
      strokeDashoffset={-offset}
      style={{ animation: 'ring-draw 900ms 250ms cubic-bezier(0.16, 1, 0.3, 1) backwards' }}
    />
  );
}

/* ── KPI tile ─────────────────────────────────────────────────────────── */

type MeterTone = 'primary' | 'success' | 'warning' | 'danger';
const METER_FILL: Record<MeterTone, string> = {
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

/** Each tile has its own colour: the icon chip, a corner glow and the hover border. */
const ACCENTS = {
  blue: { chip: 'from-sky-500 to-indigo-600 shadow-indigo-500/50', glow: 'bg-indigo-500', border: 'hover:border-indigo-400/60' },
  rose: { chip: 'from-pink-500 to-rose-600 shadow-rose-500/50', glow: 'bg-rose-500', border: 'hover:border-rose-400/60' },
  amber: { chip: 'from-amber-400 to-orange-600 shadow-orange-500/50', glow: 'bg-amber-500', border: 'hover:border-amber-400/60' },
  emerald: { chip: 'from-emerald-400 to-teal-600 shadow-emerald-500/50', glow: 'bg-emerald-500', border: 'hover:border-emerald-400/60' },
};

/** Share of a whole, as 0–100 for a progress bar. 0 when there is nothing to measure. */
const pctOf = (part: number, whole: number) => (whole > 0 ? Math.round(Math.min(1, Math.max(0, part / whole)) * 100) : 0);

function Kpi({
  icon: Icon,
  label,
  value,
  valueText,
  accent,
  context,
  tone,
  href,
  meter,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  /** The value as plain text, for the link's accessible name. */
  valueText: string;
  accent: keyof typeof ACCENTS;
  context: string;
  tone?: 'warning';
  href?: string;
  /** The bottom line: what the bar measures, its figure, and how full it is (0–100). */
  meter?: { label: string; value: string; pct: number; tone: MeterTone };
}) {
  const body = (
    <Card
      className={cn(
        'group relative flex h-full flex-col overflow-hidden p-5 transition duration-200 hover:-translate-y-1 hover:shadow-md',
        ACCENTS[accent].border,
      )}
    >
      <span
        className={cn(
          'pointer-events-none absolute -top-12 -right-10 size-32 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-40',
          ACCENTS[accent].glow,
        )}
        aria-hidden="true"
      />
      <div className="flex items-start gap-4">
        <span
          className={cn('grid size-11 shrink-0 place-items-center rounded-2xl bg-linear-to-br text-white shadow-lg', ACCENTS[accent].chip)}
        >
          <Icon className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[1.625rem] leading-none font-bold tracking-tight tabular">{value}</p>
          <p className="mt-1.5 text-sm font-semibold text-fg">{label}</p>
        </div>
        {href && (
          <ChevronRight
            className="absolute top-4 right-4 size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        )}
      </div>
      <div className="mt-auto pt-6">
        <div className="flex items-baseline justify-between gap-3 text-[0.8125rem]">
          <span className={cn('truncate', tone === 'warning' ? 'font-medium text-warning' : 'text-muted')}>{context}</span>
          {meter && (
            <span className="shrink-0 font-semibold text-fg tabular">
              {meter.value} <span className="font-normal text-muted">({meter.pct}%)</span>
            </span>
          )}
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-3" role="presentation">
          {meter && <div className={cn('h-full origin-left animate-grow rounded-full', METER_FILL[meter.tone])} style={{ width: `${meter.pct}%` }} />}
        </div>
        {meter && <span className="sr-only">{`${meter.label}: ${meter.pct}%`}</span>}
      </div>
    </Card>
  );
  return href ? (
    <Link href={href} className="block h-full rounded-2xl" aria-label={`${label}: ${valueText}. ${context}`}>
      {body}
    </Link>
  ) : (
    body
  );
}

/* ── Today's schedule ─────────────────────────────────────────────────── */

type Filter = 'upcoming' | 'done' | 'all';

function TodaySchedule({ appts, now, isTherapist, onBook }: { appts: Appt[]; now: Date; isTherapist: boolean; onBook: () => void }) {
  const counts = { upcoming: appts.filter((a) => !isDone(a)).length, done: appts.filter(isDone).length, all: appts.length };
  // Lead with what's still ahead; finished visits are one click away.
  const [filter, setFilter] = useState<Filter>(counts.upcoming ? 'upcoming' : 'all');
  const shown = appts.filter((a) => (filter === 'all' ? true : filter === 'done' ? isDone(a) : !isDone(a)));
  const nowIndex = filter === 'all' ? shown.findIndex((a) => new Date(a.startsAt) > now) : -1;

  return (
    <Card id="today-schedule" className="scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <div>
          <h2 className="font-semibold">{isTherapist ? 'Your day' : 'Today in the clinic'}</h2>
          <p className="text-[0.8125rem] text-muted">Check patients in, complete visits and write notes from here.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-surface-2 p-0.5" role="group" aria-label="Show appointments">
            {(
              [
                ['upcoming', 'To do'],
                ['done', 'Done'],
                ['all', 'All'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[0.8125rem] font-medium transition-colors',
                  filter === key ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg',
                )}
              >
                {label} <span className="text-muted tabular">{counts[key]}</span>
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/schedule">
              Calendar <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>

      {appts.length === 0 ? (
        <ScheduleEmpty
          title="Nothing booked today"
          detail="Appointments booked for today will appear here."
          action={<Button onClick={onBook}>Book appointment</Button>}
        />
      ) : shown.length === 0 ? (
        <ScheduleEmpty
          title={filter === 'upcoming' ? 'All done for today' : 'No finished visits yet'}
          detail={
            filter === 'upcoming' ? 'Every visit today is completed, cancelled or marked as a no-show.' : 'Completed visits will move here.'
          }
          action={
            <Button variant="secondary" size="sm" onClick={() => setFilter('all')}>
              Show all {counts.all}
            </Button>
          }
        />
      ) : (
        <ol className="divide-y divide-border">
          {shown.map((a, i) => (
            <ScheduleRow key={a.id} appt={a} now={now} isTherapist={isTherapist} showNowBefore={i === nowIndex} />
          ))}
          {filter === 'all' && nowIndex === -1 && shown.length > 0 && <NowLine now={now} />}
        </ol>
      )}
    </Card>
  );
}

function ScheduleRow({
  appt: a,
  now,
  isTherapist,
  showNowBefore,
}: {
  appt: Appt;
  now: Date;
  isTherapist: boolean;
  showNowBefore: boolean;
}) {
  const dropped = a.status === 'CANCELLED' || a.status === 'NO_SHOW';
  const late = isOpen(a) && minutesUntil(a.startsAt, now) <= -LATE_AFTER_MIN;
  return (
    <>
      {showNowBefore && <NowLine now={now} />}
      <li
        className={cn(
          '@container flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2/40 sm:gap-4 sm:px-5',
          dropped && 'opacity-60',
        )}
      >
        <div className="w-12 shrink-0 tabular">
          <p className="text-sm font-semibold">{fmtTime(a.startsAt)}</p>
          <p className="text-xs text-muted">{fmtTime(a.endsAt)}</p>
        </div>
        <span className="h-9 w-1 shrink-0 rounded-full" style={{ backgroundColor: appointmentAccent[a.status] }} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Link
              href={`/patients/${a.patient.id}`}
              className={cn('truncate font-medium hover:text-primary-ink', dropped && 'line-through')}
            >
              {a.patient.firstName} {a.patient.lastName}
            </Link>
            {late && (
              <Badge tone="warning" className="shrink-0">
                Late
              </Badge>
            )}
          </div>
          <p className="flex min-w-0 items-center gap-1.5 text-[0.8125rem] text-muted">
            <span className="truncate">
              {APPOINTMENT_TYPE_LABELS[a.type]}
              {a.room && ` · ${a.room}`}
            </span>
            {!isTherapist && (
              <span className="hidden shrink-0 items-center gap-1.5 md:flex">
                · <Avatar name={a.therapist.name} color={a.therapist.color} size="sm" /> {a.therapist.name}
              </span>
            )}
          </p>
        </div>
        <div className="hidden shrink-0 sm:block">
          <AppointmentStatusBadge status={a.status} />
        </div>
        <div className="flex shrink-0 justify-end sm:w-34">
          <AppointmentActions appointment={a} compact collapseLabel="row" />
        </div>
      </li>
    </>
  );
}

function NowLine({ now }: { now: Date }) {
  return (
    <li className="flex items-center gap-3 px-5 py-1.5" aria-label={`Current time ${fmtTime(now.toISOString())}`}>
      <span className="w-12 text-xs font-semibold text-danger tabular">{format(now, 'HH:mm')}</span>
      <span className="size-1.5 rounded-full bg-danger" aria-hidden="true" />
      <span className="h-px flex-1 bg-danger/50" aria-hidden="true" />
    </li>
  );
}

function ScheduleEmpty({ title, detail, action }: { title: string; detail: string; action: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-surface-2 text-muted">
        <CalendarCheck className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">{detail}</p>
      <div className="mt-4">{action}</div>
    </div>
  );
}

/* ── Needs attention ──────────────────────────────────────────────────── */

type AttentionItem = { icon: LucideIcon; title: string; detail: string; href: string; tone?: 'warning' | 'danger' };

function NeedsAttention({ items }: { items: (AttentionItem | false | 0 | undefined)[] }) {
  const list = items.filter((i): i is AttentionItem => !!i);
  return (
    <Card>
      <SectionTitle title="Needs attention" detail={list.length ? `${plural(list.length, 'item')} to follow up` : undefined} />
      {list.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="grid size-9 place-items-center rounded-full bg-success-soft text-success">
            <CircleCheck className="size-4.5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-medium">You&rsquo;re all caught up</p>
            <p className="text-[0.8125rem] text-muted">Nothing is waiting on you right now.</p>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {list.map((item) => {
            const Tag = item.href.startsWith('#') ? 'a' : Link;
            return (
              <li key={item.title}>
                <Tag href={item.href} className="group flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-surface-2/50">
                  <span
                    className={cn(
                      'mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg',
                      item.tone === 'danger'
                        ? 'bg-danger-soft text-danger'
                        : item.tone === 'warning'
                          ? 'bg-warning-soft text-warning'
                          : 'bg-primary-soft text-primary-soft-fg',
                    )}
                  >
                    <item.icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.title}</span>
                    <span className="block text-[0.8125rem] text-muted">{item.detail}</span>
                  </span>
                  <ChevronRight
                    className="mt-2 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Tag>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ── Small pieces ─────────────────────────────────────────────────────── */

function Eyebrow({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-xs font-semibold tracking-wider text-muted uppercase">
      {children}
    </h2>
  );
}

function SectionTitle({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="border-b border-border px-5 py-3.5">
      <h2 className="font-semibold">{title}</h2>
      {detail && <p className="text-[0.8125rem] text-muted">{detail}</p>}
    </div>
  );
}
