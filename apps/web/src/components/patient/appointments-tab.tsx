'use client';

import { APPOINTMENT_TYPE_LABELS, type Patient } from '@physio/shared';
import { CalendarDays, FileCheck2 } from 'lucide-react';
import { useState } from 'react';
import { AppointmentActions } from '@/components/app/appointment-actions';
import { AppointmentStatusBadge } from '@/components/app/status';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Card, CardHeader, Pagination, Table, Td, Th } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useAppointmentHistory } from '@/lib/queries';
import { fmtDate, fmtTime } from '@/lib/utils';

export function AppointmentsTab({ patient, onBook }: { patient: Patient; onBook: () => void }) {
  const [page, setPage] = useState(1);
  const { data, isPending, isError, error, refetch } = useAppointmentHistory(patient.id, page);

  return (
    <Card>
      <CardHeader
        title="Appointment history"
        description="All visits, newest first."
        action={
          <Button size="sm" onClick={onBook}>
            Book appointment
          </Button>
        }
      />
      {isError ? (
        <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
      ) : isPending ? (
        <div className="space-y-2 p-5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No appointments yet" action={<Button onClick={onBook}>Book the first visit</Button>} />
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Type</Th>
                <Th className="hidden md:table-cell">Physiotherapist</Th>
                <Th>Status</Th>
                <Th className="w-0">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id}>
                  <Td>
                    <p className="font-medium">{fmtDate(a.startsAt)}</p>
                    <p className="text-xs text-muted tabular">
                      {fmtTime(a.startsAt)}–{fmtTime(a.endsAt)}
                      {a.room && ` · ${a.room}`}
                    </p>
                  </Td>
                  <Td className="text-fg-2">
                    <span className="flex items-center gap-1.5">
                      {APPOINTMENT_TYPE_LABELS[a.type]}
                      {a.hasNote && <FileCheck2 className="size-3.5 text-success" aria-label="Clinical note recorded" />}
                    </span>
                    {a.cancellationReason && <p className="text-xs text-muted">{a.cancellationReason}</p>}
                  </Td>
                  <Td className="hidden text-fg-2 md:table-cell">{a.therapist.name}</Td>
                  <Td>
                    <AppointmentStatusBadge status={a.status} />
                  </Td>
                  <Td>
                    <AppointmentActions appointment={a} compact />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} noun="appointments" />
        </>
      )}
    </Card>
  );
}
