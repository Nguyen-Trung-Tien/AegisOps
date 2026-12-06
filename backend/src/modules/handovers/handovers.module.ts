import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { StorageModule } from '../storage/storage.module';
import { GRANT_REVOCATION_PORT } from './application/ports/grant-revocation.port';
import { HANDOVERS_REPOSITORY_PORT } from './application/ports/handovers.repository.port';
import {
  AttachHandoverEvidenceUseCase,
  ConfirmHandoverReceiverUseCase,
  CreateHandoverUseCase,
  GetHandoverByIdUseCase,
  ListHandoversUseCase,
  SignOffHandoverUseCase,
} from './application/use-cases/handovers.use-cases';
import { DrizzleHandoversRepository } from './infrastructure/drizzle-handovers.repository';
import { NoopGrantRevocationAdapter } from './infrastructure/noop-grant-revocation.adapter';
import { HandoversController } from './presentation/handovers.controller';

@Module({
  imports: [AssetsModule, StorageModule],
  controllers: [HandoversController],
  providers: [
    {
      provide: GRANT_REVOCATION_PORT,
      useClass: NoopGrantRevocationAdapter,
    },
    {
      provide: HANDOVERS_REPOSITORY_PORT,
      useClass: DrizzleHandoversRepository,
    },
    ListHandoversUseCase,
    GetHandoverByIdUseCase,
    CreateHandoverUseCase,
    AttachHandoverEvidenceUseCase,
    ConfirmHandoverReceiverUseCase,
    SignOffHandoverUseCase,
  ],
})
export class HandoversModule {}
