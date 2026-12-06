import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { ROLES } from '@/infrastructure/database/schema';

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export class LoginDto extends createZodDto(LoginSchema) {}

export const DevSwitchSchema = z.object({
  email: z.string().email(),
});

export class DevSwitchDto extends createZodDto(DevSwitchSchema) {}

export const WorkspaceMembershipSummarySchema = z.object({
  workspaceId: z.string().uuid(),
  workspaceSlug: z.string(),
  workspaceName: z.string(),
  role: z.enum(ROLES),
  trustScore: z.number().int().min(0).max(100),
  overrideBlockedUntil: z.string().datetime().nullable(),
});

export const AuthUserProfileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  totpEnabled: z.boolean(),
  workspaces: z.array(WorkspaceMembershipSummarySchema),
});

export const LoginResponseSchema = z.object({
  accessToken: z.string(),
  user: AuthUserProfileSchema,
});

export class LoginResponseDto extends createZodDto(LoginResponseSchema) {}

export const RefreshResponseSchema = z.object({
  accessToken: z.string(),
});

export class RefreshResponseDto extends createZodDto(RefreshResponseSchema) {}

export class MeResponseDto extends createZodDto(AuthUserProfileSchema) {}

export const LogoutResponseSchema = z.object({
  loggedOut: z.boolean(),
});

export class LogoutResponseDto extends createZodDto(LogoutResponseSchema) {}

export const TotpSetupResponseSchema = z.object({
  secret: z.string(),
  otpauthUrl: z.string(),
});

export class TotpSetupResponseDto extends createZodDto(
  TotpSetupResponseSchema,
) {}

export const TotpVerifySchema = z.object({
  totpCode: z.string().regex(/^\d{6}$/, 'TOTP code must be 6 digits'),
});

export class TotpVerifyDto extends createZodDto(TotpVerifySchema) {}

export const TotpVerifyResponseSchema = z.object({
  totpEnabled: z.boolean(),
});

export class TotpVerifyResponseDto extends createZodDto(
  TotpVerifyResponseSchema,
) {}
