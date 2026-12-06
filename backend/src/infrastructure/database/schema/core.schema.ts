import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const ROLES = [
  'ADMIN_SECURITY',
  'TECH_LEAD',
  'DEVELOPER',
  'QA_PM',
] as const;

export type WorkspaceRole = (typeof ROLES)[number];

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: varchar('slug', { length: 64 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_workspaces_slug')
      .on(table.slug)
      .where(sql`${table.deletedAt} IS NULL`),
  ],
);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  fullName: varchar('full_name', { length: 120 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  totpSecretEncrypted: text('totp_secret_encrypted'),
  totpEnabled: boolean('totp_enabled').notNull().default(false),
  defaultFocusDurationMin: integer('default_focus_duration_min')
    .notNull()
    .default(60),
  defaultInterruptLimit: integer('default_interrupt_limit')
    .notNull()
    .default(2),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const workspacePolicies = pgTable('workspace_policies', {
  workspaceId: uuid('workspace_id')
    .primaryKey()
    .references(() => workspaces.id),
  spofVerifyDays: integer('spof_verify_days').notNull().default(90),
  maxJitTtlHours: integer('max_jit_ttl_hours').notNull().default(4),
  breakGlassReviewSlaHours: integer('break_glass_review_sla_hours')
    .notNull()
    .default(24),
  trustScoreAbusePenalty: integer('trust_score_abuse_penalty')
    .notNull()
    .default(25),
  trustScoreLockThreshold: integer('trust_score_lock_threshold')
    .notNull()
    .default(50),
  trustScoreLockDays: integer('trust_score_lock_days').notNull().default(7),
  minRollbackPlanChars: integer('min_rollback_plan_chars')
    .notNull()
    .default(30),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    role: varchar('role', { length: 32 }).$type<WorkspaceRole>().notNull(),
    trustScore: integer('trust_score').notNull().default(100),
    overrideBlockedUntil: timestamp('override_blocked_until', {
      withTimezone: true,
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_workspace_members_pair').on(
      table.workspaceId,
      table.userId,
    ),
    index('idx_workspace_members_user_id').on(table.userId),
    check(
      'chk_workspace_members_role',
      sql`${table.role} IN ('ADMIN_SECURITY','TECH_LEAD','DEVELOPER','QA_PM')`,
    ),
    check(
      'chk_workspace_members_trust_score',
      sql`${table.trustScore} BETWEEN 0 AND 100`,
    ),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    refreshTokenHash: text('refresh_token_hash').notNull(),
    userAgent: text('user_agent'),
    ipAddress: text('ip_address'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_sessions_user_id').on(table.userId),
    index('idx_sessions_refresh_token_hash').on(table.refreshTokenHash),
  ],
);

// Append-only audit ledger — never expose UPDATE or DELETE
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    actorId: uuid('actor_id').references(() => users.id),
    entityType: varchar('entity_type', { length: 48 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    action: varchar('action', { length: 64 }).notNull(),
    beforeState: jsonb('before_state').$type<Record<string, unknown> | null>(),
    afterState: jsonb('after_state').$type<Record<string, unknown> | null>(),
    requestId: varchar('request_id', { length: 64 }),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_audit_logs_ws_entity_time').on(
      table.workspaceId,
      table.entityType,
      table.entityId,
      table.createdAt.desc(),
    ),
    index('idx_audit_logs_ws_time').on(
      table.workspaceId,
      table.createdAt.desc(),
    ),
  ],
);
