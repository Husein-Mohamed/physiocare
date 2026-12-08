'use client';

import { PAYMENT_METHOD_LABELS } from '@physio/shared';
import { Ban, CreditCard, Printer } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ClinicFooterNote, ClinicLetterhead } from '@/components/app/clinic-letterhead';
import { PaymentDialog, VoidDialog } from '@/components/app/invoice-dialogs';
import { NoAccess } from '@/components/app/no-access';
import { useSession } from '@/components/app/session';
import { InvoiceStatusBadge } from '@/components/app/status';
import { Button } from '@/components/ui/button';
import { ErrorState, PageSkeleton } from '@/components/ui/feedback';
import { Card, PageHeader } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useInvoice } from '@/lib/queries';
import { fmtDate, money } from '@/lib/utils';

export default function InvoicePage() {
  const { canBill } = useSession();
  if (!canBill) return <NoAccess />;
  return <InvoiceView />;
}

function InvoiceView() {
  const { id } = useParams<{ id: string }>();
  const { data: inv, isPending, isError, error, refetch } = useInvoice(id);
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState(false);

  if (isPending) return <PageSkeleton />;
  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;

  const open = inv.status === 'ISSUED' || inv.status === 'PARTIALLY_PAID';

  return (
    <div>
      <div className="no-print">
        <PageHeader
          back={{ href: '/billing', label: 'Billing' }}
          title={<span className="tabular">Invoice {inv.number}</span>}
          badges={<InvoiceStatusBadge status={inv.status} overdue={inv.isOverdue} />}
          description={
            <>
              {inv.patient.firstName} {inv.patient.lastName} · issued {fmtDate(inv.issueDate)}
            </>
          }
          actions={
            <>
              {open && inv.amountPaid === 0 && (
                <Button variant="danger-ghost" onClick={() => setVoiding(true)}>
                  <Ban /> Void
                </Button>
              )}
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer /> Print
              </Button>
              {open && (
                <Button className="xl:hidden" onClick={() => setPaying(true)}>
                  <CreditCard /> Record payment
                </Button>
              )}
            </>
          }
        />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="print-area p-8 sm:p-10">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <ClinicLetterhead />
            <div className="text-right">
              <p className="text-xs font-medium tracking-wider text-muted uppercase">Invoice</p>
              <p className="text-xl font-semibold tabular">{inv.number}</p>
              <div className="mt-1.5">
                <InvoiceStatusBadge status={inv.status} overdue={inv.isOverdue} />
              </div>
            </div>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-muted">Billed to</p>
              <Link href={`/patients/${inv.patient.id}?tab=billing`} className="mt-0.5 block font-medium hover:text-primary-ink">
                {inv.patient.firstName} {inv.patient.lastName}
              </Link>
              <p className="text-[0.8125rem] text-muted tabular">{inv.patient.mrn}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Issued</p>
              <p className="mt-0.5">{fmtDate(inv.issueDate)}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Due</p>
              <p className={`mt-0.5 ${inv.isOverdue ? 'font-medium text-danger' : ''}`}>{fmtDate(inv.dueDate)}</p>
            </div>
          </div>

          <table className="mt-8 w-full text-sm">
            <thead>
              <tr className="border-b border-border-strong text-left text-xs text-muted">
                <th className="py-2 font-medium">Description</th>
                <th className="py-2 text-right font-medium">Qty</th>
                <th className="py-2 text-right font-medium">Unit price</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {inv.items.map((it, i) => (
                <tr key={i} className="border-b border-border">
                  <td className="py-3">{it.description}</td>
                  <td className="py-3 text-right tabular">{it.quantity}</td>
                  <td className="py-3 text-right tabular">{money(it.unitPrice)}</td>
                  <td className="py-3 text-right tabular">{money(it.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="mt-6 ml-auto max-w-xs space-y-1.5 text-sm tabular">
            <Line label="Subtotal" value={money(inv.subtotal)} />
            {inv.discount > 0 && <Line label="Discount" value={`− ${money(inv.discount)}`} />}
            {inv.tax > 0 && <Line label={`Tax (${inv.taxRate}%)`} value={money(inv.tax)} />}
            <div className="flex justify-between border-t border-border pt-2 font-semibold">
              <dt>Total</dt>
              <dd>{money(inv.total)}</dd>
            </div>
            <Line label="Paid" value={`− ${money(inv.amountPaid)}`} />
            <div className="flex justify-between border-t border-border-strong pt-2 text-base font-semibold">
              <dt>Balance due</dt>
              <dd>{inv.status === 'VOID' ? '—' : money(inv.balance)}</dd>
            </div>
          </dl>

          {inv.notes && <p className="mt-8 border-t border-border pt-4 text-[0.8125rem] text-muted">{inv.notes}</p>}
          {inv.voidReason && <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-sm">Voided: {inv.voidReason}</p>}
          <ClinicFooterNote />
        </Card>

        <aside className="no-print space-y-6 xl:sticky xl:top-24">
          <Card className="p-5">
            <p className="text-[0.8125rem] font-medium text-muted">Balance due</p>
            <p className="mt-1 text-3xl leading-none font-semibold tracking-tight tabular">
              {inv.status === 'VOID' ? '—' : money(inv.balance)}
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${inv.total > 0 ? Math.min(100, (inv.amountPaid / inv.total) * 100) : 0}%` }}
              />
            </div>
            <p className="mt-2 text-[0.8125rem] text-muted tabular">
              {money(inv.amountPaid)} paid of {money(inv.total)}
            </p>
            <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Status</dt>
                <dd>
                  <InvoiceStatusBadge status={inv.status} overdue={inv.isOverdue} />
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Due</dt>
                <dd className={inv.isOverdue ? 'font-medium text-danger' : ''}>{fmtDate(inv.dueDate)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Patient</dt>
                <dd className="truncate">
                  {inv.patient.firstName} {inv.patient.lastName}
                </dd>
              </div>
            </dl>
            {open && (
              <Button className="mt-5 w-full" onClick={() => setPaying(true)}>
                <CreditCard /> Record payment
              </Button>
            )}
          </Card>

          <Card>
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-semibold">Payments</h2>
            </div>
            {inv.payments.length === 0 && <p className="px-5 py-4 text-sm text-muted">No payments recorded yet.</p>}
            <ul className="divide-y divide-border">
              {inv.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                  <div>
                    <p className="font-medium">{PAYMENT_METHOD_LABELS[p.method]}</p>
                    <p className="text-xs text-muted">
                      {fmtDate(p.paidAt)}
                      {p.reference && ` · ${p.reference}`}
                    </p>
                  </div>
                  <p className="font-medium tabular">{money(p.amount)}</p>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>

      <PaymentDialog invoice={inv} open={paying} onOpenChange={setPaying} />
      <VoidDialog invoice={inv} open={voiding} onOpenChange={setVoiding} />
    </div>
  );
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between text-fg-2">
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);
