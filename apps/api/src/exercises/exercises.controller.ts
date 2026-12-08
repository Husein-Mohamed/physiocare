import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  createExerciseSchema,
  createProgramSchema,
  exerciseQuery,
  idParam,
  updateExerciseSchema,
  updateProgramSchema,
  type AuthUser,
} from '@physio/shared';
import type { z } from 'zod';
import { CurrentUser, AuditRead, Roles } from '../common/auth.js';
import { ExercisesService } from './exercises.service.js';

@Roles('THERAPIST', 'ADMIN')
@Controller('exercises')
export class ExercisesController {
  constructor(private readonly exercises: ExercisesService) {}

  @Get()
  list(@Query({ schema: exerciseQuery }) q: z.output<typeof exerciseQuery>) {
    return this.exercises.list(q);
  }

  @Get(':id')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.exercises.get(id);
  }

  @Post()
  create(
    @Body({ schema: createExerciseSchema })
    body: z.output<typeof createExerciseSchema>,
  ) {
    return this.exercises.create(body);
  }

  @Patch(':id')
  update(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateExerciseSchema })
    body: z.output<typeof updateExerciseSchema>,
  ) {
    return this.exercises.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async archive(@Param('id', { schema: idParam }) id: string) {
    await this.exercises.archive(id);
  }
}

@Roles('THERAPIST', 'ADMIN')
@Controller('programs')
export class ProgramsController {
  constructor(private readonly exercises: ExercisesService) {}

  @AuditRead()
  @Get('patient/:id')
  list(@Param('id', { schema: idParam }) patientId: string) {
    return this.exercises.programsForPatient(patientId);
  }

  @Roles('THERAPIST')
  @Post()
  create(
    @Body({ schema: createProgramSchema })
    body: z.output<typeof createProgramSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.exercises.createProgram(body, user);
  }

  @Roles('THERAPIST')
  @Patch(':id')
  update(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateProgramSchema })
    body: z.output<typeof updateProgramSchema>,
  ) {
    return this.exercises.updateProgram(id, body);
  }
}
