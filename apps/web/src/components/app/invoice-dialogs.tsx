'use client';

import {
  APPOINTMENT_TYPE_LABELS,
  computeInvoiceTotals,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type Invoice,
  type PaymentMethod,
} from '@physio/shared';
import { addDays } from 'date-fns';
import { Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Dialog, DialogContent } from '@/components/ui/primitives';
import { useClinicSettings, useCreateInvoice, useRecordPayment, useUnbilled, useVoidInvoice } from '@/lib/queries';
import { fmtDate, money, toDateInput } from '@/lib/utils';
import { PatientPicker, type PickedPatient } from './patient-picker';

interface Line {
  description: string;
  quantity: string;
  unitPrice: string;
  appointmentId: string | null;
}

interface DialogProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}

// Each dialog mounts its body only while open, so its form state starts fresh every time.

export function InvoiceDialog({ open, onOpenChange, patient }: DialogProps & { patient?: PickedPatient }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <InvoiceBody onOpenChange={onOpenChange} fixedPatient={patient} />}
    </Dialog>
  );
}

function InvoiceBody({ onOpenChange, fixedPatient }: { onOpenChange: (o: boolean) => void; fixedPatient?: PickedPatient }) {
  const router = useRouter();
  const create = useCreateInvoice();
  // Clinic defaults (Settings → Clinic). The app shell loads them at sign-in, so they are normally cached.
  const clinic = useClinicSettings().data;
  const sessionFee = clinic?.sessionFee ?? 85;
  const [patient, setPatient] = useState<PickedPatient | null>(fixedPatient ?? null);
  const [lines, setLines] = useState<Line[]>([]);
  const [discount, setDiscount] = useState('0');
  const [taxRate, setTaxRate] = useState(() => String(clinic?.taxRate ?? 0));
  const [dueDate, setDueDate] = useState(() => toDateInput(addDays(new Date(), clinic?.paymentTermsDays ?? 14)));
  const [notes, setNotes] = useState('');
  const unbilled = useUnbilled(patient?.id);

  const toggleSession = (a: { id: string; startsAt: string; type: keyof typeof APPOINTMENT_TYPE_LABELS }) =>
    setLines((ls) =>
      ls.some((l) => l.appointmentId === a.id)
        ? ls.filter((l) => l.appointmentId !== a.id)
        : [
            ...ls,
            {
              description: `${APPOINTMENT_TYPE_LABELS[a.type]} — ${fmtDate(a.startsAt)}`,
              quantity: '1',
              unitPrice: String(sessionFee),
              appointmentId: a.id,
            },
          ],
    );

  const n = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const totals = computeInvoiceTotals({
    items: lines.map((l) => ({
      quantity: n(l.quantity),
      unitPrice: n(l.unitPrice),
    })),
    discount: n(discount),
    taxRate: n(taxRate),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return toast.error('Choose a patient');
    if (!lines.length) return toast.error('Add at least one line item');
    const inv = await create.mutateAsync({
      patientId: patient.id,
      dueDate,
      discount: n(discount),
      taxRate: n(taxRate),
      notes: notes || null,
      items: lines.map((l) => ({
        description: l.description,
        quantity: n(l.quantity),
        unitPrice: n(l.unitPrice),
        appointmentId: l.appointmentId,
      })),
    });
    toast.success(`Invoice ${inv.number} created`);
    onOpenChange(false);
    router.push(`/billing/${inv.id}`);
  };

  return (
    <DialogContent
      size="lg"
      title="New invoice"
      description="Add completed sessions or custom items. Totals are recalculated by the server."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="invoice-form" loading={create.isPending}>
            Create invoice · {money(totals.total)}
          </Button>
        </>
      }
    >
      <form id="invoice-form" onSubmit={submit} className="space-y-5" noValidate>
        <Field label="Patient" required>
          <PatientPicker value={patient} onChange={setPatient} disabled={!!fixedPatient} />
        </Field>

        {patient && (
          <div>
            <p className="mb-2 text-[0.8125rem] font-medium text-fg-2">Unbilled completed sessions</p>
            {unbilled.isPending ? (
              <p className="text-sm text-muted">Loading…</p>
            ) : !unbilled.data?.length ? (
              <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-sm text-muted">Every completed session is already billed.</p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {unbilled.data.map((a) => (
                  <li key={a.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-surface-2/60">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--primary)]"
                        checked={lines.some((l) => l.appointmentId === a.id)}
                        onChange={() => toggleSession(a)}
                      />
                      <span className="flex-1">
                        {fmtDate(a.startsAt)} · {APPOINTMENT_TYPE_LABELS[a.type]}
                      </span>
                      <span className="text-xs text-muted">{a.therapist.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div>
          <p className="mb-2 text-[0.8125rem] font-medium text-fg-2">Line items</p>
          <div className="space-y-2">
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_70px_100px_auto] gap-2">
                <Input
                  value={l.description}
                  aria-label="Description"
                  onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))}
                />
                <Input
                  type="number"
                  min={1}
                  value={l.quantity}
                  aria-label="Quantity"
                  onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))}
                />
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={l.unitPrice}
                  aria-label="Unit price"
                  onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, unitPrice: e.target.value } : x)))}
                />
                <Button
                  variant="danger-ghost"
                  size="icon"
                  onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                  aria-label="Remove line"
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() =>
              setLines((ls) => [
                ...ls,
                {
                  description: '',
                  quantity: '1',
                  unitPrice: '0',
                  appointmentId: null,
                },
              ])
            }
          >
            <Plus /> Custom item
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Discount ($)">
            <Input type="number" min={0} step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </Field>
          <Field label="Tax rate (%)">
            <Input type="number" min={0} max={100} step="0.1" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
          </Field>
          <Field label="Due date" required>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Notes on invoice">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>

        <dl className="ml-auto max-w-xs space-y-1.5 text-sm tabular">
          <Row label="Subtotal" value={money(totals.subtotal)} />
          {totals.discount > 0 && <Row label="Discount" value={`− ${money(totals.discount)}`} />}
          {totals.tax > 0 && <Row label={`Tax (${n(taxRate)}%)`} value={money(totals.tax)} />}
          <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
            <dt>Total</dt>
            <dd>{money(totals.total)}</dd>
          </div>
        </dl>
      </form>
    </DialogContent>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between text-fg-2">
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);

