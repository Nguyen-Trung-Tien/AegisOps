import { Inject, Injectable } from '@nestjs/common';
import {
  AUTH_REPOSITORY_PORT,
  type AuthRepositoryPort,
} from '../ports/auth.repository.port';

export interface LogoutCommand {
  readonly userId: string;
  readonly sessionId: string;
  readonly requestId: string;
}

@Injectable()
export class LogoutUseCase {
  constructor(
    @Inject(AUTH_REPOSITORY_PORT)
    private readonly authRepo: AuthRepositoryPort,
  ) {}

  async execute(command: LogoutCommand): Promise<void> {
    await this.authRepo.revokeSession(command.sessionId);

    const workspaces = await this.authRepo.listUserWorkspaces(command.userId);
    const primaryWorkspace = workspaces[0];
    if (primaryWorkspace) {
      await this.authRepo.writeAuthAuditLog({
        workspaceId: primaryWorkspace.workspaceId,
        actorId: command.userId,
        entityId: command.sessionId,
        action: 'AUTH_LOGOUT',
        afterState: { sessionId: command.sessionId },
        requestId: command.requestId,
      });
    }
  }
}
