import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { createNoteSchema, createPlanSchema, idParam, updateNoteSchema, updatePlanSchema, type AuthUser } from '@physio/shared';
import type { z } from 'zod';
import { AuditRead, CurrentUser, Roles } from '../common/auth.js';
import { NotesService } from './notes.service.js';
import { PlansService } from './plans.service.js';

/** Clinical data: physiotherapists write, administrators may read. Front desk has no access. */
@Roles('THERAPIST', 'ADMIN')
@Controller('treatment-plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @AuditRead()
  @Get('patient/:id')
  list(@Param('id', { schema: idParam }) patientId: string) {
    return this.plans.listForPatient(patientId);
  }

  @AuditRead()
  @Get(':id')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.plans.get(id);
  }

  @Roles('THERAPIST')
  @Post()
  create(@Body({ schema: createPlanSchema }) body: z.output<typeof createPlanSchema>, @CurrentUser() user: AuthUser) {
    return this.plans.create(body, user);
  }

  @Roles('THERAPIST')
  @Patch(':id')
  update(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updatePlanSchema }) body: z.output<typeof updatePlanSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.plans.update(id, body, user);
  }
}

@Roles('THERAPIST', 'ADMIN')
@Controller('notes')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Roles('THERAPIST')
  @Get('unsigned')
  unsigned(@CurrentUser() user: AuthUser) {
    return this.notes.unsigned(user);
  }

  @AuditRead()
  @Get('patient/:id')
  list(@Param('id', { schema: idParam }) patientId: string) {
    return this.notes.listForPatient(patientId);
  }

  @AuditRead()
  @Get(':id')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.notes.get(id);
  }

  @Roles('THERAPIST')
  @Post()
  create(@Body({ schema: createNoteSchema }) body: z.output<typeof createNoteSchema>, @CurrentUser() user: AuthUser) {
    return this.notes.create(body, user);
  }

  @Roles('THERAPIST')
  @Patch(':id')
  update(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateNoteSchema }) body: z.output<typeof updateNoteSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.notes.update(id, body, user);
  }

  @Roles('THERAPIST')
  @Post(':id/sign')
  @HttpCode(200)
  sign(@Param('id', { schema: idParam }) id: string, @CurrentUser() user: AuthUser) {
    return this.notes.sign(id, user);
  }

  @Roles('THERAPIST')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idParam }) id: string, @CurrentUser() user: AuthUser) {
    await this.notes.remove(id, user);
  }
}
