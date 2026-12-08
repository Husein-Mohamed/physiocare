import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { createUserSchema, idParam, resetPasswordSchema, updateUserSchema, userQuery, type AuthUser } from '@physio/shared';
import type { z } from 'zod';
import { CurrentUser, Roles } from '../common/auth.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('clinicians')
  clinicians() {
    return this.users.clinicians();
  }

  @Roles('ADMIN')
  @Get()
  list(@Query({ schema: userQuery }) q: z.output<typeof userQuery>) {
    return this.users.list(q);
  }

  @Roles('ADMIN')
  @Post()
  create(@Body({ schema: createUserSchema }) body: z.output<typeof createUserSchema>) {
    return this.users.create(body);
  }

  @Roles('ADMIN')
  @Patch(':id')
  update(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateUserSchema }) body: z.output<typeof updateUserSchema>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.users.update(id, body, actor);
  }

  @Roles('ADMIN')
  @Post(':id/reset-password')
  @HttpCode(204)
  async resetPassword(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: resetPasswordSchema })
    body: z.output<typeof resetPasswordSchema>,
  ) {
    await this.users.resetPassword(id, body.password);
  }
}
