import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppointmentsController } from './appointments/appointments.controller.js';
import { AppointmentsService } from './appointments/appointments.service.js';
import { AuthModule } from './auth/auth.module.js';
import {
  PatientCareController,
  PatientCareService,
  ReportsController,
  ReportsService,
  SettingsController,
  SettingsService,
} from './clinic/clinic.controller.js';
import { NotesController, PlansController } from './clinical/clinical.controller.js';
import { NotesService } from './clinical/notes.service.js';
import { PlansService } from './clinical/plans.service.js';
import { AuditInterceptor } from './common/audit.interceptor.js';
import { AuthGuard, RolesGuard } from './common/auth.js';
import { PrismaExceptionFilter } from './common/prisma-exception.filter.js';
import { ClientThrottlerGuard } from './common/throttler.guard.js';
import { validateEnv, type Env } from './config/env.js';
import { AuditController, DashboardController, DashboardService, HealthController } from './dashboard/dashboard.controller.js';
import { ExercisesController, ProgramsController } from './exercises/exercises.controller.js';
import { ExercisesService } from './exercises/exercises.service.js';
import { InvoicesController } from './invoices/invoices.controller.js';
import { InvoicesService } from './invoices/invoices.service.js';
import { PatientsController } from './patients/patients.controller.js';
import { PatientsService } from './patients/patients.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersController } from './users/users.controller.js';
import { UsersService } from './users/users.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Tests get their settings from the test runner only; they must never pick up a real .env.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnv,
    }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: {
          algorithm: 'HS256',
          issuer: 'physiocare-api',
          audience: 'physiocare-web',
          expiresIn: config.get('ACCESS_TTL_MINUTES', { infer: true }) * 60,
        },
        // Only accept what we sign: no algorithm switching, no tokens minted for another service.
        verifyOptions: { algorithms: ['HS256'], issuer: 'physiocare-api', audience: 'physiocare-web' },
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 600 }]),
    PrismaModule,
    AuthModule,
  ],
  controllers: [
    UsersController,
    PatientCareController,
    PatientsController,
    AppointmentsController,
    SettingsController,
    ReportsController,
    PlansController,
    NotesController,
    ExercisesController,
    ProgramsController,
    InvoicesController,
    DashboardController,
    AuditController,
    HealthController,
  ],
  providers: [
    UsersService,
    PatientsService,
    AppointmentsService,
    PlansService,
    NotesService,
    ExercisesService,
    InvoicesService,
    DashboardService,
    SettingsService,
    ReportsService,
    PatientCareService,
    // Order matters: rate-limit, then authenticate, then authorise.
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_FILTER, useClass: PrismaExceptionFilter },
  ],
})
export class AppModule {}
