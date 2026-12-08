import { Suspense } from 'react';
import { AppShell, ShellSkeleton } from '@/components/app/app-shell';

/**
 * Signed-in area. Everything below is client-rendered against the API, so it sits
 * behind a Suspense boundary: the prerendered shell is the skeleton, real UI streams in.
 */
export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
