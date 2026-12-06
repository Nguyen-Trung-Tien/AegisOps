import { Module } from '@nestjs/common';
import { DASHBOARD_REPOSITORY } from './application/ports/dashboard.repository.port';
import { GetDashboardSummaryUseCase } from './application/use-cases/get-dashboard-summary.use-case';
import { DrizzleDashboardRepository } from './infrastructure/drizzle-dashboard.repository';
import { DashboardController } from './presentation/dashboard.controller';

@Module({
  controllers: [DashboardController],
  providers: [
    GetDashboardSummaryUseCase,
    {
      provide: DASHBOARD_REPOSITORY,
      useClass: DrizzleDashboardRepository,
    },
  ],
})
export class DashboardModule {}
