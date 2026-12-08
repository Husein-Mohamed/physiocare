import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  appointmentQuery,
  appointmentStatusSchema,
  createAppointmentSchema,
  createAppointmentSeriesSchema,
  idParam,
  patientHistoryQuery,
  updateAppointmentSchema,
  type AuthUser,
} from '@physio/shared';
import type { z } from 'zod';
import { CurrentUser } from '../common/auth.js';
import { AppointmentsService } from './appointments.service.js';

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  /** Calendar range query. */
  @Get()
  list(@Query({ schema: appointmentQuery }) q: z.output<typeof appointmentQuery>) {
    return this.appointments.list(q);
  }

  /** A patient's full appointment history, newest first. */
  @Get('history')
  history(
    @Query({ schema: patientHistoryQuery })
    q: z.output<typeof patientHistoryQuery>,
  ) {
    return this.appointments.history(q);
  }

  @Get(':id')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.appointments.get(id);
  }

  @Post()
  create(
    @Body({ schema: createAppointmentSchema })
    body: z.output<typeof createAppointmentSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.appointments.create(body, user);
  }

  /** Repeat bookings: books every slot that is free and reports the ones that clash. */
  @Post('series')
  createSeries(
    @Body({ schema: createAppointmentSeriesSchema })
    body: z.output<typeof createAppointmentSeriesSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.appointments.createSeries(body, user);
  }

  @Patch(':id')
  update(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateAppointmentSchema })
    body: z.output<typeof updateAppointmentSchema>,
  ) {
    return this.appointments.update(id, body);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: appointmentStatusSchema })
    body: z.output<typeof appointmentStatusSchema>,
  ) {
    return this.appointments.updateStatus(id, body);
  }
}
