'use client';

import { ageFrom, BODY_REGION_LABELS, GOAL_STATUS_LABELS, type GoalStatus, type PatientProgressReport } from '@physio/shared';
import { CheckCircle2, Circle, CircleDot, Printer, XCircle } from 'lucide-react';
import { useParams } from 'next/navigation';
import { PainTrendChart } from '@/components/app/charts';
import { ClinicLetterhead } from '@/components/app/clinic-letterhead';
import { NoAccess } from '@/components/app/no-access';
import { useSession } from '@/components/app/session';
import { PatientStatusBadge, PlanStatusBadge } from '@/components/app/status';
import { Button } from '@/components/ui/button';
import { ErrorState, PageSkeleton } from '@/components/ui/feedback';
import { Card, PageHeader } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useProgressReport } from '@/lib/queries';
import { cn, fmtDate } from '@/lib/utils';

const GOAL_ICON: Record<GoalStatus, { icon: typeof Circle; className: string }> = {
  NOT_STARTED: { icon: Circle, className: 'text-muted' },
  IN_PROGRESS: { icon: CircleDot, className: 'text-info' },
  ACHIEVED: { icon: CheckCircle2, className: 'text-success' },
  NOT_ACHIEVED: { icon: XCircle, className: 'text-danger' },
};

export default function ProgressReportPage() {
  const { id } = useParams<{ id: string }>();
  const { canReadClinical } = useSession();
  const report = useProgressReport(id);
  if (!canReadClinical) return <NoAccess />;
  if (report.isPending) return <PageSkeleton />;
  if (report.isError) return <ErrorState message={errorMessage(report.error)} onRetry={() => report.refetch()} />;
  return <Report r={report.data} />;
}

