import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createPlanSchema, updatePlanSchema, type AuthUser } from '@physio/shared';
import type { z } from 'zod';
import { USER_SUMMARY } from '../common/query.js';
import { PrismaService } from '../prisma/prisma.service.js';

const include = {
  therapist: { select: USER_SUMMARY },
} satisfies Prisma.TreatmentPlanInclude;

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  async listForPatient(patientId: string) {
    const plans = await this.prisma.treatmentPlan.findMany({
      where: { patientId },
      include,
      orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
    });
    return this.withProgress(plans);
  }

  async get(id: string) {
    const plan = await this.prisma.treatmentPlan.findUniqueOrThrow({
      where: { id },
      include,
    });
    return (await this.withProgress([plan]))[0];
  }

  async create(input: z.output<typeof createPlanSchema>, actor: AuthUser) {
    const therapistId = await this.resolveTherapist(input.therapistId, actor);
    await this.prisma.patient.findUniqueOrThrow({
      where: { id: input.patientId },
      select: { id: true },
    });
    this.assertDates(input.startDate, input.endDate);
    const plan = await this.prisma.treatmentPlan.create({
      data: { ...input, therapistId },
      include,
    });
    return { ...plan, completedSessions: 0 };
  }

  async update(id: string, input: z.output<typeof updatePlanSchema>, actor: AuthUser) {
    const current = await this.prisma.treatmentPlan.findUniqueOrThrow({
      where: { id },
    });
    const { therapistId: requested, ...rest } = input;
    const therapistId = requested ? await this.resolveTherapist(requested, actor) : undefined;
    this.assertDates(input.startDate ?? current.startDate, input.endDate === undefined ? current.endDate : input.endDate);
    const plan = await this.prisma.treatmentPlan.update({
      where: { id },
      data: { ...rest, ...(therapistId && { therapistId }) },
      include,
    });
    return (await this.withProgress([plan]))[0];
  }

  /** Progress = signed notes linked to the plan. */
  private async withProgress<T extends { id: string }>(plans: T[]) {
    if (!plans.length) return [];
    const counts = await this.prisma.clinicalNote.groupBy({
      by: ['planId'],
      where: {
        planId: { in: plans.map((p) => p.id) },
        signedAt: { not: null },
      },
      _count: { _all: true },
    });
    const byPlan = new Map(counts.map((c) => [c.planId, c._count._all]));
    return plans.map((p) => ({
      ...p,
      completedSessions: byPlan.get(p.id) ?? 0,
    }));
  }

  private async resolveTherapist(requested: string | null | undefined, actor: AuthUser) {
    const id = requested ?? (actor.role === 'THERAPIST' ? actor.id : null);
    if (!id) throw new BadRequestException('Select the responsible physiotherapist');
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { role: true, active: true },
    });
    if (!user?.active || user.role !== 'THERAPIST') {
      throw new BadRequestException('The responsible clinician must be an active physiotherapist');
    }
    return id;
  }

  private assertDates(start: Date, end: Date | null | undefined) {
    if (end && end < start) throw new BadRequestException('End date must be after the start date');
  }
}
