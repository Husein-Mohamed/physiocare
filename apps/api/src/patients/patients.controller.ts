import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { createPatientSchema, idParam, patientQuery, updatePatientSchema } from '@physio/shared';
import type { z } from 'zod';
import { AuditRead } from '../common/auth.js';
import { PatientsService } from './patients.service.js';

/**
 * Patient records are never hard-deleted (clinical record retention);
 * set status to INACTIVE or DISCHARGED instead.
 */
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  list(@Query({ schema: patientQuery }) q: z.output<typeof patientQuery>) {
    return this.patients.list(q);
  }

  @AuditRead()
  @Get(':id')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.patients.get(id);
  }

  @Post()
  create(
    @Body({ schema: createPatientSchema })
    body: z.output<typeof createPatientSchema>,
  ) {
    return this.patients.create(body);
  }

  @Patch(':id')
  update(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updatePatientSchema })
    body: z.output<typeof updatePatientSchema>,
  ) {
    return this.patients.update(id, body);
  }
}
