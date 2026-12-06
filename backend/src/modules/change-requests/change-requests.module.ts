import { Module } from '@nestjs/common';
import { JitAccessModule } from '@/modules/jit-access/jit-access.module';
import { CHANGE_REQUESTS_REPOSITORY } from './application/ports/change-requests.repository.port';
import {
  ApproveChangeRequestUseCase,
  CreateChangeRequestUseCase,
  CreateFreezeWindowUseCase,
  DeleteFreezeWindowUseCase,
  GetChangeRequestUseCase,
  ListChangeRequestsUseCase,
  ListCrAuditLogsUseCase,
  ListFreezeWindowsUseCase,
  RejectChangeRequestUseCase,
  SubmitChangeRequestUseCase,
  TransitionChangeRequestUseCase,
  UpdateFreezeWindowUseCase,
} from './application/use-cases/change-requests.use-cases';
import { DrizzleChangeRequestsRepository } from './infrastructure/drizzle-change-requests.repository';
import { ChangeRequestsController } from './presentation/change-requests.controller';
import { FreezeWindowsController } from './presentation/freeze-windows.controller';

@Module({
  imports: [JitAccessModule],
  controllers: [ChangeRequestsController, FreezeWindowsController],
  providers: [
    {
      provide: CHANGE_REQUESTS_REPOSITORY,
      useClass: DrizzleChangeRequestsRepository,
    },
    ListChangeRequestsUseCase,
    GetChangeRequestUseCase,
    CreateChangeRequestUseCase,
    SubmitChangeRequestUseCase,
    ApproveChangeRequestUseCase,
    RejectChangeRequestUseCase,
    TransitionChangeRequestUseCase,
    ListCrAuditLogsUseCase,
    ListFreezeWindowsUseCase,
    CreateFreezeWindowUseCase,
    UpdateFreezeWindowUseCase,
    DeleteFreezeWindowUseCase,
  ],
  exports: [CHANGE_REQUESTS_REPOSITORY],
})
export class ChangeRequestsModule {}