export function PaymentDialog({ invoice, open, onOpenChange }: DialogProps & { invoice: Invoice }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <PaymentBody invoice={invoice} onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

function PaymentBody({ invoice, onOpenChange }: { invoice: Invoice; onOpenChange: (o: boolean) => void }) {
  const pay = useRecordPayment(invoice.id);
  const [amount, setAmount] = useState(invoice.balance.toFixed(2));
  const [method, setMethod] = useState<PaymentMethod>('CARD');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState(() => toDateInput(new Date()));

  const value = Number(amount);
  const invalid = !(value > 0) || value > invoice.balance + 0.001;

  return (
    <DialogContent
      size="sm"
      title="Record payment"
      description={`${invoice.number} · balance ${money(invoice.balance)}`}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={invalid}
            loading={pay.isPending}
            onClick={() =>
              pay.mutate(
                { amount: value, method, reference: reference || null, paidAt },
                {
                  onSuccess: (inv) => {
                    toast.success(inv.status === 'PAID' ? 'Invoice paid in full' : `Payment of ${money(value)} recorded`);
                    onOpenChange(false);
                  },
                },
              )
            }
          >
            Record {Number.isFinite(value) && value > 0 ? money(value) : 'payment'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field
          label="Amount"
          required
          error={value > invoice.balance + 0.001 ? `Cannot exceed the balance of ${money(invoice.balance)}` : undefined}
        >
          <Input type="number" min={0.01} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Method">
            <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date">
            <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
          </Field>
        </div>
        <Field label="Reference" hint="Card receipt, transfer ID or claim number.">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
      </div>
    </DialogContent>
  );
}

export function VoidDialog({ invoice, open, onOpenChange }: DialogProps & { invoice: Invoice }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <VoidBody invoice={invoice} onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

function VoidBody({ invoice, onOpenChange }: { invoice: Invoice; onOpenChange: (o: boolean) => void }) {
  const voidInv = useVoidInvoice(invoice.id);
  const [reason, setReason] = useState('');
  return (
    <DialogContent
      size="sm"
      title={`Void ${invoice.number}?`}
      description="The invoice stays on record but no longer counts toward balances. Its sessions can be billed again."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Keep invoice
          </Button>
          <Button
            variant="danger"
            disabled={!reason.trim()}
            loading={voidInv.isPending}
            onClick={() =>
              voidInv.mutate(reason.trim(), {
                onSuccess: () => {
                  toast.success('Invoice voided');
                  onOpenChange(false);
                },
              })
            }
          >
            Void invoice
          </Button>
        </>
      }
    >
      <Field label="Reason" required>
        <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Billed to the wrong patient" />
      </Field>
    </DialogContent>
  );
}
