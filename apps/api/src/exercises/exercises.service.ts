import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  createExerciseSchema,
  createProgramSchema,
  exerciseQuery,
  updateExerciseSchema,
  updateProgramSchema,
  type AuthUser,
} from '@physio/shared';
import type { z } from 'zod';
import { icontains, paginate, USER_SUMMARY } from '../common/query.js';
import { PrismaService } from '../prisma/prisma.service.js';

const programInclude = {
  createdBy: { select: USER_SUMMARY },
} satisfies Prisma.ExerciseProgramInclude;
type ProgramItemInput = z.output<typeof createProgramSchema>['items'][number];

@Injectable()
export class ExercisesService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Library ──────────────────────────────────────────────────────────────

  list(q: z.output<typeof exerciseQuery>) {
    const where: Prisma.ExerciseWhereInput = {
      archived: false,
      ...(q.bodyRegion && { bodyRegion: q.bodyRegion }),
      ...(q.category && { category: q.category }),
      ...(q.search && {
        OR: [{ name: icontains(q.search) }, { description: icontains(q.search) }],
      }),
    };
    return paginate(q.page, q.pageSize, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.exercise.findMany({
          where,
          orderBy: { name: 'asc' },
          skip,
          take,
        }),
        this.prisma.exercise.count({ where }),
      ]),
    );
  }

  get(id: string) {
    return this.prisma.exercise.findUniqueOrThrow({ where: { id } });
  }

  create(input: z.output<typeof createExerciseSchema>) {
    return this.prisma.exercise.create({ data: input });
  }

  update(id: string, input: z.output<typeof updateExerciseSchema>) {
    return this.prisma.exercise.update({ where: { id }, data: input });
  }

  /** Archived, not deleted: existing programmes keep referencing it. */
  async archive(id: string) {
    await this.prisma.exercise.update({
      where: { id },
      data: { archived: true },
    });
  }

  // ── Home exercise programmes ─────────────────────────────────────────────

  programsForPatient(patientId: string) {
    return this.prisma.exerciseProgram.findMany({
      where: { patientId },
      include: programInclude,
      orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createProgram(input: z.output<typeof createProgramSchema>, actor: AuthUser) {
    await this.prisma.patient.findUniqueOrThrow({
      where: { id: input.patientId },
      select: { id: true },
    });
    await this.assertPlan(input.patientId, input.planId);
    const items = await this.snapshot(input.items);
    return this.prisma.exerciseProgram.create({
      data: { ...input, items, createdById: actor.id },
      include: programInclude,
    });
  }

  async updateProgram(id: string, input: z.output<typeof updateProgramSchema>) {
    const current = await this.prisma.exerciseProgram.findUniqueOrThrow({
      where: { id },
    });
    await this.assertPlan(current.patientId, input.planId);
    const { items, ...rest } = input;
    return this.prisma.exerciseProgram.update({
      where: { id },
      data: {
        ...rest,
        ...(items && { items: { set: await this.snapshot(items) } }),
      },
      include: programInclude,
    });
  }

  /** Copies each exercise's current name into the programme item. */
  private async snapshot(items: ProgramItemInput[]) {
    const ids = [...new Set(items.map((i) => i.exerciseId))];
    const exercises = await this.prisma.exercise.findMany({
      where: { id: { in: ids }, archived: false },
      select: { id: true, name: true },
    });
    const names = new Map(exercises.map((e) => [e.id, e.name]));
    const missing = ids.filter((id) => !names.has(id));
    if (missing.length) throw new BadRequestException('One or more exercises no longer exist in the library');
    return items.map((i) => ({
      exerciseId: i.exerciseId,
      name: names.get(i.exerciseId)!,
      sets: i.sets ?? null,
      reps: i.reps ?? null,
      holdSeconds: i.holdSeconds ?? null,
      frequency: i.frequency,
      notes: i.notes,
    }));
  }

  private async assertPlan(patientId: string, planId: string | null | undefined) {
    if (!planId) return;
    const plan = await this.prisma.treatmentPlan.findUnique({
      where: { id: planId },
      select: { patientId: true },
    });
    if (plan?.patientId !== patientId) throw new BadRequestException('Treatment plan does not belong to this patient');
  }
}
