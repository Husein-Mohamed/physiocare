'use client';

import { ClinicSettingsCard } from '@/components/app/clinic-settings-form';
import { NoAccess } from '@/components/app/no-access';
import { useSession } from '@/components/app/session';
import { PageHeader } from '@/components/ui/primitives';

/** Clinic-wide settings (admins). Each person's own profile and password live on /account. */
export default function SettingsPage() {
  const { isAdmin } = useSession();
  if (!isAdmin) return <NoAccess />;
  return (
    <div>
      <PageHeader
        title="Clinic settings"
        description="Clinic details printed on invoices and reports, and the defaults used when billing and booking."
      />
      <ClinicSettingsCard />
    </div>
  );
}
