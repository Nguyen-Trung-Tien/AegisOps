import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { decryptSecret, encryptSecret } from '@/common/crypto/aes-gcm';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import {
  AUTH_REPOSITORY_PORT,
  type AuthRepositoryPort,
} from '../ports/auth.repository.port';

@Injectable()
export class SetupTotpUseCase {
  constructor(
    @Inject(AUTH_REPOSITORY_PORT)
    private readonly authRepo: AuthRepositoryPort,
    private readonly configService: ConfigService,
  ) {}

  async execute(userId: string): Promise<{
    secret: string;
    otpauthUrl: string;
  }> {
    const user = await this.authRepo.getUserTotp(userId);
    if (!user) {
      throw new DomainException({
        httpStatus: 404,
        code: ERROR_CODES.NOT_FOUND,
        params: { userId },
      });
    }

    const secret = generateSecret();
    const encryptionKey = this.configService.getOrThrow<string>('ENCRYPTION_KEY');
    const encrypted = encryptSecret(secret, encryptionKey);
    await this.authRepo.saveTotpSecret(userId, encrypted);

    const otpauthUrl = generateURI({
      issuer: 'AegisOps',
      label: user.email,
      secret,
    });

    return { secret, otpauthUrl };
  }
}

@Injectable()
export class VerifyTotpUseCase {
  constructor(
    @Inject(AUTH_REPOSITORY_PORT)
    private readonly authRepo: AuthRepositoryPort,
    private readonly configService: ConfigService,
  ) {}

  async execute(
    userId: string,
    totpCode: string,
  ): Promise<{ totpEnabled: boolean }> {
    const user = await this.authRepo.getUserTotp(userId);
    if (!user || !user.totpSecretEncrypted) {
      throw new DomainException({
        httpStatus: 403,
        code: ERROR_CODES.JIT_TOTP_INVALID,
      });
    }

    const encryptionKey = this.configService.getOrThrow<string>('ENCRYPTION_KEY');
    const secret = decryptSecret(user.totpSecretEncrypted, encryptionKey);
    const result = verifySync({ secret, token: totpCode });
    if (!result.valid) {
      throw new DomainException({
        httpStatus: 403,
        code: ERROR_CODES.JIT_TOTP_INVALID,
      });
    }

    await this.authRepo.enableTotp(userId);
    return { totpEnabled: true };
  }
}
