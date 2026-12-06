import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AUTH_REPOSITORY_PORT } from './application/ports/auth.repository.port';
import { GetMeUseCase } from './application/use-cases/get-me.use-case';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import { ProfileUseCases } from './application/use-cases/profile.use-cases';
import { RefreshTokenUseCase } from './application/use-cases/refresh-token.use-case';
import {
  SetupTotpUseCase,
  VerifyTotpUseCase,
} from './application/use-cases/totp.use-cases';
import { DrizzleAuthRepository } from './infrastructure/drizzle-auth.repository';
import { AuthController } from './presentation/auth.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    {
      provide: AUTH_REPOSITORY_PORT,
      useClass: DrizzleAuthRepository,
    },
    LoginUseCase,
    RefreshTokenUseCase,
    LogoutUseCase,
    GetMeUseCase,
    ProfileUseCases,
    SetupTotpUseCase,
    VerifyTotpUseCase,
  ],
  exports: [JwtModule],
})
export class AuthModule {}
