import { Module } from '@nestjs/common';
import { INCIDENTS_REPOSITORY_PORT } from './application/ports/incidents.repository.port';
import { IncidentsUseCases } from './application/use-cases/incidents.use-cases';
import { DrizzleIncidentsRepository } from './infrastructure/drizzle-incidents.repository';
import { IncidentsController } from './presentation/incidents.controller';

@Module({
  controllers: [IncidentsController],
  providers: [
    {
      provide: INCIDENTS_REPOSITORY_PORT,
      useClass: DrizzleIncidentsRepository,
    },
    IncidentsUseCases,
  ],
})
export class IncidentsModule {}
