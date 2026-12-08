import { BadRequestException, Body, Controller, Get, HttpCode, Injectable, Param, Post, Put, Query } from '@nestjs/common';
import {
  clinicSettingsSchema,
  idParam,
  reportQuery,
  round2,
  type ClinicSettings,
  type PatientProgressReport,
  type ReportsSummary,
} from '@physio/shared';
import type { z } from 'zod';
import { AuditRead, Roles } from '../common/auth.js';
import { USER_SUMMARY } from '../common/query.js';
import { PlansService } from '../clinical/plans.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const SETTINGS_ID = 'clinic';
const DEFAULT_SETTINGS = {
  name: 'PhysioCare Clinic',
  phone: null,
  email: null,
  address: null,
  taxId: null,
  currency: 'USD',
  sessionFee: 85,
  taxRate: 0,
  paymentTermsDays: 14,
  defaultDurationMin: 45,
  invoiceFooter: null,
} satisfies ClinicSettings;

/* ── Clinic settings ───────────────────────────────────────────────────── */

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<ClinicSettings> {
    const row = await this.prisma.clinicSettings.findUnique({
      where: { id: SETTINGS_ID },
    });
    if (!row) return DEFAULT_SETTINGS;
    const { id: _id, updatedAt: _u, ...settings } = row;
    return settings;
  }

  async update(input: z.output<typeof clinicSettingsSchema>): Promise<ClinicSettings> {
    // PUT replaces the whole document, so an optional field left out is cleared.
    const fields = {
      ...input,
      phone: input.phone ?? null,
      email: input.email ?? null,
      address: input.address ?? null,
      taxId: input.taxId ?? null,
      invoiceFooter: input.invoiceFooter ?? null,
    };
    await this.prisma.clinicSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...fields },
      update: fields,
    });
    return this.get();
  }
}

/** Every signed-in role reads the settings (invoices, booking defaults); only administrators change them. */
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  @Roles('ADMIN')
  @Put()
  update(
    @Body({ schema: clinicSettingsSchema })
    body: z.output<typeof clinicSettingsSchema>,
  ) {
    return this.settings.update(body);
  }
}

/* ── Practice reports ──────────────────────────────────────────────────── */

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary({ months: count, tzOffset }: z.output<typeof reportQuery>): Promise<ReportsSummary> {
    const now = new Date();
    const local = new Date(now.getTime() - tzOffset * 60_000);
    // First instant of each local calendar month, oldest first, plus the start of next month as the end bound.
    const bounds = Array.from(
      { length: count + 1 },
      (_, i) => new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - (count - 1) + i, 1) + tzOffset * 60_000),
    );
    const from = bounds[0];
    const bucket = (d: Date) => {
      for (let i = count - 1; i >= 0; i--) if (d >= bounds[i]) return d < bounds[i + 1] ? i : -1;
      return -1;
    };

    const [appointments, invoices, paid, patients, therapists] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { startsAt: { gte: from, lt: now } },
        select: {
          startsAt: true,
          status: true,
          type: true,
          therapistId: true,
          patientId: true,
        },
      }),
      this.prisma.invoice.findMany({
        where: { issueDate: { gte: from }, status: { not: 'VOID' } },
        select: { issueDate: true, total: true },
      }),
      this.prisma.invoice.findMany({
        where: {
          status: { not: 'VOID' },
          payments: { some: { paidAt: { gte: from } } },
        },
        select: { payments: { select: { amount: true, paidAt: true } } },
      }),
      this.prisma.patient.findMany({
        where: { createdAt: { gte: from } },
        select: { createdAt: true },
      }),
      this.prisma.user.findMany({
        where: { role: 'THERAPIST' },
        select: { ...USER_SUMMARY, active: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const months = bounds.slice(0, count).map((m) => ({
      month: m.toISOString(),
      collected: 0,
      invoiced: 0,
      completed: 0,
      cancelled: 0,
      noShow: 0,
      newPatients: 0,
    }));

    for (const a of appointments) {
      const row = months[bucket(a.startsAt)];
      if (!row) continue;
      if (a.status === 'COMPLETED') row.completed++;
      else if (a.status === 'CANCELLED') row.cancelled++;
      else if (a.status === 'NO_SHOW') row.noShow++;
    }
    for (const i of invoices) {
      const row = months[bucket(i.issueDate)];
      if (row) row.invoiced += i.total;
    }
    for (const p of paid.flatMap((i) => i.payments)) {
      const row = months[bucket(p.paidAt)];
      if (row) row.collected += p.amount;
    }
    for (const p of patients) {
      const row = months[bucket(p.createdAt)];
      if (row) row.newPatients++;
    }
    for (const m of months) {
      m.collected = round2(m.collected);
      m.invoiced = round2(m.invoiced);
    }

    const completed = appointments.filter((a) => a.status === 'COMPLETED');
    const clinicians = therapists
      .map((t) => {
        const mine = appointments.filter((a) => a.therapistId === t.id);
        const done = mine.filter((a) => a.status === 'COMPLETED');
        return {
          id: t.id,
          name: t.name,
          color: t.color,
          active: t.active,
          completed: done.length,
          noShow: mine.filter((a) => a.status === 'NO_SHOW').length,
          patients: new Set(done.map((a) => a.patientId)).size,
        };
      })
      // Former staff only appear when they saw patients in the period.
      .filter((c) => c.active || c.completed > 0)
      .map(({ active: _a, ...c }) => c)
      .sort((a, b) => b.completed - a.completed);

    const byType = new Map<string, number>();
    for (const a of completed) byType.set(a.type, (byType.get(a.type) ?? 0) + 1);

    const noShow = appointments.filter((a) => a.status === 'NO_SHOW').length;
    const seen = new Set(completed.map((a) => a.patientId)).size;
    return {
      months,
      clinicians,
      appointmentTypes: [...byType].map(([type, n]) => ({ type, count: n })).sort((a, b) => b.count - a.count),
      totals: {
        collected: round2(months.reduce((s, m) => s + m.collected, 0)),
        completed: completed.length,
        newPatients: patients.length,
        noShowRate: completed.length + noShow ? round2(noShow / (completed.length + noShow)) : null,
        avgVisitsPerPatient: seen ? Math.round((completed.length / seen) * 10) / 10 : null,
      },
    };
  }
}

@Roles('ADMIN')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  summary(@Query({ schema: reportQuery }) q: z.output<typeof reportQuery>) {
    return this.reports.summary(q);
  }
}

