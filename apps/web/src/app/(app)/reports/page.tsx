'use client';

import { APPOINTMENT_TYPE_LABELS, type AppointmentType, type ReportsSummary } from '@physio/shared';
import { format } from 'date-fns';
import { Banknote, CalendarCheck2, Printer, Repeat2, UserPlus, UserX, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { MonthlyBarChart } from '@/components/app/charts';
import { NoAccess } from '@/components/app/no-access';
import { useSession } from '@/components/app/session';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Select } from '@/components/ui/form';
import { Avatar, Card, CardHeader, PageHeader, Table, Td, Th } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useReports } from '@/lib/queries';
import { cn, money } from '@/lib/utils';

const PERIODS = [
  { months: 3, label: 'Last 3 months' },
  { months: 6, label: 'Last 6 months' },
  { months: 12, label: 'Last 12 months' },
];

const compactMoney = (n: number) => {
  const full = money(n);
  if (n < 1000) return full.replace(/\.00$/, '');
  // Keep the currency symbol from the clinic's formatter, compact the number.
  const symbol = full.replace(/[\d.,\s]/g, '');
  return `${symbol}${new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n)}`;
};

export default function ReportsPage() {
  const { is } = useSession();
  const [months, setMonths] = useState(6);
  const reports = useReports(months, is('ADMIN'));
  if (!is('ADMIN')) return <NoAccess />;

  const period = PERIODS.find((p) => p.months === months)!.label;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="How the practice is doing: revenue, visits, new patients and clinician workload. Months run in your local time."
        actions={
          <>
            <Select value={months} onChange={(e) => setMonths(Number(e.target.value))} aria-label="Reporting period" className="w-44">
              {PERIODS.map((p) => (
                <option key={p.months} value={p.months}>
                  {p.label}
                </option>
              ))}
            </Select>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer /> Print
            </Button>
          </>
        }
      />

      {reports.isPending ? (
        <ReportsSkeleton />
      ) : reports.isError ? (
        <ErrorState message={errorMessage(reports.error)} onRetry={() => reports.refetch()} />
      ) : (
        <div className={cn('space-y-6 transition-opacity', reports.isPlaceholderData && 'opacity-60')}>
          <Report data={reports.data} period={period} />
        </div>
      )}
    </div>
  );
}

