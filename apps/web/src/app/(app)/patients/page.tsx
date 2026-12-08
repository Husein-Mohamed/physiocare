'use client';

import { ageFrom, GENDER_LABELS, PATIENT_STATUSES, PATIENT_STATUS_LABELS, type PatientStatus } from '@physio/shared';
import { UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useState } from 'react';
import { PatientStatusBadge } from '@/components/app/status';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Select } from '@/components/ui/form';
import { Avatar, Card, FilterBar, PageHeader, Pagination, SearchField, Segmented, Table, Td, Th } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useClinicians, usePatients } from '@/lib/queries';
import { cn, fmtRelativeDay } from '@/lib/utils';

const STATUS_OPTIONS = [
  { value: '' as const, label: 'All' },
  ...PATIENT_STATUSES.map((s) => ({ value: s, label: PATIENT_STATUS_LABELS[s] })),
] satisfies { value: PatientStatus | ''; label: string }[];

export default function PatientsPage() {
  const router = useRouter();
  const clinicians = useClinicians();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<PatientStatus | ''>('ACTIVE');
  const [therapistId, setTherapistId] = useState('');
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search.trim());

  const { data, isPending, isError, error, refetch, isPlaceholderData } = usePatients({
    page,
    pageSize: 15,
    search: deferredSearch,
    status: status || undefined,
    therapistId: therapistId || undefined,
  });

  const resetPage =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };

  return (
    <>
      <PageHeader
        title="Patients"
        description="Search, register and manage patient records."
        actions={
          <Button asChild>
            <Link href="/patients/new">
              <UserPlus /> New patient
            </Link>
          </Button>
        }
      />

      <Card>
        <FilterBar>
          <SearchField
            value={search}
            onChange={resetPage(setSearch)}
            placeholder="Search name, MRN, phone or email"
            label="Search patients"
          />
          <Segmented value={status} onChange={resetPage(setStatus)} options={STATUS_OPTIONS} label="Status" />
          <div className="w-52">
            <Select value={therapistId} onChange={(e) => resetPage(setTherapistId)(e.target.value)} aria-label="Primary physiotherapist">
              <option value="">Any physiotherapist</option>
              {clinicians.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        </FilterBar>

        {isError ? (
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        ) : isPending ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={Users}
            title={deferredSearch ? 'No matching patients' : 'No patients yet'}
            description={deferredSearch ? 'Try a different name, MRN or phone number.' : 'Register your first patient to get started.'}
            action={
              <Button asChild>
                <Link href="/patients/new">
                  <UserPlus /> New patient
                </Link>
              </Button>
            }
          />
        ) : (
          <>
            <Table className={cn(isPlaceholderData && 'opacity-60 transition-opacity')}>
              <thead>
                <tr>
                  <Th>Patient</Th>
                  <Th className="hidden md:table-cell">Age · sex</Th>
                  <Th className="hidden lg:table-cell">Phone</Th>
                  <Th className="hidden md:table-cell">Physiotherapist</Th>
                  <Th>Next visit</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => router.push(`/patients/${p.id}`)}
                    className="cursor-pointer transition-colors hover:bg-surface-2/60"
                  >
                    <Td>
                      <Link href={`/patients/${p.id}`} className="font-medium hover:text-primary-ink" onClick={(e) => e.stopPropagation()}>
                        {p.lastName}, {p.firstName}
                      </Link>
                      <p className="text-xs text-muted tabular">{p.mrn}</p>
                    </Td>
                    <Td className="hidden text-fg-2 md:table-cell">
                      {ageFrom(p.dateOfBirth)} · {GENDER_LABELS[p.gender].charAt(0)}
                    </Td>
                    <Td className="hidden text-fg-2 tabular lg:table-cell">{p.phone}</Td>
                    <Td className="hidden md:table-cell">
                      {p.primaryTherapist ? (
                        <span className="flex items-center gap-2">
                          <Avatar name={p.primaryTherapist.name} color={p.primaryTherapist.color} size="sm" />
                          {p.primaryTherapist.name}
                        </span>
                      ) : (
                        <span className="text-muted">Unassigned</span>
                      )}
                    </Td>
                    <Td className="text-fg-2">
                      {p.nextAppointment ? fmtRelativeDay(p.nextAppointment.startsAt) : <span className="text-muted">None booked</span>}
                    </Td>
                    <Td>
                      <PatientStatusBadge status={p.status} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} noun="patients" />
          </>
        )}
      </Card>
    </>
  );
}
