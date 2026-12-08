'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  createPatientSchema,
  GENDERS,
  GENDER_LABELS,
  PATIENT_STATUSES,
  PATIENT_STATUS_LABELS,
  type Patient,
  type PatientStatus,
} from '@physio/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, FormSection, Input, Select, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/primitives';
import { useClinicians, useSavePatient } from '@/lib/queries';
import { toDateInput } from '@/lib/utils';
import { TagInput } from './tag-input';

type FormIn = z.input<typeof createPatientSchema>;
type FormOut = z.output<typeof createPatientSchema>;

const empty = { line1: '', city: '', state: '', postalCode: '', country: '' };

function toDefaults(p?: Patient): FormIn {
  return {
    firstName: p?.firstName ?? '',
    lastName: p?.lastName ?? '',
    dateOfBirth: toDateInput(p?.dateOfBirth),
    gender: p?.gender ?? 'UNDISCLOSED',
    phone: p?.phone ?? '',
    email: p?.email ?? '',
    occupation: p?.occupation ?? '',
    address: { ...empty, ...(p?.address ?? {}) },
    emergencyContact: {
      name: '',
      relationship: '',
      phone: '',
      ...(p?.emergencyContact ?? {}),
    },
    insurance: {
      provider: '',
      policyNumber: '',
      groupNumber: '',
      notes: '',
      ...(p?.insurance ?? {}),
    },
    referralSource: p?.referralSource ?? '',
    referringPhysician: p?.referringPhysician ?? '',
    primaryTherapistId: p?.primaryTherapistId ?? '',
    medicalHistory: p?.medicalHistory ?? '',
    medications: p?.medications ?? '',
    allergies: p?.allergies ?? [],
    notes: p?.notes ?? '',
    tags: p?.tags ?? [],
  };
}

const allBlank = (o: Record<string, unknown> | null | undefined) =>
  !o || Object.values(o).every((v) => v === null || v === undefined || v === '');

