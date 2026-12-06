import { Module } from '@nestjs/common';
import { STORAGE_PORT } from './application/ports/storage.port';
import { S3StorageService } from './infrastructure/s3-storage.service';
import { StorageController } from './presentation/storage.controller';

@Module({
  controllers: [StorageController],
  providers: [
    {
      provide: STORAGE_PORT,
      useClass: S3StorageService,
    },
  ],
  exports: [STORAGE_PORT],
})
export class StorageModule {}
