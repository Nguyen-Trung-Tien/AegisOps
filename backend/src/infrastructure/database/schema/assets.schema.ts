import { sql } from 'drizzle-orm';
import {
  boolean,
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
import { users, workspaces } from './core.schema';

export const ASSET_TYPES = [
  'SERVICE',
  'REPO',
  'DATABASE',
  'CLOUD_ACCOUNT',
  'SECRET_GROUP',
] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export const ASSET_CRITICALITIES = [
  'CRITICAL',
  'HIGH',
  'MEDIUM',
  'LOW',
] as const;
export type AssetCriticality = (typeof ASSET_CRITICALITIES)[number];

export const ASSET_STATUSES = [
  'ACTIVE',
  'FROZEN_FOR_REFACTOR',
  'DECOMMISSIONED',
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const DEPENDENCY_TYPES = ['HARD', 'SOFT'] as const;
export type DependencyType = (typeof DEPENDENCY_TYPES)[number];

export const HANDOVER_STATUSES = [
  'INITIATED',
  'DRY_RUN_PENDING',
  'DRY_RUN_SUBMITTED',
  'SIGNED_OFF',
  'COMPLETED',
  'CANCELLED',
] as const;
export type HandoverStatus = (typeof HANDOVER_STATUSES)[number];

export const techAssets = pgTable(
  'tech_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    type: varchar('type', { length: 32 }).$type<AssetType>().notNull(),
    criticality: varchar('criticality', { length: 16 })
      .$type<AssetCriticality>()
      .notNull(),
    status: varchar('status', { length: 32 })
      .$type<AssetStatus>()
      .notNull()
      .default('ACTIVE'),
    debtCeilingHours: numeric('debt_ceiling_hours', {
      precision: 10,
      scale: 2,
    }).notNull(),
    currentDebtHours: numeric('current_debt_hours', {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default('0.00'),
    primaryOwnerId: uuid('primary_owner_id')
      .notNull()
      .references(() => users.id),
    backupOwnerId: uuid('backup_owner_id').references(() => users.id),
    lastBackupVerifiedAt: timestamp('last_backup_verified_at', {
      withTimezone: true,
    }),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_tech_assets_ws_code')
      .on(table.workspaceId, table.code)
      .where(sql`${table.deletedAt} IS NULL`),
    index('idx_tech_assets_ws_status')
      .on(table.workspaceId, table.status)
      .where(sql`${table.deletedAt} IS NULL`),
    index('idx_tech_assets_primary_owner_id').on(table.primaryOwnerId),
    index('idx_tech_assets_backup_owner_id').on(table.backupOwnerId),
    check(
      'chk_tech_assets_type',
      sql`${table.type} IN ('SERVICE','REPO','DATABASE','CLOUD_ACCOUNT','SECRET_GROUP')`,
    ),
    check(
      'chk_tech_assets_criticality',
      sql`${table.criticality} IN ('CRITICAL','HIGH','MEDIUM','LOW')`,
    ),
    check(
      'chk_tech_assets_status',
      sql`${table.status} IN ('ACTIVE','FROZEN_FOR_REFACTOR','DECOMMISSIONED')`,
    ),
    check('chk_tech_assets_debt_ceiling', sql`${table.debtCeilingHours} > 0`),
  ],
);

export const assetDependencies = pgTable(
  'asset_dependencies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    sourceAssetId: uuid('source_asset_id')
      .notNull()
      .references(() => techAssets.id),
    targetAssetId: uuid('target_asset_id')
      .notNull()
      .references(() => techAssets.id),
    dependencyType: varchar('dependency_type', { length: 16 })
      .$type<DependencyType>()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_asset_dependencies_pair').on(
      table.workspaceId,
      table.sourceAssetId,
      table.targetAssetId,
    ),
    index('idx_asset_dependencies_ws_id').on(table.workspaceId),
    index('idx_asset_dependencies_source_id').on(table.sourceAssetId),
    index('idx_asset_dependencies_target_id').on(table.targetAssetId),
    check(
      'chk_asset_dependencies_no_self',
      sql`${table.sourceAssetId} <> ${table.targetAssetId}`,
    ),
    check(
      'chk_asset_dependencies_type',
      sql`${table.dependencyType} IN ('HARD','SOFT')`,
    ),
  ],
);

export const handoverChecklists = pgTable(
  'handover_checklists',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => techAssets.id),
    fromUserId: uuid('from_user_id')
      .notNull()
      .references(() => users.id),
    toUserId: uuid('to_user_id')
      .notNull()
      .references(() => users.id),
    status: varchar('status', { length: 32 })
      .$type<HandoverStatus>()
      .notNull()
      .default('INITIATED'),
    receiverConfirmed: boolean('receiver_confirmed').notNull().default(false),
    signedOffBy: uuid('signed_off_by').references(() => users.id),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_handover_checklists_ws_status').on(
      table.workspaceId,
      table.status,
    ),
    index('idx_handover_checklists_asset_id').on(table.assetId),
    index('idx_handover_checklists_from_user_id').on(table.fromUserId),
    index('idx_handover_checklists_to_user_id').on(table.toUserId),
    check(
      'chk_handover_checklists_diff_users',
      sql`${table.fromUserId} <> ${table.toUserId}`,
    ),
    check(
      'chk_handover_checklists_status',
      sql`${table.status} IN ('INITIATED','DRY_RUN_PENDING','DRY_RUN_SUBMITTED','SIGNED_OFF','COMPLETED','CANCELLED')`,
    ),
  ],
);

export const handoverItems = pgTable(
  'handover_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    checklistId: uuid('checklist_id')
      .notNull()
      .references(() => handoverChecklists.id),
    title: varchar('title', { length: 200 }).notNull(),
    dryRunEvidenceUrl: text('dry_run_evidence_url'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('idx_handover_items_checklist_id').on(table.checklistId)],
);