export function PatientForm({ patient }: { patient?: Patient }) {
  const router = useRouter();
  const clinicians = useClinicians();
  const save = useSavePatient(patient?.id);
  const [status, setStatus] = useState<PatientStatus>(patient?.status ?? 'ACTIVE');
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isDirty },
  } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(createPatientSchema),
    defaultValues: toDefaults(patient),
  });

  const onSubmit = handleSubmit(async (values) => {
    // Store empty sub-documents as null rather than objects full of nulls.
    const body = {
      ...values,
      address: allBlank(values.address) ? null : values.address,
      emergencyContact: allBlank(values.emergencyContact) ? null : values.emergencyContact,
      insurance: allBlank(values.insurance) ? null : values.insurance,
      ...(patient && { status }),
    };
    const saved = await save.mutateAsync(body);
    toast.success(patient ? 'Patient record updated' : `${saved.firstName} ${saved.lastName} registered (${saved.mrn})`);
    router.push(`/patients/${saved.id}`);
  });

  const err = (path: string) => {
    const parts = path.split('.');
    let e: unknown = errors;
    for (const p of parts) e = (e as Record<string, unknown> | undefined)?.[p];
    return (e as { message?: string } | undefined)?.message;
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      <Card className="px-6">
        <FormSection title="Personal details" description="Used to identify the patient. Required fields are marked.">
          <Field label="First name" required error={err('firstName')}>
            <Input autoComplete="off" {...register('firstName')} />
          </Field>
          <Field label="Last name" required error={err('lastName')}>
            <Input autoComplete="off" {...register('lastName')} />
          </Field>
          <Field label="Date of birth" required error={err('dateOfBirth')}>
            <Input type="date" max={toDateInput(new Date())} {...register('dateOfBirth')} />
          </Field>
          <Field label="Sex" required error={err('gender')}>
            <Select {...register('gender')}>
              {GENDERS.map((g) => (
                <option key={g} value={g}>
                  {GENDER_LABELS[g]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Occupation" hint="Helps with ergonomic and return-to-work planning.">
            <Input {...register('occupation')} />
          </Field>
          {patient && (
            <Field label="Record status" hint="Discharged patients can't be booked until reactivated.">
              <Select value={status} onChange={(e) => setStatus(e.target.value as PatientStatus)}>
                {PATIENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PATIENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </FormSection>

        <FormSection title="Contact" description="How the clinic reaches the patient.">
          <Field label="Mobile phone" required error={err('phone')}>
            <Input type="tel" autoComplete="off" {...register('phone')} />
          </Field>
          <Field label="Email" error={err('email')}>
            <Input type="email" autoComplete="off" {...register('email')} />
          </Field>
          <Field label="Street address" className="sm:col-span-2">
            <Input {...register('address.line1')} />
          </Field>
          <Field label="City">
            <Input {...register('address.city')} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="State / region">
              <Input {...register('address.state')} />
            </Field>
            <Field label="Postal code">
              <Input {...register('address.postalCode')} />
            </Field>
          </div>
          <Field label="Emergency contact name">
            <Input {...register('emergencyContact.name')} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Relationship">
              <Input {...register('emergencyContact.relationship')} />
            </Field>
            <Field label="Phone">
              <Input type="tel" {...register('emergencyContact.phone')} />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Clinical background" description="Shared with every clinician treating this patient.">
          <Field label="Primary physiotherapist" className="sm:col-span-2">
            <Select {...register('primaryTherapistId')}>
              <option value="">Unassigned</option>
              {clinicians.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.specialty ? ` — ${c.specialty}` : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Allergies" hint="Press Enter after each. Shown as an alert on the record." className="sm:col-span-2">
            <Controller
              control={control}
              name="allergies"
              render={({ field }) => (
                <TagInput
                  value={field.value ?? []}
                  onChange={field.onChange}
                  tone="danger"
                  placeholder="e.g. Latex"
                  suggestions={['Latex', 'Penicillin', 'NSAIDs', 'Adhesive tape']}
                />
              )}
            />
          </Field>
          <Field label="Medical history" className="sm:col-span-2">
            <Textarea rows={3} {...register('medicalHistory')} placeholder="Relevant conditions, surgeries, red flags…" />
          </Field>
          <Field label="Current medications" className="sm:col-span-2">
            <Textarea rows={2} {...register('medications')} />
          </Field>
        </FormSection>

        <FormSection title="Referral & insurance">
          <Field label="Referral source">
            <Select {...register('referralSource')}>
              <option value="">—</option>
              {['GP referral', 'Orthopaedic surgeon', 'Self-referral', 'Sports club', 'Employer', 'Insurance'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field label="Referring physician">
            <Input {...register('referringPhysician')} />
          </Field>
          <Field label="Insurance provider">
            <Input {...register('insurance.provider')} />
          </Field>
          <Field label="Policy number">
            <Input {...register('insurance.policyNumber')} />
          </Field>
          <Field label="Labels" hint="For filtering, e.g. Athlete, Workers comp." className="sm:col-span-2">
            <Controller
              control={control}
              name="tags"
              render={({ field }) => <TagInput value={field.value ?? []} onChange={field.onChange} placeholder="Add a label" />}
            />
          </Field>
          <Field label="Administrative notes" className="sm:col-span-2">
            <Textarea rows={2} {...register('notes')} />
          </Field>
        </FormSection>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-end gap-2 border-t border-border bg-bg/90 px-4 py-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {Object.keys(errors).length > 0 && <p className="mr-auto text-sm text-danger">Please fix the highlighted fields.</p>}
        <Button variant="secondary" asChild>
          <Link href={patient ? `/patients/${patient.id}` : '/patients'}>Cancel</Link>
        </Button>
        <Button type="submit" loading={save.isPending} disabled={patient && !isDirty && status === patient.status}>
          {patient ? 'Save changes' : 'Register patient'}
        </Button>
      </div>
    </form>
  );
}
