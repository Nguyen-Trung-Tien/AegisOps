import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { techAssets } from './assets.schema';
import { users, workspaces } from './core.schema';

export const TECH_DEBT_STATUSES = [
  'OPEN',
  'PAYING_OFF',
  'PAID',
  'WAIVED',
] as const;
export type TechDebtStatus = (typeof TECH_DEBT_STATUSES)[number];

export const techDebtEntries = pgTable(
  'tech_debt_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => techAssets.id),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description').notNull(),
    prUrl: text('pr_url').notNull(),
    principalHours: numeric('principal_hours', {
      precision: 10,
      scale: 2,
    }).notNull(),
    weeklyInterestRate: numeric('weekly_interest_rate', {
      precision: 5,
      scale: 4,
    }).notNull(),
    accruedHours: numeric('accrued_hours', {
      precision: 10,
      scale: 2,
    }).notNull(),
    status: varchar('status', { length: 24 })
      .$type<TechDebtStatus>()
      .notNull()
      .default('OPEN'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    approvedPayoffBy: uuid('approved_payoff_by').references(() => users.id),
    refactorPrUrl: text('refactor_pr_url'),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_debt_entries_ws_asset_status').on(
      table.workspaceId,
      table.assetId,
      table.status,
    ),
    index('idx_debt_entries_created_by').on(table.createdBy),
    index('idx_debt_entries_approved_by').on(table.approvedPayoffBy),
    check('chk_debt_principal_positive', sql`${table.principalHours} > 0`),
    check(
      'chk_debt_rate_non_negative',
      sql`${table.weeklyInterestRate} >= 0`,
    ),
    check(
      'chk_debt_status',
      sql`${table.status} IN ('OPEN','PAYING_OFF','PAID','WAIVED')`,
    ),
  ],
);

export const debtInterestLogs = pgTable(
  'debt_interest_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    debtEntryId: uuid('debt_entry_id')
      .notNull()
      .references(() => techDebtEntries.id),
    weekIndex: integer('week_index').notNull(),
    previousHours: numeric('previous_hours', {
      precision: 10,
      scale: 2,
    }).notNull(),
    interestAdded: numeric('interest_added', {
      precision: 10,
      scale: 2,
    }).notNull(),
    newTotalHours: numeric('new_total_hours', {
      precision: 10,
      scale: 2,
    }).notNull(),
    calculatedAt: timestamp('calculated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_debt_interest_week').on(table.debtEntryId, table.weekIndex),
  ],
);
