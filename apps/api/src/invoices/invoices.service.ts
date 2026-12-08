import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { Invoice, Prisma } from '@prisma/client';
import { computeInvoiceTotals, createInvoiceSchema, invoiceQuery, paymentSchema, round2, type AuthUser } from '@physio/shared';
import { randomBytes } from 'node:crypto';
import type { z } from 'zod';
import { icontains, paginate, PATIENT_SUMMARY } from '../common/query.js';
import { PrismaService } from '../prisma/prisma.service.js';

const include = {
  patient: { select: PATIENT_SUMMARY },
} satisfies Prisma.InvoiceInclude;

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/** 24-hex id in ObjectId layout (timestamp + random) for embedded payments. */
const objectIdHex = () =>
  Math.floor(Date.now() / 1000)
    .toString(16)
    .padStart(8, '0') + randomBytes(8).toString('hex');

export function serializeInvoice<T extends Pick<Invoice, 'total' | 'amountPaid' | 'status' | 'dueDate'>>(inv: T) {
  const balance = round2(inv.total - inv.amountPaid);
  const outstanding = inv.status === 'ISSUED' || inv.status === 'PARTIALLY_PAID';
  return {
    ...inv,
    balance,
    isOverdue: outstanding && inv.dueDate < startOfToday(),
  };
}

@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: z.output<typeof invoiceQuery>) {
    const outstanding: Prisma.InvoiceWhereInput = {
      status: { in: ['ISSUED', 'PARTIALLY_PAID'] },
    };
    const statusFilter: Prisma.InvoiceWhereInput =
      q.status === 'OUTSTANDING'
        ? outstanding
        : q.status === 'OVERDUE'
          ? { ...outstanding, dueDate: { lt: startOfToday() } }
          : q.status
            ? { status: q.status }
            : {};
    const where: Prisma.InvoiceWhereInput = {
      ...statusFilter,
      ...(q.patientId && { patientId: q.patientId }),
      ...(q.search && {
        OR: [
          { number: icontains(q.search) },
          {
            patient: {
              is: {
                OR: [{ firstName: icontains(q.search) }, { lastName: icontains(q.search) }],
              },
            },
          },
        ],
      }),
    };
    const page = await paginate(q.page, q.pageSize, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.invoice.findMany({
          where,
          include,
          orderBy: { issueDate: 'desc' },
          skip,
          take,
        }),
        this.prisma.invoice.count({ where }),
      ]),
    );
    return { ...page, items: page.items.map(serializeInvoice) };
  }

  async get(id: string) {
    return serializeInvoice(await this.prisma.invoice.findUniqueOrThrow({ where: { id }, include }));
  }

  /** Completed appointments for a patient that are not on any non-void invoice. */
  async unbilled(patientId: string) {
    const invoices = await this.prisma.invoice.findMany({
      where: { patientId, status: { not: 'VOID' } },
      select: { items: { select: { appointmentId: true } } },
    });
    const billed = new Set(invoices.flatMap((i) => i.items.map((it) => it.appointmentId)).filter(Boolean));
    const appts = await this.prisma.appointment.findMany({
      where: { patientId, status: 'COMPLETED' },
      select: {
        id: true,
        startsAt: true,
        type: true,
        therapist: { select: { name: true } },
      },
      orderBy: { startsAt: 'desc' },
      take: 100,
    });
    return appts.filter((a) => !billed.has(a.id));
  }

  async create(input: z.output<typeof createInvoiceSchema>, actor: AuthUser) {
    await this.prisma.patient.findUniqueOrThrow({
      where: { id: input.patientId },
      select: { id: true },
    });
    await this.assertAppointmentsBillable(
      input.patientId,
      input.items.map((i) => i.appointmentId),
    );

    const totals = computeInvoiceTotals(input);
    const issueDate = input.issueDate ?? new Date();
    const seq = await this.prisma.nextSequence(`invoice_${issueDate.getFullYear()}`);

    const row = await this.prisma.invoice.create({
      data: {
        number: `INV-${issueDate.getFullYear()}-${String(seq).padStart(5, '0')}`,
        patientId: input.patientId,
        issueDate,
        dueDate: input.dueDate,
        items: input.items.map((it, i) => ({
          ...it,
          appointmentId: it.appointmentId ?? null,
          amount: totals.lines[i],
        })),
        subtotal: totals.subtotal,
        discount: totals.discount,
        taxRate: input.taxRate,
        tax: totals.tax,
        total: totals.total,
        status: totals.total === 0 ? 'PAID' : 'ISSUED',
        notes: input.notes,
        createdById: actor.id,
      },
      include,
    });
    return serializeInvoice(row);
  }

  async addPayment(id: string, input: z.output<typeof paymentSchema>, actor: AuthUser) {
    const inv = await this.prisma.invoice.findUniqueOrThrow({ where: { id } });
    if (inv.status === 'VOID') throw new BadRequestException('Cannot record a payment on a void invoice');
    if (inv.status === 'PAID') throw new BadRequestException('This invoice is already paid in full');

    const balance = round2(inv.total - inv.amountPaid);
    const amount = round2(input.amount);
    if (amount > balance) throw new BadRequestException(`Payment exceeds the outstanding balance of ${balance.toFixed(2)}`);

    const amountPaid = round2(inv.amountPaid + amount);
    // Optimistic concurrency: only applies if no other payment landed since we read the invoice.
    const { count } = await this.prisma.invoice.updateMany({
      where: { id, amountPaid: inv.amountPaid, status: inv.status },
      data: {
        amountPaid,
        status: amountPaid >= inv.total ? 'PAID' : 'PARTIALLY_PAID',
        payments: {
          push: {
            id: objectIdHex(),
            amount,
            method: input.method,
            reference: input.reference,
            paidAt: input.paidAt ?? new Date(),
            recordedById: actor.id,
          },
        },
      },
    });
    if (count !== 1) throw new ConflictException('The invoice changed while saving. Refresh and try again.');
    return this.get(id);
  }

  async void(id: string, reason: string) {
    const inv = await this.prisma.invoice.findUniqueOrThrow({ where: { id } });
    if (inv.status === 'VOID') throw new BadRequestException('Invoice is already void');
    if (inv.amountPaid > 0) {
      throw new BadRequestException('Invoices with recorded payments cannot be voided. Issue a refund instead.');
    }
    const { count } = await this.prisma.invoice.updateMany({
      where: { id, amountPaid: 0, status: { not: 'VOID' } },
      data: { status: 'VOID', voidReason: reason },
    });
    if (count !== 1) throw new ConflictException('The invoice changed while saving. Refresh and try again.');
    return this.get(id);
  }

  private async assertAppointmentsBillable(patientId: string, ids: (string | null | undefined)[]) {
    const apptIds = ids.filter((x): x is string => !!x);
    if (!apptIds.length) return;
    if (new Set(apptIds).size !== apptIds.length) throw new BadRequestException('An appointment is listed twice');
    const appts = await this.prisma.appointment.findMany({
      where: { id: { in: apptIds } },
      select: { patientId: true },
    });
    if (appts.length !== apptIds.length || appts.some((a) => a.patientId !== patientId)) {
      throw new BadRequestException('Linked appointments must belong to this patient');
    }
    const billable = new Set((await this.unbilled(patientId)).map((a) => a.id));
    if (apptIds.some((a) => !billable.has(a))) {
      throw new BadRequestException('One or more appointments are already billed or not completed');
    }
  }
}
