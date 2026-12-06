import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { type DomainError, err, ok, type Result } from '@/common/result/result';
import type { AuthUserProfile } from '../../domain/auth.types';
import {
  AUTH_REPOSITORY_PORT,
  type AuthRepositoryPort,
} from '../ports/auth.repository.port';

@Injectable()
export class GetMeUseCase {
  constructor(
    @Inject(AUTH_REPOSITORY_PORT)
    private readonly authRepo: AuthRepositoryPort,
  ) {}

  async execute(userId: string): Promise<Result<AuthUserProfile, DomainError>> {
    const user = await this.authRepo.findUserById(userId);
    if (!user) {
      return err({
        code: ERROR_CODES.AUTH_SESSION_REVOKED,
        httpStatus: HttpStatus.UNAUTHORIZED,
      });
    }

    const workspaces = await this.authRepo.listUserWorkspaces(user.id);
    return ok({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      totpEnabled: user.totpEnabled,
      workspaces,
    });
  }
}
