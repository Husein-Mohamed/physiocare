'use client';

import { Plus, Receipt } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useDeferredValue, useState } from 'react';
import { InvoiceDialog } from '@/components/app/invoice-dialogs';
import { InvoiceTable } from '@/components/app/invoice-table';
import { NoAccess } from '@/components/app/no-access';
import { useSession } from '@/components/app/session';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Card, FilterBar, PageHeader, Pagination, SearchField, Segmented } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useInvoices } from '@/lib/queries';

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'OUTSTANDING', label: 'Outstanding' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'PAID', label: 'Paid' },
  { value: 'VOID', label: 'Void' },
];

export default function BillingPage() {
  const { canBill } = useSession();
  if (!canBill) return <NoAccess />;
  return <Billing />;
}

function Billing() {
  const params = useSearchParams();
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const deferred = useDeferredValue(search.trim());
  const { data, isPending, isError, error, refetch, isPlaceholderData } = useInvoices({
    status: status || undefined,
    search: deferred,
    page,
    pageSize: 15,
  });

  return (
    <>
      <PageHeader
        title="Billing"
        description="Invoices, payments and outstanding balances."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New invoice
          </Button>
        }
      />
      <Card>
        <FilterBar>
          <SearchField
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Invoice number or patient name"
            label="Search invoices"
          />
          <Segmented
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={FILTERS}
            label="Status"
          />
        </FilterBar>
        {isError ? (
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        ) : isPending ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No invoices found"
            description={status || deferred ? 'Try a different filter.' : 'Create your first invoice from completed sessions.'}
          />
        ) : (
          <>
            <InvoiceTable invoices={data.items} dim={isPlaceholderData} />
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} noun="invoices" />
          </>
        )}
      </Card>
      <InvoiceDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
