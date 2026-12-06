import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { techAssets } from './assets.schema';
import { users, workspaces } from './core.schema';

export const CR_TYPES = ['STANDARD', 'NORMAL', 'EMERGENCY'] as const;
export type CrType = (typeof CR_TYPES)[number];

export const CR_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'IN_PROGRESS',
  'DEPLOYED',
  'ROLLED_BACK',
  'CLOSED',
  'REJECTED',
] as const;
export type CrStatus = (typeof CR_STATUSES)[number];

export const changeRequests = pgTable(
  'change_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => techAssets.id),
    code: varchar('code', { length: 32 }).notNull(),
    type: varchar('type', { length: 24 }).$type<CrType>().notNull(),
    isRefactorOnly: boolean('is_refactor_only').notNull().default(false),
    title: varchar('title', { length: 200 }).notNull(),
    prUrl: text('pr_url').notNull(),
    rollbackPlan: text('rollback_plan').notNull(),
    postDeployTestPlan: text('post_deploy_test_plan').notNull(),
    scheduledStart: timestamp('scheduled_start', {
      withTimezone: true,
    }).notNull(),
    scheduledEnd: timestamp('scheduled_end', { withTimezone: true }).notNull(),
    status: varchar('status', { length: 32 })
      .$type<CrStatus>()
      .notNull()
      .default('DRAFT'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    approvedBy: uuid('approved_by').references(() => users.id),
    pirReportUrl: text('pir_report_url'),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_cr_ws_code').on(table.workspaceId, table.code),
    index('idx_cr_ws_status_sched').on(
      table.workspaceId,
      table.status,
      table.scheduledStart,
      table.scheduledEnd,
    ),
    index('idx_cr_asset_id').on(table.assetId),
    index('idx_cr_created_by').on(table.createdBy),
    check(
      'chk_cr_type',
      sql`${table.type} IN ('STANDARD','NORMAL','EMERGENCY')`,
    ),
    check(
      'chk_cr_status',
      sql`${table.status} IN ('DRAFT','PENDING_APPROVAL','APPROVED','IN_PROGRESS','DEPLOYED','ROLLED_BACK','CLOSED','REJECTED')`,
    ),
    check(
      'chk_cr_schedule_range',
      sql`${table.scheduledEnd} > ${table.scheduledStart}`,
    ),
  ],
);

export const freezeWindows = pgTable(
  'freeze_windows',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    name: varchar('name', { length: 120 }).notNull(),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_freeze_windows_ws_active').on(
      table.workspaceId,
      table.isActive,
      table.startAt,
      table.endAt,
    ),
    check('chk_freeze_window_range', sql`${table.endAt} > ${table.startAt}`),
  ],
);
