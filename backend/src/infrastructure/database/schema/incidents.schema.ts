import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { techAssets } from './assets.schema';
import { users, workspaces } from './core.schema';
import { techDebtEntries } from './tech-debt.schema';

export const PIR_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED'] as const;
export type PirStatus = (typeof PIR_STATUSES)[number];

export const PIR_SOURCE_TYPES = ['CR_ROLLBACK', 'BREAK_GLASS'] as const;
export type PirSourceType = (typeof PIR_SOURCE_TYPES)[number];

export const PIR_ACTION_ITEM_STATUSES = [
  'OPEN',
  'CONVERTED_TO_DEBT',
  'DONE',
] as const;
export type PirActionItemStatus = (typeof PIR_ACTION_ITEM_STATUSES)[number];

export const postIncidentReviews = pgTable(
  'post_incident_reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    code: varchar('code', { length: 32 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    sourceType: varchar('source_type', { length: 32 })
      .$type<PirSourceType>()
      .notNull(),
    sourceId: uuid('source_id').notNull(),
    assetId: uuid('asset_id').references(() => techAssets.id),
    status: varchar('status', { length: 32 })
      .$type<PirStatus>()
      .notNull()
      .default('OPEN'),
    rootCause: text('root_cause').notNull().default(''),
    impactSummary: text('impact_summary').notNull().default(''),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_pir_ws_code').on(table.workspaceId, table.code),
    index('idx_pir_ws_status').on(table.workspaceId, table.status),
    index('idx_pir_source').on(table.workspaceId, table.sourceType, table.sourceId),
    check(
      'chk_pir_status',
      sql`${table.status} IN ('OPEN','IN_REVIEW','RESOLVED')`,
    ),
    check(
      'chk_pir_source_type',
      sql`${table.sourceType} IN ('CR_ROLLBACK','BREAK_GLASS')`,
    ),
  ],
);

export const pirActionItems = pgTable(
  'pir_action_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pirId: uuid('pir_id')
      .notNull()
      .references(() => postIncidentReviews.id),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    title: varchar('title', { length: 200 }).notNull(),
    ownerId: uuid('owner_id').references(() => users.id),
    status: varchar('status', { length: 32 })
      .$type<PirActionItemStatus>()
      .notNull()
      .default('OPEN'),
    linkedDebtId: uuid('linked_debt_id').references(() => techDebtEntries.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_pir_action_items_pir').on(table.pirId),
    check(
      'chk_pir_action_item_status',
      sql`${table.status} IN ('OPEN','CONVERTED_TO_DEBT','DONE')`,
    ),
  ],
);
