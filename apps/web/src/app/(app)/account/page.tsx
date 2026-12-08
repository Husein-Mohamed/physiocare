'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { changePasswordSchema, ROLE_LABELS, type ChangePasswordInput } from '@physio/shared';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useSession } from '@/components/app/session';
import { Button } from '@/components/ui/button';
import { Field, FormSection, Input } from '@/components/ui/form';
import { Avatar, Card, DescriptionList, PageHeader } from '@/components/ui/primitives';
import { useChangePassword } from '@/lib/queries';

/** The signed-in person's own account. Clinic-wide settings live on /settings (admins only). */
export default function AccountPage() {
  const { user } = useSession();
  const change = useChangePassword();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    await change.mutateAsync(values);
    reset();
    toast.success('Password changed. Other devices have been signed out.');
  });

  return (
    <div>
      <PageHeader title="My account" description="Your profile and sign-in security." />
      <Card className="px-6">
        <FormSection title="Profile" description="An administrator can change your name, email or role from Staff.">
          <div className="flex flex-wrap items-start gap-5 sm:col-span-2">
            <Avatar name={user.name} color={user.color} size="lg" />
            <div className="min-w-0 flex-1">
              <DescriptionList
                items={[
                  { label: 'Name', value: user.name },
                  { label: 'Email', value: user.email },
                  { label: 'Role', value: ROLE_LABELS[user.role] },
                  { label: 'Specialty', value: user.specialty },
                ]}
              />
            </div>
          </div>
        </FormSection>
        <FormSection
          title="Password"
          description="Use at least 10 characters with a letter and a number. Changing it signs out your other devices."
        >
          <form onSubmit={onSubmit} className="grid max-w-md gap-4 sm:col-span-2" noValidate>
            <Field label="Current password" error={errors.currentPassword?.message}>
              <Input type="password" autoComplete="current-password" {...register('currentPassword')} />
            </Field>
            <Field label="New password" error={errors.newPassword?.message}>
              <Input type="password" autoComplete="new-password" {...register('newPassword')} />
            </Field>
            <div>
              <Button type="submit" loading={change.isPending}>
                Update password
              </Button>
            </div>
          </form>
        </FormSection>
      </Card>
    </div>
  );
}
