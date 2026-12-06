import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  type AuthenticatedUser,
  CurrentUser,
  Public,
  type RequestWithAuth,
} from '@/common/decorators/auth.decorators';
import { DomainException } from '@/common/result/result';
import { GetMeUseCase } from '../application/use-cases/get-me.use-case';
import { LoginUseCase } from '../application/use-cases/login.use-case';
import { LogoutUseCase } from '../application/use-cases/logout.use-case';
import { RefreshTokenUseCase } from '../application/use-cases/refresh-token.use-case';
import {
  SetupTotpUseCase,
  VerifyTotpUseCase,
} from '../application/use-cases/totp.use-cases';
import type { AuthUserProfile } from '../domain/auth.types';
import {
  DevSwitchDto,
  LoginDto,
  LoginResponseDto,
  LogoutResponseDto,
  MeResponseDto,
  RefreshResponseDto,
  TotpSetupResponseDto,
  TotpVerifyDto,
  TotpVerifyResponseDto,
} from './auth.dto';

const REFRESH_COOKIE_NAME = 'aegisops_refresh_token';

function serializeProfile(profile: AuthUserProfile) {
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.fullName,
    totpEnabled: profile.totpEnabled,
    workspaces: profile.workspaces.map((ws) => ({
      workspaceId: ws.workspaceId,
      workspaceSlug: ws.workspaceSlug,
      workspaceName: ws.workspaceName,
      role: ws.role,
      trustScore: ws.trustScore,
      overrideBlockedUntil: ws.overrideBlockedUntil
        ? ws.overrideBlockedUntil.toISOString()
        : null,
    })),
  };
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshTokenUseCase: RefreshTokenUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly getMeUseCase: GetMeUseCase,
    private readonly setupTotpUseCase: SetupTotpUseCase,
    private readonly verifyTotpUseCase: VerifyTotpUseCase,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate with email & password (Argon2id)' })
  @ApiResponse({ status: 200, type: LoginResponseDto })
  @ApiResponse({ status: 401, description: 'AUTH_INVALID_CREDENTIALS' })
  async login(
    @Body() body: LoginDto,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const requestId =
      typeof req.id === 'string'
        ? req.id
        : (req.headers['x-request-id'] as string | undefined) ?? 'unknown';

    const result = await this.loginUseCase.execute({
      email: body.email,
      password: body.password,
      userAgent: req.headers['user-agent'] ?? null,
      ipAddress: req.ip ?? null,
      requestId,
    });

    if (!result.ok) {
      throw new DomainException(result.error);
    }

    this.setRefreshCookie(
      res,
      result.value.refreshToken,
      result.value.refreshExpiresAt,
    );

    return {
      accessToken: result.value.accessToken,
      user: serializeProfile(result.value.user),
    };
  }

  @Public()
  @Post('dev-switch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Development-only quick role switcher for seeded accounts',
  })
  @ApiResponse({ status: 200, type: LoginResponseDto })
  @ApiResponse({ status: 403, description: 'AUTH_FORBIDDEN' })
  async devSwitch(
    @Body() body: DevSwitchDto,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (this.configService.get<string>('NODE_ENV') !== 'development') {
      throw new DomainException({
        code: 'AUTH_FORBIDDEN_ROLE',
        httpStatus: HttpStatus.FORBIDDEN,
      });
    }

    const requestId =
      typeof req.id === 'string'
        ? req.id
        : (req.headers['x-request-id'] as string | undefined) ?? 'unknown';

    const result = await this.loginUseCase.executeDevSwitch({
      email: body.email,
      userAgent: req.headers['user-agent'] ?? null,
      ipAddress: req.ip ?? null,
      requestId,
    });

    if (!result.ok) {
      throw new DomainException(result.error);
    }

    this.setRefreshCookie(
      res,
      result.value.refreshToken,
      result.value.refreshExpiresAt,
    );

    return {
      accessToken: result.value.accessToken,
      user: serializeProfile(result.value.user),
    };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate HttpOnly refresh token cookie' })
  @ApiResponse({ status: 200, type: RefreshResponseDto })
  @ApiResponse({ status: 401, description: 'AUTH_SESSION_REVOKED' })
  async refresh(
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawCookie = (
      req.cookies as Record<string, string | undefined> | undefined
    )?.[REFRESH_COOKIE_NAME];

    const result = await this.refreshTokenUseCase.execute(rawCookie);
    if (!result.ok) {
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
      throw new DomainException(result.error);
    }

    this.setRefreshCookie(
      res,
      result.value.refreshToken,
      result.value.refreshExpiresAt,
    );

    return {
      accessToken: result.value.accessToken,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke current session and clear refresh cookie' })
  @ApiResponse({ status: 200, type: LogoutResponseDto })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const requestId =
      typeof req.id === 'string'
        ? req.id
        : (req.headers['x-request-id'] as string | undefined) ?? 'unknown';

    await this.logoutUseCase.execute({
      userId: user.userId,
      sessionId: user.sessionId,
      requestId,
    });

    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
    return { loggedOut: true };
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile and workspaces' })
  @ApiResponse({ status: 200, type: MeResponseDto })
  async me(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.getMeUseCase.execute(user.userId);
    if (!result.ok) {
      throw new DomainException(result.error);
    }
    return serializeProfile(result.value);
  }

  @Post('totp/setup')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate TOTP 2FA secret and otpauth URI' })
  @ApiResponse({ status: 200, type: TotpSetupResponseDto })
  async setupTotp(@CurrentUser() user: AuthenticatedUser) {
    return this.setupTotpUseCase.execute(user.userId);
  }

  @Post('totp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify TOTP 6-digit code and enable 2FA' })
  @ApiResponse({ status: 200, type: TotpVerifyResponseDto })
  @ApiResponse({ status: 403, description: 'JIT_TOTP_INVALID' })
  async verifyTotp(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: TotpVerifyDto,
  ) {
    return this.verifyTotpUseCase.execute(user.userId, body.totpCode);
  }

  private setRefreshCookie(
    res: Response,
    token: string,
    expiresAt: Date,
  ): void {
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/api/v1/auth',
      expires: expiresAt,
    });
  }
}
