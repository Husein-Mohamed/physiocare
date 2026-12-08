'use client';

import type { Invoice } from '@physio/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { InvoiceStatusBadge } from '@/components/app/status';
import { Table, Td, Th } from '@/components/ui/primitives';
import { cn, fmtDate, money } from '@/lib/utils';

export function InvoiceTable({ invoices, showPatient = true, dim }: { invoices: Invoice[]; showPatient?: boolean; dim?: boolean }) {
  const router = useRouter();
  return (
    <>
      {/* Phones: one tappable row per invoice, the figures that matter on the right. */}
      <ul className={cn('divide-y divide-border md:hidden', dim && 'opacity-60 transition-opacity')}>
        {invoices.map((inv) => (
          <li key={inv.id}>
            <Link href={`/billing/${inv.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors active:bg-surface-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{showPatient ? `${inv.patient.firstName} ${inv.patient.lastName}` : inv.number}</p>
                <p className="truncate text-[0.8125rem] text-muted tabular">
                  {showPatient && `${inv.number} · `}
                  <span className={cn(inv.isOverdue && 'font-medium text-danger')}>Due {fmtDate(inv.dueDate)}</span>
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className={cn('font-semibold tabular', inv.balance === 0 && 'font-normal text-muted')}>
                  {inv.status === 'VOID' ? '—' : money(inv.balance > 0 ? inv.balance : inv.total)}
                </span>
                <InvoiceStatusBadge status={inv.status} overdue={inv.isOverdue} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden md:block">
        <Table className={cn(dim && 'opacity-60 transition-opacity')}>
          <thead>
            <tr>
              <Th>Invoice</Th>
              {showPatient && <Th>Patient</Th>}
              <Th className="hidden md:table-cell">Issued</Th>
              <Th className="hidden md:table-cell">Due</Th>
              <Th className="text-right">Total</Th>
              <Th className="text-right">Balance</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr
                key={inv.id}
                onClick={() => router.push(`/billing/${inv.id}`)}
                className="cursor-pointer transition-colors hover:bg-surface-2/60"
              >
                <Td>
                  <Link
                    href={`/billing/${inv.id}`}
                    className="font-medium tabular hover:text-primary-ink"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {inv.number}
                  </Link>
                </Td>
                {showPatient && (
                  <Td>
                    {inv.patient.firstName} {inv.patient.lastName}
                    <p className="text-xs text-muted tabular">{inv.patient.mrn}</p>
                  </Td>
                )}
                <Td className="hidden text-fg-2 md:table-cell">{fmtDate(inv.issueDate)}</Td>
                <Td className={cn('hidden md:table-cell', inv.isOverdue ? 'font-medium text-danger' : 'text-fg-2')}>
                  {fmtDate(inv.dueDate)}
                </Td>
                <Td className="text-right tabular">{money(inv.total)}</Td>
                <Td className={cn('text-right font-medium tabular', inv.balance === 0 && 'font-normal text-muted')}>
                  {inv.status === 'VOID' ? '—' : money(inv.balance)}
                </Td>
                <Td>
                  <InvoiceStatusBadge status={inv.status} overdue={inv.isOverdue} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </>
  );
}
