import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { createInvoiceSchema, idParam, invoiceQuery, paymentSchema, voidInvoiceSchema, type AuthUser } from '@physio/shared';
import type { z } from 'zod';
import { CurrentUser, Roles } from '../common/auth.js';
import { InvoicesService } from './invoices.service.js';

@Roles('ADMIN', 'RECEPTIONIST')
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  list(@Query({ schema: invoiceQuery }) q: z.output<typeof invoiceQuery>) {
    return this.invoices.list(q);
  }

  @Get('unbilled/:patientId')
  unbilled(@Param('patientId', { schema: idParam }) patientId: string) {
    return this.invoices.unbilled(patientId);
  }

  @Get(':id')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.invoices.get(id);
  }

  @Post()
  create(
    @Body({ schema: createInvoiceSchema })
    body: z.output<typeof createInvoiceSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invoices.create(body, user);
  }

  @Post(':id/payments')
  @HttpCode(200)
  addPayment(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: paymentSchema }) body: z.output<typeof paymentSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invoices.addPayment(id, body, user);
  }

  @Post(':id/void')
  @HttpCode(200)
  void(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: voidInvoiceSchema })
    body: z.output<typeof voidInvoiceSchema>,
  ) {
    return this.invoices.void(id, body.reason);
  }
}
