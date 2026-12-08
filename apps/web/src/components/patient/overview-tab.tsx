'use client';

import { APPOINTMENT_TYPE_LABELS, BODY_REGION_LABELS, type Patient } from '@physio/shared';
import { addDays, startOfDay } from 'date-fns';
import { Activity, CalendarDays } from 'lucide-react';
import { useMemo } from 'react';
import { PainTrendChart } from '@/components/app/charts';
import { useSession } from '@/components/app/session';
import { AppointmentStatusBadge } from '@/components/app/status';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Card, CardHeader, DescriptionList } from '@/components/ui/primitives';
import { useAppointments, useNotes, usePlans } from '@/lib/queries';
import { fmtRelativeDay } from '@/lib/utils';

export function OverviewTab({ patient: p, onBook }: { patient: Patient; onBook: () => void }) {
  const { canReadClinical } = useSession();
  const range = useMemo(() => {
    const from = startOfDay(new Date());
    return { from: from.toISOString(), to: addDays(from, 90).toISOString() };
  }, []);
  const upcoming = useAppointments({ ...range, patientId: p.id });
  const notes = useNotes(p.id, canReadClinical);
  const plans = usePlans(p.id, canReadClinical);

  const pain = useMemo(
    () =>
      (notes.data ?? [])
        .filter((n) => n.painLevel !== null)
        .map((n) => ({ date: n.sessionDate, pain: n.painLevel! }))
        .reverse(),
    [notes.data],
  );
  const activePlan = plans.data?.find((pl) => pl.status === 'ACTIVE');
  const nextVisits = (upcoming.data ?? []).filter((a) => a.status !== 'CANCELLED' && a.status !== 'NO_SHOW').slice(0, 4);

  const address = p.address ? [p.address.line1, p.address.city, p.address.state, p.address.postalCode].filter(Boolean).join(', ') : null;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6">
        {canReadClinical && (
          <Card>
            <CardHeader
              title="Pain trend"
              description={
                pain.length >= 2
                  ? `Reported pain went from ${pain[0].pain}/10 to ${pain[pain.length - 1].pain}/10 over ${pain.length} sessions`
                  : 'Self-reported pain (0–10) from clinical notes'
              }
            />
            <div className="px-3 pt-4 pb-2">
              {notes.isPending ? (
                <Skeleton className="mx-2 mb-2 h-52" />
              ) : pain.length < 2 ? (
                <EmptyState
                  icon={Activity}
                  title="Not enough data yet"
                  description="The trend appears once two or more notes record a pain score."
                  className="py-10"
                />
              ) : (
                <PainTrendChart data={pain} />
              )}
            </div>
          </Card>
        )}

        <Card>
          <CardHeader title="Details" />
          <div className="space-y-6 p-5">
            <DescriptionList
              items={[
                { label: 'Address', value: address },
                { label: 'Occupation', value: p.occupation },
                {
                  label: 'Emergency contact',
                  value: p.emergencyContact?.name
                    ? `${p.emergencyContact.name}${p.emergencyContact.relationship ? ` (${p.emergencyContact.relationship})` : ''} · ${p.emergencyContact.phone ?? ''}`
                    : null,
                },
                {
                  label: 'Primary physiotherapist',
                  value: p.primaryTherapist?.name,
                },
                {
                  label: 'Referral',
                  value: [p.referralSource, p.referringPhysician].filter(Boolean).join(' · ') || null,
                },
                {
                  label: 'Insurance',
                  value: p.insurance?.provider
                    ? `${p.insurance.provider}${p.insurance.policyNumber ? ` · ${p.insurance.policyNumber}` : ''}`
                    : null,
                },
              ]}
            />
            <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
              <TextBlock label="Medical history" value={p.medicalHistory} />
              <TextBlock label="Medications" value={p.medications} />
              {p.notes && <TextBlock label="Administrative notes" value={p.notes} />}
            </div>
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader
            title="Upcoming visits"
            action={
              <Button size="sm" variant="ghost" onClick={onBook}>
                Book
              </Button>
            }
          />
          {upcoming.isPending ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : nextVisits.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No upcoming visits" className="py-8" />
          ) : (
            <ul className="divide-y divide-border">
              {nextVisits.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="text-sm font-medium">{fmtRelativeDay(a.startsAt)}</p>
                    <p className="text-xs text-muted">
                      {APPOINTMENT_TYPE_LABELS[a.type]} · {a.therapist.name}
                    </p>
                  </div>
                  <AppointmentStatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {canReadClinical && activePlan && (
          <Card className="p-5">
            <p className="text-xs font-medium text-muted">Active treatment plan</p>
            <p className="mt-1 font-semibold">{activePlan.diagnosis}</p>
            <p className="text-[0.8125rem] text-muted">
              {BODY_REGION_LABELS[activePlan.bodyRegion]} · {activePlan.frequency}
            </p>
            <div className="mt-4">
              <div className="flex justify-between text-xs text-muted">
                <span>Sessions</span>
                <span className="tabular">
                  {activePlan.completedSessions} of {activePlan.plannedSessions}
                </span>
              </div>
              <div
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3"
                role="progressbar"
                aria-valuenow={activePlan.completedSessions}
                aria-valuemin={0}
                aria-valuemax={activePlan.plannedSessions}
                aria-label="Sessions completed"
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{
                    width: `${Math.min(100, (activePlan.completedSessions / activePlan.plannedSessions) * 100)}%`,
                  }}
                />
              </div>
            </div>
            <ul className="mt-4 space-y-1.5 text-[0.8125rem]">
              {activePlan.goals.slice(0, 3).map((g, i) => (
                <li key={i} className="flex gap-2">
                  <span className={g.status === 'ACHIEVED' ? 'text-success' : 'text-muted'} aria-hidden="true">
                    {g.status === 'ACHIEVED' ? '✓' : '○'}
                  </span>
                  <span className={g.status === 'ACHIEVED' ? 'text-muted line-through' : ''}>{g.description}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

function TextBlock({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-0.5 text-sm whitespace-pre-wrap">{value || <span className="text-muted">None recorded</span>}</p>
    </div>
  );
}
