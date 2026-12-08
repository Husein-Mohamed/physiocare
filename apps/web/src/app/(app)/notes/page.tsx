'use client';

import { differenceInHours } from 'date-fns';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { NoAccess } from '@/components/app/no-access';
import { useSession } from '@/components/app/session';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Card, PageHeader } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useUnsignedNotes } from '@/lib/queries';
import { fmtDate, fromNow } from '@/lib/utils';

export default function NotesQueuePage() {
  const { canWriteClinical } = useSession();
  const { data, isPending, isError, error, refetch } = useUnsignedNotes(canWriteClinical);
  if (!canWriteClinical) return <NoAccess />;

  return (
    <div>
      <PageHeader
        title="Notes to sign"
        description="Your draft notes, oldest first. Sign promptly — unsigned notes are not part of the legal record."
      />
      <Card>
        {isError ? (
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        ) : isPending ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="All caught up" description="Every note you've written is signed." />
        ) : (
          <ul className="divide-y divide-border">
            {data.map((n) => {
              const overdue = differenceInHours(new Date(), new Date(n.sessionDate)) > 24;
              return (
                <li key={n.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {n.patient.firstName} {n.patient.lastName}{' '}
                      <span className="text-[0.8125rem] font-normal text-muted tabular">· {n.patient.mrn}</span>
                    </p>
                    <p className="text-[0.8125rem] text-muted">
                      Session {fmtDate(n.sessionDate)} · drafted {fromNow(n.createdAt)}
                    </p>
                  </div>
                  {overdue && <Badge tone="warning">Over 24 h</Badge>}
                  <Button variant="secondary" size="sm" asChild>
                    <Link href={`/patients/${n.patient.id}?tab=notes${n.appointmentId ? `&appointment=${n.appointmentId}` : ''}`}>
                      Review & sign <ArrowRight />
                    </Link>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
