import { Module } from '@nestjs/common';
import { ASSETS_REPOSITORY_PORT } from './application/ports/assets.repository.port';
import {
  CreateAssetUseCase,
  CreateDependencyUseCase,
  DeleteAssetUseCase,
  DeleteDependencyUseCase,
  GetAssetByIdUseCase,
  GetAssetGraphUseCase,
  ListAssetsUseCase,
  UpdateAssetUseCase,
  VerifyBackupAccessUseCase,
} from './application/use-cases/assets.use-cases';
import { DrizzleAssetsRepository } from './infrastructure/drizzle-assets.repository';
import { AssetsController } from './presentation/assets.controller';

@Module({
  controllers: [AssetsController],
  providers: [
    {
      provide: ASSETS_REPOSITORY_PORT,
      useClass: DrizzleAssetsRepository,
    },
    ListAssetsUseCase,
    CreateAssetUseCase,
    UpdateAssetUseCase,
    DeleteAssetUseCase,
    GetAssetByIdUseCase,
    GetAssetGraphUseCase,
    CreateDependencyUseCase,
    DeleteDependencyUseCase,
    VerifyBackupAccessUseCase,
  ],
  exports: [ASSETS_REPOSITORY_PORT],
})
export class AssetsModule {}
