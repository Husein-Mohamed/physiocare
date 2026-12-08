import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createNoteSchema, updateNoteSchema, type AuthUser } from '@physio/shared';
import type { z } from 'zod';
import { isNull, USER_SUMMARY } from '../common/query.js';
import { PrismaService } from '../prisma/prisma.service.js';

const include = {
  therapist: { select: USER_SUMMARY },
} satisfies Prisma.ClinicalNoteInclude;

@Injectable()
export class NotesService {
  constructor(private readonly prisma: PrismaService) {}

  listForPatient(patientId: string) {
    return this.prisma.clinicalNote.findMany({
      where: { patientId },
      include,
      orderBy: { sessionDate: 'desc' },
      take: 200,
    });
  }

  /** The current clinician's notes that still need a signature. */
  unsigned(actor: AuthUser) {
    return this.prisma.clinicalNote.findMany({
      where: { therapistId: actor.id, ...isNull('signedAt') },
      include: {
        ...include,
        patient: {
          select: { id: true, mrn: true, firstName: true, lastName: true },
        },
      },
      orderBy: { sessionDate: 'asc' },
      take: 100,
    });
  }

  get(id: string) {
    return this.prisma.clinicalNote.findUniqueOrThrow({
      where: { id },
      include,
    });
  }

  async create(input: z.output<typeof createNoteSchema>, actor: AuthUser) {
    this.assertClinician(actor);
    await this.prisma.patient.findUniqueOrThrow({
      where: { id: input.patientId },
      select: { id: true },
    });
    await this.assertLinks(input.patientId, input.appointmentId, input.planId);
    if (input.appointmentId) {
      const existing = await this.prisma.clinicalNote.findFirst({
        where: { appointmentId: input.appointmentId },
        select: { id: true },
      });
      if (existing) throw new ConflictException('This appointment already has a clinical note');
    }
    return this.prisma.clinicalNote.create({
      data: { ...input, therapistId: actor.id },
      include,
    });
  }

  async update(id: string, input: z.output<typeof updateNoteSchema>, actor: AuthUser) {
    const note = await this.editable(id, actor);
    await this.assertLinks(note.patientId, input.appointmentId, input.planId);
    return this.prisma.clinicalNote.update({
      where: { id },
      data: input,
      include,
    });
  }

  async sign(id: string, actor: AuthUser) {
    const note = await this.editable(id, actor);
    const missing = (['subjective', 'objective', 'assessment', 'plan'] as const).filter((k) => !note[k].trim());
    if (missing.length) {
      throw new BadRequestException(`Complete every SOAP section before signing (missing: ${missing.join(', ')})`);
    }
    // Conditional update guards against a concurrent edit slipping in after the check.
    const { count } = await this.prisma.clinicalNote.updateMany({
      where: { id, ...isNull('signedAt') },
      data: { signedAt: new Date() },
    });
    if (count !== 1) throw new ConflictException('This note has already been signed');
    return this.get(id);
  }

  async remove(id: string, actor: AuthUser) {
    await this.editable(id, actor);
    await this.prisma.clinicalNote.delete({ where: { id } });
  }

  private assertClinician(actor: AuthUser) {
    if (actor.role !== 'THERAPIST') throw new ForbiddenException('Only physiotherapists can write clinical notes');
  }

  /** Notes are editable only by their author, and only until signed. */
  private async editable(id: string, actor: AuthUser) {
    const note = await this.prisma.clinicalNote.findUniqueOrThrow({
      where: { id },
    });
    if (note.therapistId !== actor.id) throw new ForbiddenException('Only the author can change this note');
    if (note.signedAt) throw new BadRequestException('Signed notes are locked and cannot be changed');
    return note;
  }

  private async assertLinks(patientId: string, appointmentId?: string | null, planId?: string | null) {
    if (appointmentId) {
      const appt = await this.prisma.appointment.findUnique({
        where: { id: appointmentId },
        select: { patientId: true },
      });
      if (appt?.patientId !== patientId) throw new BadRequestException('Appointment does not belong to this patient');
    }
    if (planId) {
      const plan = await this.prisma.treatmentPlan.findUnique({
        where: { id: planId },
        select: { patientId: true },
      });
      if (plan?.patientId !== patientId) throw new BadRequestException('Treatment plan does not belong to this patient');
    }
  }
}
