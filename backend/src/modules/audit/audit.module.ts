import { Module } from '@nestjs/common';
import { AUDIT_REPOSITORY } from './application/ports/audit.repository.port';
import { ListAuditLogsUseCase } from './application/use-cases/list-audit-logs.use-case';
import { DrizzleAuditRepository } from './infrastructure/drizzle-audit.repository';
import { AuditController } from './presentation/audit.controller';

@Module({
  controllers: [AuditController],
  providers: [
    ListAuditLogsUseCase,
    {
      provide: AUDIT_REPOSITORY,
      useClass: DrizzleAuditRepository,
    },
  ],
})
export class AuditModule {}
