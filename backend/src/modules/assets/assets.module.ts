import { Module } from '@nestjs/common';
import { ASSETS_REPOSITORY_PORT } from './application/ports/assets.repository.port';
import {
  CreateAssetUseCase,
  CreateDependencyUseCase,
  DeleteAssetUseCase,
  DeleteDependencyUseCase,
  GetAssetGraphUseCase,
  ListAssetsUseCase,
  UpdateAssetUseCase,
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
    GetAssetGraphUseCase,
    CreateDependencyUseCase,
    DeleteDependencyUseCase,
  ],
  exports: [ASSETS_REPOSITORY_PORT],
})
export class AssetsModule {}
