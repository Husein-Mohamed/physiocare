import { Lock } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/primitives';

export function NoAccess() {
  return (
    <Card>
      <EmptyState
        icon={Lock}
        title="You don't have access to this page"
        description="Your role doesn't include this area. Ask an administrator if you need access."
        action={
          <Button variant="secondary" asChild>
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        }
      />
    </Card>
  );
}