/* ── Patient progress report & discharge ───────────────────────────────── */

@Injectable()
export class PatientCareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: PlansService,
  ) {}

  async progressReport(patientId: string): Promise<PatientProgressReport> {
    const [patient, plans, visits, notes, programs] = await Promise.all([
      this.prisma.patient.findUniqueOrThrow({
        where: { id: patientId },
        include: { primaryTherapist: { select: USER_SUMMARY } },
      }),
      this.plans.listForPatient(patientId),
      this.prisma.appointment.findMany({
        where: { patientId, startsAt: { lt: new Date() } },
        select: { status: true, startsAt: true },
        orderBy: { startsAt: 'asc' },
      }),
      // Drafts can still change, so only signed notes count towards the report.
      this.prisma.clinicalNote.findMany({
        where: { patientId, signedAt: { not: null } },
        select: {
          sessionDate: true,
          painLevel: true,
          measurements: true,
          assessment: true,
        },
        orderBy: { sessionDate: 'asc' },
      }),
      this.prisma.exerciseProgram.findMany({
        where: { patientId },
        select: { title: true, active: true, items: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const done = visits.filter((v) => v.status === 'COMPLETED');
    const painPoints = notes.filter((n) => n.painLevel != null).map((n) => ({ date: n.sessionDate.toISOString(), value: n.painLevel! }));

    const measurements = new Map<string, PatientProgressReport['measurements'][number]>();
    for (const n of notes) {
      for (const m of n.measurements) {
        const key = `${m.name.toLowerCase()}|${m.unit}`;
        const date = n.sessionDate.toISOString();
        const seen = measurements.get(key);
        if (seen) Object.assign(seen, { last: m.value, lastDate: date });
        else
          measurements.set(key, {
            name: m.name,
            unit: m.unit,
            first: m.value,
            last: m.value,
            firstDate: date,
            lastDate: date,
          });
      }
    }

    return {
      patient: patient as unknown as PatientProgressReport['patient'],
      plans: plans as unknown as PatientProgressReport['plans'],
      visits: {
        completed: done.length,
        cancelled: visits.filter((v) => v.status === 'CANCELLED').length,
        noShow: visits.filter((v) => v.status === 'NO_SHOW').length,
        first: done[0]?.startsAt.toISOString() ?? null,
        last: done.at(-1)?.startsAt.toISOString() ?? null,
      },
      pain: {
        first: painPoints[0]?.value ?? null,
        last: painPoints.at(-1)?.value ?? null,
        best: painPoints.length ? Math.min(...painPoints.map((p) => p.value)) : null,
        points: painPoints,
      },
      measurements: [...measurements.values()],
      programs: programs.map((p) => ({
        title: p.title,
        active: p.active,
        items: p.items.length,
      })),
      latestAssessment: notes.findLast((n) => n.assessment.trim())?.assessment ?? null,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Discharges a patient: closes their open treatment plans, deactivates home programmes and
   * cancels future bookings, all in one transaction.
   */
  async discharge(patientId: string) {
    const patient = await this.prisma.patient.findUniqueOrThrow({
      where: { id: patientId },
      select: { status: true },
    });
    if (patient.status === 'DISCHARGED') throw new BadRequestException('This patient is already discharged');
    const now = new Date();
    const [, plans, programs, appointments] = await this.prisma.$transaction([
      this.prisma.patient.update({
        where: { id: patientId },
        data: { status: 'DISCHARGED' },
      }),
      this.prisma.treatmentPlan.updateMany({
        where: { patientId, status: { in: ['ACTIVE', 'ON_HOLD'] } },
        data: { status: 'COMPLETED', endDate: now },
      }),
      this.prisma.exerciseProgram.updateMany({
        where: { patientId, active: true },
        data: { active: false },
      }),
      this.prisma.appointment.updateMany({
        where: {
          patientId,
          startsAt: { gt: now },
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
        },
        data: { status: 'CANCELLED', cancellationReason: 'Patient discharged' },
      }),
    ]);
    return {
      plansClosed: plans.count,
      programsEnded: programs.count,
      appointmentsCancelled: appointments.count,
    };
  }
}

@Roles('THERAPIST', 'ADMIN')
@Controller('patients')
export class PatientCareController {
  constructor(private readonly care: PatientCareService) {}

  @AuditRead()
  @Get(':id/progress-report')
  progressReport(@Param('id', { schema: idParam }) id: string) {
    return this.care.progressReport(id);
  }

  @Post(':id/discharge')
  @HttpCode(200)
  discharge(@Param('id', { schema: idParam }) id: string) {
    return this.care.discharge(id);
  }
}
