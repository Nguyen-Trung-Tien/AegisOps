import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users, workspaces } from './core.schema';

export const FOCUS_SESSION_STATUSES = ['IN_FLOW', 'AVAILABLE'] as const;
export type FocusSessionStatus = (typeof FOCUS_SESSION_STATUSES)[number];

export const INTERRUPT_PRIORITIES = [
  'LOW',
  'MEDIUM',
  'HIGH',
  'CRITICAL',
] as const;
export type InterruptPriority = (typeof INTERRUPT_PRIORITIES)[number];

export const INTERRUPT_STATUSES = [
  'QUEUED_FOR_DIGEST',
  'DELIVERED',
  'ACKNOWLEDGED',
  'RESOLVED',
] as const;
export type InterruptStatus = (typeof INTERRUPT_STATUSES)[number];

export const focusSessions = pgTable(
  'focus_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    status: varchar('status', { length: 24 })
      .$type<FocusSessionStatus>()
      .notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    dailyInterruptQuota: integer('daily_interrupt_quota').notNull().default(2),
    usedInterrupts: integer('used_interrupts').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_focus_sessions_ws_user_status').on(
      table.workspaceId,
      table.userId,
      table.status,
    ),
    check(
      'chk_focus_sessions_status',
      sql`${table.status} IN ('IN_FLOW','AVAILABLE')`,
    ),
    check(
      'chk_focus_sessions_quota',
      sql`${table.dailyInterruptQuota} >= 0 AND ${table.usedInterrupts} >= 0`,
    ),
  ],
);

export const interruptRequests = pgTable(
  'interrupt_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id),
    targetUserId: uuid('target_user_id')
      .notNull()
      .references(() => users.id),
    priority: varchar('priority', { length: 16 })
      .$type<InterruptPriority>()
      .notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    contextUrl: text('context_url'),
    isOverride: boolean('is_override').notNull().default(false),
    status: varchar('status', { length: 24 })
      .$type<InterruptStatus>()
      .notNull(),
    abuseFlagged: boolean('abuse_flagged').notNull().default(false),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_interrupts_target_status').on(
      table.workspaceId,
      table.targetUserId,
      table.status,
    ),
    index('idx_interrupts_sender_created').on(
      table.workspaceId,
      table.senderId,
      table.createdAt,
    ),
    check(
      'chk_interrupt_requests_priority',
      sql`${table.priority} IN ('LOW','MEDIUM','HIGH','CRITICAL')`,
    ),
    check(
      'chk_interrupt_requests_status',
      sql`${table.status} IN ('QUEUED_FOR_DIGEST','DELIVERED','ACKNOWLEDGED','RESOLVED')`,
    ),
    check(
      'chk_interrupt_requests_sender_target',
      sql`${table.senderId} <> ${table.targetUserId}`,
    ),
  ],
);
