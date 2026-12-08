import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  appointmentQuery,
  appointmentStatusSchema,
  canTransition,
  createAppointmentSchema,
  createAppointmentSeriesSchema,
  INACTIVE_APPOINTMENT_STATUSES,
  patientHistoryQuery,
  updateAppointmentSchema,
  type AuthUser,
} from '@physio/shared';
import type { z } from 'zod';
import { paginate, USER_SUMMARY } from '../common/query.js';
import { PrismaService, type Tx } from '../prisma/prisma.service.js';

const include = {
  patient: {
    select: {
      id: true,
      mrn: true,
      firstName: true,
      lastName: true,
      phone: true,
    },
  },
  therapist: { select: USER_SUMMARY },
  clinicalNotes: { select: { id: true }, take: 1 },
} satisfies Prisma.AppointmentInclude;

type Row = Prisma.AppointmentGetPayload<{ include: typeof include }>;

const serialize = ({ clinicalNotes, ...a }: Row) => ({
  ...a,
  hasNote: clinicalNotes.length > 0,
});

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: z.output<typeof appointmentQuery>) {
    const rows = await this.prisma.appointment.findMany({
      where: {
        startsAt: { lt: q.to },
        endsAt: { gt: q.from },
        ...(q.therapistId && { therapistId: q.therapistId }),
        ...(q.patientId && { patientId: q.patientId }),
        ...(q.status && { status: q.status }),
      },
      include,
      orderBy: { startsAt: 'asc' },
      take: 2000,
    });
    return rows.map(serialize);
  }

  async history(q: z.output<typeof patientHistoryQuery>) {
    const where = { patientId: q.patientId };
    const page = await paginate(q.page, q.pageSize, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.appointment.findMany({
          where,
          include,
          orderBy: { startsAt: 'desc' },
          skip,
          take,
        }),
        this.prisma.appointment.count({ where }),
      ]),
    );
    return { ...page, items: page.items.map(serialize) };
  }

  async get(id: string) {
    return serialize(
      await this.prisma.appointment.findUniqueOrThrow({
        where: { id },
        include,
      }),
    );
  }

  async create(input: z.output<typeof createAppointmentSchema>, actor: AuthUser) {
    const patient = await this.prisma.patient.findUniqueOrThrow({
      where: { id: input.patientId },
    });
    if (patient.status === 'DISCHARGED') {
      throw new BadRequestException('This patient has been discharged. Reactivate them before booking.');
    }
    await this.assertTherapist(input.therapistId);

    const row = await this.prisma.$transaction(async (tx) => {
      await this.lockSlots(tx, input.therapistId, input.patientId);
      await this.assertNoConflicts(tx, input);
      return tx.appointment.create({
        data: { ...input, createdById: actor.id },
        include,
      });
    });
    return serialize(row);
  }

  /**
   * Books each slot of a repeat series. Each slot is checked and booked in its own transaction,
   * so one clash doesn't block the rest: clashing slots are returned as `skipped`.
   */
  async createSeries(input: z.output<typeof createAppointmentSeriesSchema>, actor: AuthUser) {
    const patient = await this.prisma.patient.findUniqueOrThrow({
      where: { id: input.patientId },
    });
    if (patient.status === 'DISCHARGED') {
      throw new BadRequestException('This patient has been discharged. Reactivate them before booking.');
    }
    await this.assertTherapist(input.therapistId);

    const { slots, ...fields } = input;
    const created: ReturnType<typeof serialize>[] = [];
    const skipped: { startsAt: Date; endsAt: Date; reason: string }[] = [];
    for (const slot of [...slots].sort((a, b) => +a.startsAt - +b.startsAt)) {
      const data = { ...fields, ...slot };
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          await this.lockSlots(tx, data.therapistId, data.patientId);
          await this.assertNoConflicts(tx, data);
          return tx.appointment.create({
            data: { ...data, createdById: actor.id },
            include,
          });
        });
        created.push(serialize(row));
      } catch (e) {
        if (!(e instanceof ConflictException)) throw e;
        const body = e.getResponse();
        skipped.push({
          ...slot,
          reason: typeof body === 'object' && 'message' in body ? String(body.message) : 'Clashes with another booking',
        });
      }
    }
    return { created, skipped };
  }

  async update(id: string, input: z.output<typeof updateAppointmentSchema>) {
    const current = await this.prisma.appointment.findUniqueOrThrow({
      where: { id },
    });
    const rescheduling =
      (input.startsAt && +input.startsAt !== +current.startsAt) ||
      (input.endsAt && +input.endsAt !== +current.endsAt) ||
      (input.therapistId && input.therapistId !== current.therapistId);

    if (rescheduling && !['SCHEDULED', 'CONFIRMED'].includes(current.status)) {
      throw new BadRequestException('Only scheduled or confirmed appointments can be rescheduled');
    }
    const next = {
      patientId: current.patientId,
      therapistId: input.therapistId ?? current.therapistId,
      startsAt: input.startsAt ?? current.startsAt,
      endsAt: input.endsAt ?? current.endsAt,
    };
    if (next.endsAt <= next.startsAt) throw new BadRequestException('End time must be after start time');
    if (input.therapistId) await this.assertTherapist(input.therapistId);

    const row = await this.prisma.$transaction(async (tx) => {
      if (rescheduling) {
        await this.lockSlots(tx, next.therapistId, next.patientId);
        await this.assertNoConflicts(tx, next, id);
      }
      return tx.appointment.update({ where: { id }, data: input, include });
    });
    return serialize(row);
  }

  async updateStatus(id: string, input: z.output<typeof appointmentStatusSchema>) {
    const current = await this.prisma.appointment.findUniqueOrThrow({
      where: { id },
    });
    if (!canTransition(current.status, input.status)) {
      throw new BadRequestException(`Cannot change an appointment from ${current.status} to ${input.status}`);
    }
    const now = new Date();
    const row = await this.prisma.appointment.update({
      where: { id },
      data: {
        status: input.status,
        cancellationReason: input.status === 'CANCELLED' ? input.cancellationReason : null,
        ...(input.status === 'CHECKED_IN' && !current.checkedInAt && { checkedInAt: now }),
        ...(input.status === 'COMPLETED' && {
          completedAt: now,
          checkedInAt: current.checkedInAt ?? now,
        }),
      },
      include,
    });
    return serialize(row);
  }

  private async assertTherapist(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { role: true, active: true },
    });
    if (!user || !user.active || user.role !== 'THERAPIST') {
      throw new BadRequestException('Appointments must be booked with an active physiotherapist');
    }
  }

  /** Serialises concurrent bookings for the same therapist or patient. */
  private async lockSlots(tx: Tx, therapistId: string, patientId: string) {
    await this.prisma.lock(tx, `therapist:${therapistId}`);
    await this.prisma.lock(tx, `patient:${patientId}`);
  }

  private async assertNoConflicts(
    tx: Tx,
    slot: {
      therapistId: string;
      patientId: string;
      startsAt: Date;
      endsAt: Date;
    },
    excludeId?: string,
  ) {
    const clash = await tx.appointment.findFirst({
      where: {
        ...(excludeId && { id: { not: excludeId } }),
        status: { notIn: INACTIVE_APPOINTMENT_STATUSES },
        startsAt: { lt: slot.endsAt },
        endsAt: { gt: slot.startsAt },
        OR: [{ therapistId: slot.therapistId }, { patientId: slot.patientId }],
      },
      include: {
        therapist: { select: { name: true } },
        patient: { select: { firstName: true, lastName: true } },
      },
    });
    if (!clash) return;
    // Times are returned as data so the client can render them in the clinic's local time zone.
    throw new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      message:
        clash.therapistId === slot.therapistId
          ? `${clash.therapist.name} already has an overlapping appointment`
          : `${clash.patient.firstName} ${clash.patient.lastName} already has an overlapping appointment`,
      conflict: {
        id: clash.id,
        startsAt: clash.startsAt,
        endsAt: clash.endsAt,
      },
    });
  }
}
