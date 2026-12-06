import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  FOCUS_SESSION_STATUSES,
  INTERRUPT_PRIORITIES,
  INTERRUPT_STATUSES,
} from '@/infrastructure/database/schema';

export const StartFocusSessionSchema = z.object({
  durationMinutes: z.union([
    z.literal(30),
    z.literal(60),
    z.literal(120),
    z.literal(180),
  ]),
  dailyInterruptQuota: z.number().int().min(1).max(10).optional(),
});

export class StartFocusSessionDto extends createZodDto(
  StartFocusSessionSchema,
) {}

export const ListInterruptsQuerySchema = z.object({
  direction: z.enum(['incoming', 'outgoing', 'all']).default('all'),
});

export class ListInterruptsQueryDto extends createZodDto(
  ListInterruptsQuerySchema,
) {}

export const CreateInterruptSchema = z.object({
  targetUserId: z.string().uuid(),
  priority: z.enum(INTERRUPT_PRIORITIES),
  title: z.string().trim().min(3).max(200),
  contextUrl: z.string().url().nullable().optional(),
  isOverride: z.boolean().default(false),
});

export class CreateInterruptDto extends createZodDto(CreateInterruptSchema) {}

export const FocusSessionDtoSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  userId: z.string().uuid(),
  status: z.enum(FOCUS_SESSION_STATUSES),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  dailyInterruptQuota: z.number().int(),
  usedInterrupts: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const MyFocusStatusResponseSchema = z.object({
  status: z.enum(FOCUS_SESSION_STATUSES),
  session: FocusSessionDtoSchema.nullable(),
  queuedDigestCount: z.number().int(),
  trustScore: z.number().int(),
  overrideBlockedUntil: z.string().datetime().nullable(),
});

export class MyFocusStatusResponseDto extends createZodDto(
  MyFocusStatusResponseSchema,
) {}

export const MemberFocusStatusSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  role: z.string(),
  status: z.enum(FOCUS_SESSION_STATUSES),
  endsAt: z.string().datetime().nullable(),
  trustScore: z.number().int(),
  overrideBlockedUntil: z.string().datetime().nullable(),
});

export class MemberFocusStatusDto extends createZodDto(
  MemberFocusStatusSchema,
) {}

export const InterruptRequestItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  senderId: z.string().uuid(),
  senderName: z.string(),
  senderEmail: z.string().email(),
  targetUserId: z.string().uuid(),
  targetName: z.string(),
  targetEmail: z.string().email(),
  priority: z.enum(INTERRUPT_PRIORITIES),
  title: z.string(),
  contextUrl: z.string().nullable(),
  isOverride: z.boolean(),
  status: z.enum(INTERRUPT_STATUSES),
  abuseFlagged: z.boolean(),
  deliveredAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export class InterruptRequestItemDto extends createZodDto(
  InterruptRequestItemSchema,
) {}

export const ListInterruptsResponseSchema = z.object({
  items: z.array(InterruptRequestItemSchema),
  queuedDigestCount: z.number().int(),
});

export class ListInterruptsResponseDto extends createZodDto(
  ListInterruptsResponseSchema,
) {}

export const EndFocusResponseSchema = z.object({
  ended: z.boolean(),
  flushedCount: z.number().int(),
});

export class EndFocusResponseDto extends createZodDto(EndFocusResponseSchema) {}

export const FlagAbuseResponseSchema = z.object({
  interrupt: InterruptRequestItemSchema,
  nextTrustScore: z.number().int(),
  overrideBlockedUntil: z.string().datetime().nullable(),
});

export class FlagAbuseResponseDto extends createZodDto(
  FlagAbuseResponseSchema,
) {}
