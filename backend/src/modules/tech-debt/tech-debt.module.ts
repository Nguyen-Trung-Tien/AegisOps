import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TECH_DEBT_REPOSITORY } from './application/ports/tech-debt.repository.port';
import {
  ApprovePayoffUseCase,
  CompoundWorkspaceInterestUseCase,
  CreateTechDebtUseCase,
  GetTechDebtInterestLogsUseCase,
  ListTechDebtsUseCase,
  SubmitPayoffPrUseCase,
  WaiveTechDebtUseCase,
} from './application/use-cases/tech-debt.use-cases';
import {
  COMPOUNDING_INTEREST_QUEUE,
  CompoundingInterestWorker,
} from './infrastructure/compounding-interest.worker';
import { DrizzleTechDebtRepository } from './infrastructure/drizzle-tech-debt.repository';
import { AdminJobsController } from './presentation/admin-jobs.controller';
import { TechDebtController } from './presentation/tech-debt.controller';

@Module({
  imports: [
    BullModule.registerQueue({
      name: COMPOUNDING_INTEREST_QUEUE,
    }),
  ],
  controllers: [TechDebtController, AdminJobsController],
  providers: [
    {
      provide: TECH_DEBT_REPOSITORY,
      useClass: DrizzleTechDebtRepository,
    },
    ListTechDebtsUseCase,
    GetTechDebtInterestLogsUseCase,
    CreateTechDebtUseCase,
    SubmitPayoffPrUseCase,
    ApprovePayoffUseCase,
    WaiveTechDebtUseCase,
    CompoundWorkspaceInterestUseCase,
    CompoundingInterestWorker,
  ],
  exports: [TECH_DEBT_REPOSITORY, CompoundWorkspaceInterestUseCase],
})
export class TechDebtModule {}
