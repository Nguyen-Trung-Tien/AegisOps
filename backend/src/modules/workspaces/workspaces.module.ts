import { Module } from '@nestjs/common';
import { WORKSPACES_REPOSITORY_PORT } from './application/ports/workspaces.repository.port';
import {
  ListWorkspaceMembersUseCase,
  ListWorkspacesUseCase,
} from './application/use-cases/workspaces.use-cases';
import { DrizzleWorkspacesRepository } from './infrastructure/drizzle-workspaces.repository';
import { WorkspacesController } from './presentation/workspaces.controller';

@Module({
  controllers: [WorkspacesController],
  providers: [
    {
      provide: WORKSPACES_REPOSITORY_PORT,
      useClass: DrizzleWorkspacesRepository,
    },
    ListWorkspacesUseCase,
    ListWorkspaceMembersUseCase,
  ],
})
export class WorkspacesModule {}
