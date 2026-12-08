import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createUserSchema, updateUserSchema, userQuery, type AuthUser } from '@physio/shared';
import bcrypt from 'bcryptjs';
import type { z } from 'zod';
import { BCRYPT_ROUNDS } from '../auth/auth.service.js';
import { icontains, isNull, paginate } from '../common/query.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  phone: true,
  specialty: true,
  color: true,
  active: true,
  lastLoginAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  list(q: z.output<typeof userQuery>) {
    const where: Prisma.UserWhereInput = {
      ...(q.role && { role: q.role }),
      ...(q.active !== undefined && { active: q.active }),
      ...(q.search && {
        OR: [{ name: icontains(q.search) }, { email: icontains(q.search) }],
      }),
    };
    return paginate(q.page, q.pageSize, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.user.findMany({
          where,
          select: USER_SELECT,
          orderBy: { name: 'asc' },
          skip,
          take,
        }),
        this.prisma.user.count({ where }),
      ]),
    );
  }

  /** Active clinicians, for scheduling and assignment dropdowns. */
  clinicians() {
    return this.prisma.user.findMany({
      where: { active: true, role: { in: ['THERAPIST'] } },
      select: { id: true, name: true, color: true, specialty: true },
      orderBy: { name: 'asc' },
    });
  }

  async create(input: z.output<typeof createUserSchema>) {
    const { password, ...rest } = input;
    return this.prisma.user.create({
      data: {
        ...rest,
        passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      },
      select: USER_SELECT,
    });
  }

  async update(id: string, input: z.output<typeof updateUserSchema>, actor: AuthUser) {
    const target = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    const losingAdmin = target.role === 'ADMIN' && ((input.role && input.role !== 'ADMIN') || input.active === false);
    if (losingAdmin) {
      if (id === actor.id) throw new BadRequestException('You cannot remove your own administrator access');
      const admins = await this.prisma.user.count({
        where: { role: 'ADMIN', active: true },
      });
      if (admins <= 1) throw new BadRequestException('At least one active administrator is required');
    }
    const user = await this.prisma.user.update({
      where: { id },
      data: input,
      select: USER_SELECT,
    });
    if (input.active === false || (input.role && input.role !== target.role)) {
      await this.revokeSessions(id);
    }
    return user;
  }

  async resetPassword(id: string, password: string) {
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS) },
    });
    await this.revokeSessions(id);
  }

  private revokeSessions(userId: string) {
    return this.prisma.session.updateMany({
      where: { userId, ...isNull('revokedAt') },
      data: { revokedAt: new Date() },
    });
  }
}
