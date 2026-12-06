import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AUTH_REPOSITORY_PORT } from './application/ports/auth.repository.port';
import { GetMeUseCase } from './application/use-cases/get-me.use-case';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import { RefreshTokenUseCase } from './application/use-cases/refresh-token.use-case';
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
  ],
  exports: [JwtModule],
})
export class AuthModule {}
