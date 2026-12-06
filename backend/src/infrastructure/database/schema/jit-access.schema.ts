import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { techAssets } from './assets.schema';
import { changeRequests } from './change-requests.schema';
import { users, workspaces } from './core.schema';

export const GRANT_TYPES = ['CR_BOUND', 'BREAK_GLASS'] as const;
export type GrantType = (typeof GRANT_TYPES)[number];

export const GRANT_SCOPES = [
  'READ_ONLY',
  'DEPLOY',
  'DB_WRITE',
  'ADMIN',
] as const;
export type GrantScope = (typeof GRANT_SCOPES)[number];

export const GRANT_STATUSES = [
  'SCHEDULED',
  'ACTIVE',
  'REVOKED',
  'EXPIRED',
] as const;
export type GrantStatus = (typeof GRANT_STATUSES)[number];

export const accessGrants = pgTable(
  'access_grants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => techAssets.id),
    crId: uuid('cr_id').references(() => changeRequests.id),
    grantType: varchar('grant_type', { length: 24 })
      .$type<GrantType>()
      .notNull(),
    scope: varchar('scope', { length: 24 }).$type<GrantScope>().notNull(),
    status: varchar('status', { length: 24 }).$type<GrantStatus>().notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: uuid('revoked_by').references(() => users.id),
    breakGlassReason: text('break_glass_reason'),
    postHocReviewDueAt: timestamp('post_hoc_review_due_at', {
      withTimezone: true,
    }),
    postHocReviewedBy: uuid('post_hoc_reviewed_by').references(() => users.id),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_grants_ws_user_status').on(
      table.workspaceId,
      table.userId,
      table.status,
      table.expiresAt,
    ),
    index('idx_grants_cr_id').on(table.crId),
    index('idx_grants_asset_id').on(table.assetId),
    check(
      'chk_grants_type',
      sql`${table.grantType} IN ('CR_BOUND','BREAK_GLASS')`,
    ),
    check(
      'chk_grants_scope',
      sql`${table.scope} IN ('READ_ONLY','DEPLOY','DB_WRITE','ADMIN')`,
    ),
    check(
      'chk_grants_status',
      sql`${table.status} IN ('SCHEDULED','ACTIVE','REVOKED','EXPIRED')`,
    ),
    check('chk_grants_window', sql`${table.expiresAt} > ${table.startsAt}`),
  ],
);
