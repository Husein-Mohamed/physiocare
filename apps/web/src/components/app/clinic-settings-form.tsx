'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { clinicSettingsSchema, type ClinicSettings, type ClinicSettingsInput } from '@physio/shared';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, FormSection, Input, Select, Textarea } from '@/components/ui/form';
import { Card } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useClinicSettings, useSaveClinicSettings } from '@/lib/queries';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'AED', 'SAR', 'EGP', 'KES', 'NGN', 'ZAR', 'INR', 'TRY', 'SOS', 'ETB'];
const DURATIONS = [15, 20, 30, 40, 45, 60, 75, 90];

/** Administrators only: clinic details printed on invoices, and the defaults used when billing and booking. */
export function ClinicSettingsCard() {
  const settings = useClinicSettings();
  return (
    <Card>
      <div className="px-6">
        {settings.isPending ? (
          <div className="space-y-3 py-6">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-2/3" />
            <Skeleton className="h-9 w-1/2" />
          </div>
        ) : settings.isError ? (
          <div className="py-6">
            <ErrorState message={errorMessage(settings.error)} onRetry={() => settings.refetch()} />
          </div>
        ) : (
          <ClinicSettingsForm initial={settings.data} />
        )}
      </div>
    </Card>
  );
}

function ClinicSettingsForm({ initial }: { initial: ClinicSettings }) {
  const save = useSaveClinicSettings();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ClinicSettingsInput>({
    resolver: zodResolver(clinicSettingsSchema),
    defaultValues: {
      ...initial,
      phone: initial.phone ?? '',
      email: initial.email ?? '',
      address: initial.address ?? '',
      taxId: initial.taxId ?? '',
      invoiceFooter: initial.invoiceFooter ?? '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    const saved = await save.mutateAsync(values);
    reset({
      ...saved,
      phone: saved.phone ?? '',
      email: saved.email ?? '',
      address: saved.address ?? '',
      taxId: saved.taxId ?? '',
      invoiceFooter: saved.invoiceFooter ?? '',
    });
    toast.success('Clinic settings saved');
  });

  const currencies = CURRENCIES.includes(initial.currency) ? CURRENCIES : [initial.currency, ...CURRENCIES];

  return (
    <form onSubmit={onSubmit} noValidate>
      <FormSection title="Details" description="Printed in the header of every invoice and report.">
        <Field label="Clinic name" required error={errors.name?.message} className="sm:col-span-2">
          <Input autoComplete="organization" {...register('name')} />
        </Field>
        <Field label="Phone" error={errors.phone?.message}>
          <Input type="tel" autoComplete="tel" {...register('phone')} />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field label="Address" error={errors.address?.message} className="sm:col-span-2">
          <Textarea rows={2} {...register('address')} />
        </Field>
        <Field label="Tax / registration number" hint="Shown on invoices when set." error={errors.taxId?.message}>
          <Input {...register('taxId')} />
        </Field>
      </FormSection>

      <FormSection title="Billing defaults" description="Pre-filled on new invoices. Staff can still change them per invoice.">
        <Field label="Currency" error={errors.currency?.message}>
          <Select {...register('currency')}>
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Standard session fee" error={errors.sessionFee?.message}>
          <Input type="number" inputMode="decimal" min={0} step="0.01" {...register('sessionFee')} />
        </Field>
        <Field label="Tax rate (%)" error={errors.taxRate?.message}>
          <Input type="number" inputMode="decimal" min={0} max={100} step="0.1" {...register('taxRate')} />
        </Field>
        <Field label="Payment due after (days)" error={errors.paymentTermsDays?.message}>
          <Input type="number" inputMode="numeric" min={0} max={120} {...register('paymentTermsDays')} />
        </Field>
        <Field
          label="Invoice footer"
          hint="Payment instructions or a thank-you note."
          error={errors.invoiceFooter?.message}
          className="sm:col-span-2"
        >
          <Textarea rows={2} {...register('invoiceFooter')} />
        </Field>
      </FormSection>

      <FormSection title="Scheduling" description="The length new bookings start with.">
        <Field label="Default appointment length" error={errors.defaultDurationMin?.message}>
          <Select {...register('defaultDurationMin')}>
            {[...new Set([...DURATIONS, initial.defaultDurationMin])]
              .sort((a, b) => a - b)
              .map((d) => (
                <option key={d} value={d}>
                  {d} minutes
                </option>
              ))}
          </Select>
        </Field>
      </FormSection>

      <div className="flex items-center justify-end gap-3 border-t border-border py-4">
        {isDirty && <span className="text-[0.8125rem] text-muted">Unsaved changes</span>}
        <Button type="submit" loading={save.isPending} disabled={!isDirty}>
          Save clinic settings
        </Button>
      </div>
    </form>
  );
}