function Report({ data, period }: { data: ReportsSummary; period: string }) {
  const t = data.totals;
  const series = (key: 'collected' | 'completed' | 'newPatients') => data.months.map((m) => ({ month: m.month, value: m[key] }));

  return (
    <>
      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 min-[1700px]:grid-cols-5">
        <Stat icon={Banknote} label="Collected" value={money(t.collected)} context={period} />
        <Stat icon={CalendarCheck2} label="Completed visits" value={t.completed.toLocaleString()} context={period} />
        <Stat icon={UserPlus} label="New patients" value={t.newPatients.toLocaleString()} context="Registered" />
        <Stat
          icon={UserX}
          label="No-show rate"
          value={t.noShowRate == null ? '—' : `${Math.round(t.noShowRate * 100)}%`}
          context="Of visits due"
          tone={t.noShowRate != null && t.noShowRate >= 0.1 ? 'warning' : undefined}
        />
        <Stat
          icon={Repeat2}
          label="Visits per patient"
          value={t.avgVisitsPerPatient == null ? '—' : t.avgVisitsPerPatient.toFixed(1)}
          context="Per patient seen"
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Payments collected" description="By the month the payment was received" />
          <div className="p-5 pt-4">
            <MonthlyBarChart data={series('collected')} caption="Payments collected per month" format={money} axisFormat={compactMoney} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Completed visits" description="Attended appointments per month" />
          <div className="p-5 pt-4">
            <MonthlyBarChart data={series('completed')} caption="Completed visits per month" />
          </div>
        </Card>
        <Card>
          <CardHeader title="New patients" description="Patients registered per month" />
          <div className="p-5 pt-4">
            <MonthlyBarChart data={series('newPatients')} caption="New patients per month" />
          </div>
        </Card>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader title="Clinician workload" description={`Completed visits, ${period.toLowerCase()}`} />
          <ClinicianBars clinicians={data.clinicians} />
        </Card>
        <Card>
          <CardHeader title="Visit types" description="Share of completed visits" />
          <TypeBars types={data.appointmentTypes} total={t.completed} />
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Month by month"
          description="Invoiced counts invoices issued in the month; collected counts payments received."
        />
        <Table>
          <thead>
            <tr>
              <Th>Month</Th>
              <Th className="text-right">Completed</Th>
              <Th className="text-right">Cancelled</Th>
              <Th className="text-right">No-shows</Th>
              <Th className="text-right">New patients</Th>
              <Th className="text-right">Invoiced</Th>
              <Th className="text-right">Collected</Th>
            </tr>
          </thead>
          <tbody>
            {[...data.months].reverse().map((m) => (
              <tr key={m.month}>
                <Td className="font-medium">{format(new Date(m.month), 'MMMM yyyy')}</Td>
                <Td className="text-right tabular">{m.completed}</Td>
                <Td className="text-right tabular">{m.cancelled}</Td>
                <Td className="text-right tabular">{m.noShow}</Td>
                <Td className="text-right tabular">{m.newPatients}</Td>
                <Td className="text-right tabular">{money(m.invoiced)}</Td>
                <Td className="text-right font-medium tabular">{money(m.collected)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  context,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  context: string;
  tone?: 'warning';
}) {
  return (
    <Card className="flex items-start gap-3.5 p-4">
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-lg',
          tone === 'warning' ? 'bg-warning-soft text-warning' : 'bg-primary-soft text-primary-soft-fg',
        )}
      >
        <Icon className="size-4.5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[0.8125rem] font-medium text-muted">{label}</p>
        <p className="mt-1 truncate text-2xl leading-none font-semibold tracking-tight tabular">{value}</p>
        <p className={cn('mt-1.5 truncate text-[0.8125rem]', tone === 'warning' ? 'font-medium text-warning' : 'text-muted')}>{context}</p>
      </div>
    </Card>
  );
}

/** Horizontal bars, one hue: the clinician's name and numbers carry identity, never colour alone. */
function ClinicianBars({ clinicians }: { clinicians: ReportsSummary['clinicians'] }) {
  if (!clinicians.length) return <p className="p-5 text-sm text-muted">No physiotherapists yet.</p>;
  const max = Math.max(...clinicians.map((c) => c.completed), 1);
  return (
    <ul className="divide-y divide-border">
      {clinicians.map((c) => (
        <li key={c.id} className="flex items-center gap-4 px-5 py-3.5">
          <Avatar name={c.name} color={c.color} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-sm font-medium">{c.name}</p>
              <p className="shrink-0 text-sm font-semibold tabular">{c.completed}</p>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-(--chart-series)" style={{ width: `${(c.completed / max) * 100}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-muted tabular">
              {c.patients} {c.patients === 1 ? 'patient' : 'patients'} · {c.noShow} {c.noShow === 1 ? 'no-show' : 'no-shows'}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function TypeBars({ types, total }: { types: ReportsSummary['appointmentTypes']; total: number }) {
  if (!types.length) return <p className="p-5 text-sm text-muted">No completed visits in this period.</p>;
  return (
    <ul className="space-y-3.5 p-5">
      {types.map((t) => {
        const share = total ? t.count / total : 0;
        return (
          <li key={t.type}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate">{APPOINTMENT_TYPE_LABELS[t.type as AppointmentType] ?? t.type}</span>
              <span className="shrink-0 text-muted tabular">
                <span className="font-semibold text-fg">{t.count}</span> · {Math.round(share * 100)}%
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-(--chart-series)" style={{ width: `${share * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ReportsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 min-[1700px]:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-72 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
