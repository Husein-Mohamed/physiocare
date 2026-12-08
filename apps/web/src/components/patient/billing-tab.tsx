'use client';

import type { Patient } from '@physio/shared';
import { Receipt } from 'lucide-react';
import { useState } from 'react';
import { InvoiceDialog } from '@/components/app/invoice-dialogs';
import { InvoiceTable } from '@/components/app/invoice-table';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Card, CardHeader, Pagination } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useInvoices } from '@/lib/queries';
import { money } from '@/lib/utils';

export function BillingTab({ patient }: { patient: Patient }) {
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isPending, isError, error, refetch, isPlaceholderData } = useInvoices({ patientId: patient.id, page, pageSize: 10 });
  const balance = data?.items.reduce((s, i) => s + (i.status === 'VOID' ? 0 : i.balance), 0) ?? 0;

  return (
    <Card>
      <CardHeader
        title="Invoices"
        description={data && data.total > 0 ? `Outstanding on this page: ${money(balance)}` : undefined}
        action={
          <Button size="sm" onClick={() => setCreating(true)}>
            New invoice
          </Button>
        }
      />
      {isError ? (
        <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
      ) : isPending ? (
        <div className="space-y-2 p-5">
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No invoices"
          description="Bill completed sessions from here."
          action={<Button onClick={() => setCreating(true)}>Create invoice</Button>}
        />
      ) : (
        <>
          <InvoiceTable invoices={data.items} showPatient={false} dim={isPlaceholderData} />
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} noun="invoices" />
        </>
      )}
      <InvoiceDialog open={creating} onOpenChange={setCreating} patient={patient} />
    </Card>
  );
}
