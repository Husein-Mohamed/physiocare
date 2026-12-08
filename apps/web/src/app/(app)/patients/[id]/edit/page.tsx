'use client';

import { useParams } from 'next/navigation';
import { PatientForm } from '@/components/app/patient-form';
import { ErrorState, PageSkeleton } from '@/components/ui/feedback';
import { PageHeader } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { usePatient } from '@/lib/queries';

export default function EditPatientPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isPending, isError, error, refetch } = usePatient(id);

  if (isPending) return <PageSkeleton />;
  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;

  return (
    <div>
      <PageHeader
        back={{ href: `/patients/${id}`, label: `${data.firstName} ${data.lastName}` }}
        title="Edit patient"
        description={`Medical record ${data.mrn}`}
      />
      <PatientForm patient={data} />
    </div>
  );
}