function Report({ r }: { r: PatientProgressReport }) {
  const p = r.patient;
  const name = `${p.firstName} ${p.lastName}`;
  const due = r.visits.completed + r.visits.noShow;
  const attendance = due ? Math.round((r.visits.completed / due) * 100) : null;
  const painChange = r.pain.first != null && r.pain.last != null ? r.pain.last - r.pain.first : null;

  return (
    <div>
      <div className="no-print">
        <PageHeader
          back={{ href: `/patients/${p.id}`, label: name }}
          title="Progress report"
          description="Built from signed notes only. Print it or save it as a PDF to share with the patient or referrer."
          actions={
            <Button onClick={() => window.print()}>
              <Printer /> Print or save as PDF
            </Button>
          }
        />
      </div>

      <Card className="print-area space-y-8 p-6 sm:p-10">
        {/* Letterhead */}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-6">
          <ClinicLetterhead />
          <div className="text-right">
            <p className="text-xs font-medium tracking-wider text-muted uppercase">Progress report</p>
            <p className="mt-0.5 text-lg font-semibold">{name}</p>
            <p className="text-[0.8125rem] text-muted">Prepared {fmtDate(r.generatedAt)}</p>
          </div>
        </header>

        {/* Patient */}
        <Section title="Patient">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            <Item label="Name" value={name} />
            <Item label="Record no." value={<span className="tabular">{p.mrn}</span>} />
            <Item label="Date of birth" value={`${fmtDate(p.dateOfBirth)} (${ageFrom(p.dateOfBirth)} yrs)`} />
            <Item label="Physiotherapist" value={p.primaryTherapist?.name} />
            <Item label="Referred by" value={p.referringPhysician ?? p.referralSource} />
            <Item label="Status" value={<PatientStatusBadge status={p.status} />} />
          </dl>
        </Section>

        {/* Summary */}
        <Section title="Summary">
          <div className="grid gap-3 sm:grid-cols-3">
            <Figure
              label="Visits attended"
              value={String(r.visits.completed)}
              detail={r.visits.first ? `${fmtDate(r.visits.first)} – ${fmtDate(r.visits.last!)}` : 'No visits yet'}
            />
            <Figure
              label="Pain (0–10)"
              value={r.pain.first != null ? `${r.pain.first} → ${r.pain.last}` : '—'}
              detail={
                painChange == null
                  ? 'Not recorded'
                  : painChange < 0
                    ? `Down ${Math.abs(painChange)} ${Math.abs(painChange) === 1 ? 'point' : 'points'} since the first visit`
                    : painChange > 0
                      ? `Up ${painChange} since the first visit`
                      : 'No change since the first visit'
              }
            />
            <Figure
              label="Attendance"
              value={attendance == null ? '—' : `${attendance}%`}
              detail={`${r.visits.noShow} missed · ${r.visits.cancelled} cancelled`}
            />
          </div>
        </Section>

        {r.pain.points.length >= 2 && (
          <Section title="Pain trend" description="Self-reported pain at each signed session.">
            <PainTrendChart data={r.pain.points.map((pt) => ({ date: pt.date, pain: pt.value }))} />
          </Section>
        )}

        {/* Plans & goals */}
        <Section title="Treatment">
          {r.plans.length === 0 ? (
            <p className="text-sm text-muted">No treatment plan recorded.</p>
          ) : (
            <div className="grid items-start gap-4 xl:grid-cols-2 print:grid-cols-1">
              {r.plans.map((plan) => (
                <article key={plan.id} className="rounded-xl border border-border p-4 break-inside-avoid">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold">
                        {plan.diagnosis}
                        {plan.icd10Code && <span className="ml-2 text-[0.8125rem] font-normal text-muted">{plan.icd10Code}</span>}
                      </h3>
                      <p className="mt-0.5 text-[0.8125rem] text-muted">
                        {BODY_REGION_LABELS[plan.bodyRegion]} · {fmtDate(plan.startDate)}
                        {plan.endDate ? ` – ${fmtDate(plan.endDate)}` : ''} · {plan.frequency} · {plan.therapist.name}
                      </p>
                    </div>
                    <PlanStatusBadge status={plan.status} />
                  </div>
                  <SessionsBar done={plan.completedSessions} planned={plan.plannedSessions} />
                  {plan.goals.length > 0 && (
                    <ul className="mt-4 space-y-2">
                      {plan.goals.map((g, i) => {
                        const { icon: Icon, className } = GOAL_ICON[g.status];
                        return (
                          <li key={i} className="flex items-start gap-2.5 text-sm">
                            <Icon className={cn('mt-0.5 size-4 shrink-0', className)} aria-hidden="true" />
                            <span className="min-w-0 flex-1">{g.description}</span>
                            <span className={cn('shrink-0 text-[0.8125rem]', className)}>{GOAL_STATUS_LABELS[g.status]}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}
        </Section>

        {r.measurements.length > 0 && (
          <Section title="Outcome measures" description="First and most recent values from signed notes.">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-strong text-left text-xs text-muted">
                  <th className="py-2 font-medium">Measure</th>
                  <th className="py-2 text-right font-medium">First</th>
                  <th className="py-2 text-right font-medium">Latest</th>
                  <th className="py-2 text-right font-medium">Change</th>
                </tr>
              </thead>
              <tbody>
                {r.measurements.map((m) => {
                  const diff = Math.round((m.last - m.first) * 10) / 10;
                  const unit = m.unit ? ` ${m.unit}` : '';
                  return (
                    <tr key={`${m.name}|${m.unit}`} className="border-b border-border">
                      <td className="py-2.5">{m.name}</td>
                      <td className="py-2.5 text-right tabular">
                        {m.first}
                        {unit}
                        <span className="block text-xs text-muted">{fmtDate(m.firstDate)}</span>
                      </td>
                      <td className="py-2.5 text-right tabular">
                        {m.last}
                        {unit}
                        <span className="block text-xs text-muted">{fmtDate(m.lastDate)}</span>
                      </td>
                      <td className="py-2.5 text-right font-medium tabular">
                        {diff > 0 ? '+' : ''}
                        {diff}
                        {unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Section>
        )}

        {r.programs.length > 0 && (
          <Section title="Home exercise programmes">
            <ul className="space-y-1.5 text-sm">
              {r.programs.map((prog, i) => (
                <li key={i} className="flex items-center justify-between gap-3">
                  <span>{prog.title}</span>
                  <span className="text-[0.8125rem] text-muted">
                    {prog.items} {prog.items === 1 ? 'exercise' : 'exercises'} · {prog.active ? 'Current' : 'Ended'}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {r.latestAssessment && (
          <Section title="Clinical impression" description="From the most recent signed assessment.">
            <p className="text-sm leading-relaxed whitespace-pre-line text-fg-2">{r.latestAssessment}</p>
          </Section>
        )}

        <footer className="grid gap-8 border-t border-border pt-8 text-sm sm:grid-cols-2">
          <div>
            <div className="h-10 border-b border-border-strong" />
            <p className="mt-1.5 text-muted">Physiotherapist signature</p>
          </div>
          <div>
            <div className="h-10 border-b border-border-strong" />
            <p className="mt-1.5 text-muted">Date</p>
          </div>
        </footer>
      </Card>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h2 className="text-[0.9375rem] font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-[0.8125rem] text-muted">{description}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 break-words">{value ?? <span className="text-muted">—</span>}</dd>
    </div>
  );
}

function Figure({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface-2/50 p-4">
      <p className="text-[0.8125rem] font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl leading-none font-semibold tracking-tight tabular">{value}</p>
      <p className="mt-1.5 text-[0.8125rem] text-muted">{detail}</p>
    </div>
  );
}

function SessionsBar({ done, planned }: { done: number; planned: number }) {
  const pct = planned ? Math.min(100, (done / planned) * 100) : 0;
  return (
    <div className="mt-3">
      <div className="flex justify-between text-[0.8125rem]">
        <span className="text-muted">Sessions</span>
        <span className="font-medium tabular">
          {done} of {planned}
        </span>
      </div>
      <div
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3"
        role="progressbar"
        aria-valuenow={done}
        aria-valuemax={planned}
        aria-label="Sessions completed"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
