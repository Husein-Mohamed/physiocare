'use client';

import { PatientForm } from '@/components/app/patient-form';
import { PageHeader } from '@/components/ui/primitives';

export default function NewPatientPage() {
  return (
    <div>
      <PageHeader
        back={{ href: '/patients', label: 'Patients' }}
        title="Register patient"
        description="A medical record number is assigned automatically."
      />
      <PatientForm />
    </div>
  );
}
