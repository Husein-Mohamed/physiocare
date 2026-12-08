import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createPatientSchema, patientQuery, updatePatientSchema } from '@physio/shared';
import type { z } from 'zod';
import { icontains, paginate, USER_SUMMARY } from '../common/query.js';
import { PrismaService } from '../prisma/prisma.service.js';

const include = {
  primaryTherapist: { select: USER_SUMMARY },
} satisfies Prisma.PatientInclude;

@Injectable()
export class PatientsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: z.output<typeof patientQuery>) {
    // Every word must match some field, so "jane smi" finds Jane Smith.
    const terms = q.search?.split(/\s+/).filter(Boolean) ?? [];
    const where: Prisma.PatientWhereInput = {
      ...(q.status && { status: q.status }),
      ...(q.therapistId && { primaryTherapistId: q.therapistId }),
      ...(terms.length && {
        AND: terms.map((t) => ({
          OR: [
            { firstName: icontains(t) },
            { lastName: icontains(t) },
            { mrn: icontains(t) },
            { phone: icontains(t) },
            { email: icontains(t) },
          ],
        })),
      }),
    };

    const page = await paginate(q.page, q.pageSize, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.patient.findMany({
          where,
          include,
          orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
          skip,
          take,
        }),
        this.prisma.patient.count({ where }),
      ]),
    );

    // Attach each patient's next upcoming appointment in a single query.
    const upcoming = await this.prisma.appointment.findMany({
      where: {
        patientId: { in: page.items.map((p) => p.id) },
        startsAt: { gte: new Date() },
        status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN'] },
      },
      select: { id: true, startsAt: true, patientId: true },
      orderBy: { startsAt: 'asc' },
    });
    const next = new Map<string, { id: string; startsAt: Date }>();
    for (const a of upcoming) if (!next.has(a.patientId)) next.set(a.patientId, { id: a.id, startsAt: a.startsAt });

    return {
      ...page,
      items: page.items.map((p) => ({
        ...p,
        nextAppointment: next.get(p.id) ?? null,
      })),
    };
  }

  get(id: string) {
    return this.prisma.patient.findUniqueOrThrow({ where: { id }, include });
  }

  async create(input: z.output<typeof createPatientSchema>) {
    await this.assertClinician(input.primaryTherapistId);
    const seq = await this.prisma.nextSequence('patient_mrn');
    return this.prisma.patient.create({
      data: { ...input, mrn: `PT-${String(seq).padStart(6, '0')}` },
      include,
    });
  }

  async update(id: string, input: z.output<typeof updatePatientSchema>) {
    await this.assertClinician(input.primaryTherapistId);
    return this.prisma.patient.update({ where: { id }, data: input, include });
  }

  private async assertClinician(id: string | null | undefined) {
    if (!id) return;
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { role: true, active: true },
    });
    if (!user || !user.active || user.role !== 'THERAPIST') {
      throw new BadRequestException('Primary therapist must be an active physiotherapist');
    }
  }
}
