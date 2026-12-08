'use client';

import { ageFrom, GENDER_LABELS } from '@physio/shared';
import { AlertTriangle, CalendarPlus, FileText, LogOut, Mail, MoreHorizontal, Pencil, Phone } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { AppointmentDialog } from '@/components/app/appointment-dialog';
import { useSession } from '@/components/app/session';
import { PatientStatusBadge } from '@/components/app/status';
import { AppointmentsTab } from '@/components/patient/appointments-tab';
import { BillingTab } from '@/components/patient/billing-tab';
import { DischargeDialog } from '@/components/patient/discharge-dialog';
import { NotesTab } from '@/components/patient/notes-tab';
import { OverviewTab } from '@/components/patient/overview-tab';
import { PlansTab } from '@/components/patient/plans-tab';
import { ProgramsTab } from '@/components/patient/programs-tab';
import { Button } from '@/components/ui/button';
import { ErrorState, PageSkeleton } from '@/components/ui/feedback';
import {
  Avatar,
  Badge,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
} from '@/components/ui/primitives';
import { ApiError, errorMessage } from '@/lib/api';
import { usePatient } from '@/lib/queries';
import { fmtDate } from '@/lib/utils';

export default function PatientPage() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { canReadClinical, canBill } = useSession();
  const { data: p, isPending, isError, error, refetch } = usePatient(id);
  const [booking, setBooking] = useState(false);
  const [discharging, setDischarging] = useState(false);

  const tabs = [
    { value: 'overview', label: 'Overview' },
    { value: 'appointments', label: 'Appointments' },
    ...(canReadClinical
      ? [
          { value: 'plans', label: 'Treatment plans' },
          { value: 'notes', label: 'Clinical notes' },
          { value: 'exercises', label: 'Home exercises' },
        ]
      : []),
    ...(canBill ? [{ value: 'billing', label: 'Billing' }] : []),
  ];
  const requested = params.get('tab') ?? 'overview';
  const tab = tabs.some((t) => t.value === requested) ? requested : 'overview';

  const setTab = (value: string) => {
    const next = new URLSearchParams(params);
    next.set('tab', value);
    next.delete('appointment');
    router.replace(`/patients/${id}?${next.toString()}`, { scroll: false });
  };

  if (isPending) return <PageSkeleton />;
  if (isError)
    return (
      <ErrorState
        message={error instanceof ApiError && error.status === 404 ? 'This patient record does not exist.' : errorMessage(error)}
        onRetry={() => refetch()}
      />
    );

  const fullName = `${p.firstName} ${p.lastName}`;

  return (
    <>
      <PageHeader
        back={{ href: '/patients', label: 'Patients' }}
        leading={<Avatar name={fullName} color={p.primaryTherapist?.color} size="lg" />}
        title={fullName}
        badges={
          <>
            <PatientStatusBadge status={p.status} />
            {p.tags.map((t) => (
              <Badge key={t} tone="muted">
                {t}
              </Badge>
            ))}
          </>
        }
        description={
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-medium text-fg-2 tabular">{p.mrn}</span>
            <span>
              {ageFrom(p.dateOfBirth)} yrs · {GENDER_LABELS[p.gender]} · DOB {fmtDate(p.dateOfBirth)}
            </span>
            <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1 hover:text-fg">
              <Phone className="size-3.5" aria-hidden="true" /> {p.phone}
            </a>
            {p.email && (
              <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1 hover:text-fg">
                <Mail className="size-3.5" aria-hidden="true" /> {p.email}
              </a>
            )}
          </p>
        }
        actions={
          <>
            {/* Secondary actions live in the ⋯ menu so the header keeps one clear primary action. */}
            <Menu>
              <MenuTrigger asChild>
                <Button variant="secondary" size="icon" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </MenuTrigger>
              <MenuContent>
                <MenuItem asChild>
                  <Link href={`/patients/${id}/edit`}>
                    <Pencil /> Edit details
                  </Link>
                </MenuItem>
                {canReadClinical && p.status !== 'DISCHARGED' && (
                  <>
                    <MenuSeparator />
                    <MenuItem destructive onSelect={() => setDischarging(true)}>
                      <LogOut /> Discharge patient…
                    </MenuItem>
                  </>
                )}
              </MenuContent>
            </Menu>
            {canReadClinical && (
              <Button variant="secondary" asChild>
                <Link href={`/patients/${id}/report`}>
                  <FileText /> Progress report
                </Link>
              </Button>
            )}
            <Button
              onClick={() => setBooking(true)}
              disabled={p.status === 'DISCHARGED'}
              title={p.status === 'DISCHARGED' ? 'Reactivate the patient to book' : undefined}
            >
              <CalendarPlus /> Book visit
            </Button>
          </>
        }
      />

      {p.allergies.length > 0 && (
        <div
          role="alert"
          className="mb-5 flex items-center gap-2.5 rounded-lg border border-danger/25 bg-danger-soft px-4 py-2.5 text-sm text-danger"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">Allergies:</span> {p.allergies.join(', ')}
          </span>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList tabs={tabs} />
        <div className="pt-6">
          <TabsContent value="overview">
            <OverviewTab patient={p} onBook={() => setBooking(true)} />
          </TabsContent>
          <TabsContent value="appointments">
            <AppointmentsTab patient={p} onBook={() => setBooking(true)} />
          </TabsContent>
          {canReadClinical && (
            <>
              <TabsContent value="plans">
                <PlansTab patient={p} />
              </TabsContent>
              <TabsContent value="notes">
                <NotesTab patient={p} appointmentId={params.get('appointment')} />
              </TabsContent>
              <TabsContent value="exercises">
                <ProgramsTab patient={p} />
              </TabsContent>
            </>
          )}
          {canBill && (
            <TabsContent value="billing">
              <BillingTab patient={p} />
            </TabsContent>
          )}
        </div>
      </Tabs>

      {canReadClinical && <DischargeDialog patient={p} open={discharging} onOpenChange={setDischarging} />}
      <AppointmentDialog
        open={booking}
        onOpenChange={setBooking}
        defaults={{
          patient: p,
          therapistId: p.primaryTherapistId ?? undefined,
        }}
      />
    </>
  );
}
