import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { JIT_REVIEW_CHECK_PORT } from '@/modules/change-requests/application/ports/change-requests.repository.port';
import { JIT_ACCESS_REPOSITORY } from './application/ports/jit-access.repository.port';
import {
  ActivateBreakGlassUseCase,
  HandleCrApprovedUseCase,
  HandleCrTerminatedUseCase,
  ListJitGrantsUseCase,
  PostHocReviewBreakGlassUseCase,
  RevokeJitGrantUseCase,
} from './application/use-cases/jit-access.use-cases';
import {
  DrizzleJitAccessRepository,
  JitReviewCheckAdapter,
} from './infrastructure/drizzle-jit-access.repository';
import {
  JIT_ACCESS_QUEUE,
  JitAccessWorker,
} from './infrastructure/jit-access.worker';
import { JitAccessController } from './presentation/jit-access.controller';

@Module({
  imports: [
    BullModule.registerQueue({
      name: JIT_ACCESS_QUEUE,
    }),
  ],
  controllers: [JitAccessController],
  providers: [
    {
      provide: JIT_ACCESS_REPOSITORY,
      useClass: DrizzleJitAccessRepository,
    },
    {
      provide: JIT_REVIEW_CHECK_PORT,
      useClass: JitReviewCheckAdapter,
    },
    ListJitGrantsUseCase,
    HandleCrApprovedUseCase,
    HandleCrTerminatedUseCase,
    ActivateBreakGlassUseCase,
    RevokeJitGrantUseCase,
    PostHocReviewBreakGlassUseCase,
    JitAccessWorker,
  ],
  exports: [JIT_ACCESS_REPOSITORY, JIT_REVIEW_CHECK_PORT],
})
export class JitAccessModule {}
