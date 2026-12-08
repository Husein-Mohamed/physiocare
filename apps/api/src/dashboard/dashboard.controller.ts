import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { paginationQuery, round2, type AuthUser, type DashboardSummary } from '@physio/shared';
import { z } from 'zod';
import { CurrentUser, Public, Roles } from '../common/auth.js';
import { isNull, paginate, USER_SUMMARY } from '../common/query.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY = 24 * 60 * 60 * 1000;

/** The browser's `Date#getTimezoneOffset()`, so "today" means the clinic's today, not the server's. */
const summaryQuery = z.object({
  tzOffset: z.coerce.number().int().min(-840).max(840).default(0),
});

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(user: AuthUser, tzOffset: number): Promise<DashboardSummary> {
    const now = new Date();
    // Local midnight expressed in UTC.
    const local = new Date(now.getTime() - tzOffset * 60_000);
    const todayStart = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + tzOffset * 60_000);
    const todayEnd = new Date(todayStart.getTime() + DAY);
    const monthStart = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) + tzOffset * 60_000);
    const weekEnd = new Date(todayStart.getTime() + 7 * DAY);

    const mine = user.role === 'THERAPIST' ? { therapistId: user.id } : {};
    const canBill = user.role !== 'THERAPIST';

    const [todayAppts, activePatients, newPatients, monthByStatus, weekAppts, unsignedNotes, billing] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { ...mine, startsAt: { gte: todayStart, lt: todayEnd } },
        include: {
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
        },
        orderBy: { startsAt: 'asc' },
      }),
      this.prisma.patient.count({ where: { status: 'ACTIVE' } }),
      this.prisma.patient.count({ where: { createdAt: { gte: monthStart } } }),
      this.prisma.appointment.groupBy({
        by: ['status'],
        where: { ...mine, startsAt: { gte: monthStart, lt: now } },
        _count: { _all: true },
      }),
      this.prisma.appointment.findMany({
        where: {
          ...mine,
          startsAt: { gte: todayStart, lt: weekEnd },
          status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        },
        select: { startsAt: true, status: true },
      }),
      user.role === 'THERAPIST'
        ? this.prisma.clinicalNote.count({
            where: { therapistId: user.id, ...isNull('signedAt') },
          })
        : 0,
      canBill ? this.billing(monthStart, todayStart) : null,
    ]);

    const count = (s: string) => monthByStatus.find((g) => g.status === s)?._count._all ?? 0;
    const completed = count('COMPLETED');
    const noShow = count('NO_SHOW');
    const attendedOrMissed = completed + noShow;

    const week = Array.from({ length: 7 }, (_, i) => {
      const start = todayStart.getTime() + i * DAY;
      return {
        date: new Date(start).toISOString(),
        count: weekAppts.filter((a) => a.startsAt.getTime() >= start && a.startsAt.getTime() < start + DAY).length,
      };
    });

    const tomorrowStart = todayStart.getTime() + DAY;
    const tomorrowAppts = weekAppts.filter((a) => a.startsAt.getTime() >= tomorrowStart && a.startsAt.getTime() < tomorrowStart + DAY);

    const appointments = todayAppts.map(({ clinicalNotes, ...a }) => ({
      ...a,
      hasNote: clinicalNotes.length > 0,
    }));
    const active = appointments.filter((a) => a.status !== 'CANCELLED' && a.status !== 'NO_SHOW');

    return {
      today: {
        total: active.length,
        completed: active.filter((a) => a.status === 'COMPLETED').length,
        checkedIn: active.filter((a) => a.status === 'CHECKED_IN').length,
        remaining: active.filter((a) => a.status === 'SCHEDULED' || a.status === 'CONFIRMED').length,
        appointments: appointments as unknown as DashboardSummary['today']['appointments'],
      },
      patients: { active: activePatients, newThisMonth: newPatients },
      month: {
        completed,
        cancelled: count('CANCELLED'),
        noShow,
        noShowRate: attendedOrMissed ? round2(noShow / attendedOrMissed) : null,
      },
      billing,
      tomorrow: {
        total: tomorrowAppts.length,
        unconfirmed: tomorrowAppts.filter((a) => a.status === 'SCHEDULED').length,
      },
      week,
      unsignedNotes,
    };
  }

  private async billing(monthStart: Date, todayStart: Date) {
    const [paidThisMonth, open] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { payments: { some: { paidAt: { gte: monthStart } } } },
        select: { payments: true },
      }),
      this.prisma.invoice.findMany({
        where: { status: { in: ['ISSUED', 'PARTIALLY_PAID'] } },
        select: { total: true, amountPaid: true, dueDate: true },
      }),
    ]);
    const collected = paidThisMonth
      .flatMap((i) => i.payments)
      .filter((p) => p.paidAt >= monthStart)
      .reduce((s, p) => s + p.amount, 0);
    return {
      collectedThisMonth: round2(collected),
      outstanding: round2(open.reduce((s, i) => s + i.total - i.amountPaid, 0)),
      overdueCount: open.filter((i) => i.dueDate < todayStart).length,
    };
  }
}

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  summary(@CurrentUser() user: AuthUser, @Query({ schema: summaryQuery }) q: z.output<typeof summaryQuery>) {
    return this.dashboard.summary(user, q.tzOffset);
  }
}

const auditQuery = paginationQuery.extend({
  entity: z.string().trim().max(50).optional(),
});

@Roles('ADMIN')
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list(@Query({ schema: auditQuery }) q: z.output<typeof auditQuery>) {
    const where = q.entity ? { entity: q.entity } : {};
    return paginate(q.page, q.pageSize, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        this.prisma.auditLog.count({ where }),
      ]),
    );
  }
}

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check() {
    await this.prisma.$runCommandRaw({ ping: 1 });
    return { status: 'ok', time: new Date().toISOString() };
  }
}
