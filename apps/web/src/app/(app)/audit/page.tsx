'use client';

import { ScrollText } from 'lucide-react';
import { useState } from 'react';
import { NoAccess } from '@/components/app/no-access';
import { useSession } from '@/components/app/session';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Select } from '@/components/ui/form';
import { Badge, Card, FilterBar, PageHeader, Pagination, Table, Td, Th } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useAuditLogs } from '@/lib/queries';
import { fmtDateTime } from '@/lib/utils';

const ENTITIES: [value: string, label: string][] = [
  ['patients', 'Patients'],
  ['appointments', 'Appointments'],
  ['notes', 'Clinical notes'],
  ['treatment-plans', 'Treatment plans'],
  ['programs', 'Home programmes'],
  ['exercises', 'Exercise library'],
  ['invoices', 'Billing'],
  ['users', 'Staff accounts'],
  ['auth', 'Sign-ins'],
];

export default function AuditPage() {
  const { isAdmin } = useSession();
  if (!isAdmin) return <NoAccess />;
  return <Audit />;
}

function Audit() {
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState('');
  const { data, isPending, isError, error, refetch } = useAuditLogs({
    page,
    pageSize: 25,
    entity: entity || undefined,
  });

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every change, and every view of clinical records, with who and when. Request bodies are never stored."
      />
      <Card>
        <FilterBar>
          <div className="w-56">
            <Select
              value={entity}
              onChange={(e) => {
                setEntity(e.target.value);
                setPage(1);
              }}
              aria-label="Area"
            >
              <option value="">All areas</option>
              {ENTITIES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </FilterBar>
        {isError ? (
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        ) : isPending ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState icon={ScrollText} title="No activity recorded yet" />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>User</Th>
                  <Th>Action</Th>
                  <Th className="hidden lg:table-cell">Record</Th>
                  <Th>Result</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id}>
                    <Td className="whitespace-nowrap text-fg-2 tabular">{fmtDateTime(a.createdAt)}</Td>
                    <Td>{a.userName ?? <span className="text-muted">Anonymous</span>}</Td>
                    <Td>
                      <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs">{a.action}</code>
                    </Td>
                    <Td className="hidden font-mono text-xs text-muted lg:table-cell">{a.entityId ?? '—'}</Td>
                    <Td>
                      <Badge tone={a.statusCode < 300 ? 'success' : a.statusCode < 500 ? 'warning' : 'danger'}>{a.statusCode}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} noun="events" />
          </>
        )}
      </Card>
    </>
  );
}
