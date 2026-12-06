import 'dotenv/config';
import * as argon2 from 'argon2';
import { and, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import {
  type WorkspaceRole,
  assetDependencies,
  changeRequests,
  debtInterestLogs,
  freezeWindows,
  handoverChecklists,
  handoverItems,
  techAssets,
  techDebtEntries,
  users,
  workspaceMembers,
  workspaces,
} from './schema';

const SEED_USERS: ReadonlyArray<{
  email: string;
  fullName: string;
  role: WorkspaceRole;
}> = [
  {
    email: 'admin@aegisops.local',
    fullName: 'Alex Mercer (Admin Security)',
    role: 'ADMIN_SECURITY',
  },
  {
    email: 'techlead@aegisops.local',
    fullName: 'Linus Vance (Tech Lead)',
    role: 'TECH_LEAD',
  },
  {
    email: 'dev@aegisops.local',
    fullName: 'Elena Rostova (Developer)',
    role: 'DEVELOPER',
  },
  {
    email: 'qapm@aegisops.local',
    fullName: 'Marcus Chen (QA / PM)',
    role: 'QA_PM',
  },
];

async function runSeed(): Promise<void> {
  const databaseUrl = process.env['DATABASE_URL'];
  const defaultPassword = process.env['SEED_DEFAULT_PASSWORD'];

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run seed');
  }
  if (!defaultPassword || defaultPassword.length < 8) {
    throw new Error(
      'SEED_DEFAULT_PASSWORD (min 8 chars) is required in .env to run seed',
    );
  }

  const client = postgres(databaseUrl, { max: 1 });
  const db = drizzle(client);

  try {
    const workspaceSlug = 'aegisops-core';
    await db
      .insert(workspaces)
      .values({
        slug: workspaceSlug,
        name: 'AegisOps Core',
      })
      .onConflictDoNothing();

    const [workspace] = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.slug, workspaceSlug))
      .limit(1);

    if (!workspace) {
      throw new Error('Failed to resolve seeded workspace');
    }

    const passwordHash = await argon2.hash(defaultPassword, {
      type: argon2.argon2id,
    });

    for (const seedUser of SEED_USERS) {
      const normalizedEmail = seedUser.email.toLowerCase();
      await db
        .insert(users)
        .values({
          email: normalizedEmail,
          fullName: seedUser.fullName,
          passwordHash,
          totpEnabled: false,
        })
        .onConflictDoNothing({ target: users.email });

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);

      if (!user) {
        throw new Error(`Failed to resolve seeded user: ${normalizedEmail}`);
      }

      await db
        .insert(workspaceMembers)
        .values({
          workspaceId: workspace.id,
          userId: user.id,
          role: seedUser.role,
          trustScore: 100,
        })
        .onConflictDoNothing({
          target: [workspaceMembers.workspaceId, workspaceMembers.userId],
        });
    }

    const seededUsersByEmail = new Map<string, string>();
    for (const seedUser of SEED_USERS) {
      const [u] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, seedUser.email.toLowerCase()))
        .limit(1);
      if (u) seededUsersByEmail.set(seedUser.email.toLowerCase(), u.id);
    }

    const techLeadId = seededUsersByEmail.get('techlead@aegisops.local')!;
    const devId = seededUsersByEmail.get('dev@aegisops.local')!;
    const adminId = seededUsersByEmail.get('admin@aegisops.local')!;

    const sampleAssets = [
      {
        code: 'PAY-CORE',
        name: 'Payment Core Engine',
        type: 'SERVICE' as const,
        criticality: 'CRITICAL' as const,
        status: 'ACTIVE' as const,
        debtCeilingHours: '40.00',
        currentDebtHours: '28.50',
        primaryOwnerId: techLeadId,
        backupOwnerId: null,
        lastBackupVerifiedAt: null,
      },
      {
        code: 'AUTH-GW',
        name: 'Identity & Auth Gateway',
        type: 'SERVICE' as const,
        criticality: 'CRITICAL' as const,
        status: 'ACTIVE' as const,
        debtCeilingHours: '30.00',
        currentDebtHours: '12.00',
        primaryOwnerId: adminId,
        backupOwnerId: techLeadId,
        lastBackupVerifiedAt: new Date(),
      },
      {
        code: 'LEDGER-DB',
        name: 'Primary Ledger PostgreSQL',
        type: 'DATABASE' as const,
        criticality: 'CRITICAL' as const,
        status: 'FROZEN_FOR_REFACTOR' as const,
        debtCeilingHours: '20.00',
        currentDebtHours: '24.00',
        primaryOwnerId: techLeadId,
        backupOwnerId: devId,
        lastBackupVerifiedAt: new Date(Date.now() - 105 * 24 * 60 * 60 * 1000),
      },
      {
        code: 'NOTIFY-SVC',
        name: 'Notification Dispatcher',
        type: 'SERVICE' as const,
        criticality: 'HIGH' as const,
        status: 'ACTIVE' as const,
        debtCeilingHours: '50.00',
        currentDebtHours: '14.25',
        primaryOwnerId: devId,
        backupOwnerId: techLeadId,
        lastBackupVerifiedAt: new Date(),
      },
      {
        code: 'ANALYTICS-ETL',
        name: 'Warehouse ETL Pipeline',
        type: 'REPO' as const,
        criticality: 'MEDIUM' as const,
        status: 'ACTIVE' as const,
        debtCeilingHours: '60.00',
        currentDebtHours: '10.00',
        primaryOwnerId: devId,
        backupOwnerId: null,
        lastBackupVerifiedAt: null,
      },
    ];

    const assetIdByCode = new Map<string, string>();
    for (const asset of sampleAssets) {
      const [existing] = await db
        .select({ id: techAssets.id })
        .from(techAssets)
        .where(
          and(
            eq(techAssets.workspaceId, workspace.id),
            eq(techAssets.code, asset.code),
            isNull(techAssets.deletedAt),
          ),
        )
        .limit(1);

      if (existing) {
        assetIdByCode.set(asset.code, existing.id);
      } else {
        const [inserted] = await db
          .insert(techAssets)
          .values({ workspaceId: workspace.id, ...asset })
          .returning({ id: techAssets.id });
        if (inserted) assetIdByCode.set(asset.code, inserted.id);
      }
    }

    const sampleEdges: Array<{
      source: string;
      target: string;
      type: 'HARD' | 'SOFT';
    }> = [
      { source: 'PAY-CORE', target: 'LEDGER-DB', type: 'HARD' },
      { source: 'PAY-CORE', target: 'AUTH-GW', type: 'HARD' },
      { source: 'NOTIFY-SVC', target: 'AUTH-GW', type: 'SOFT' },
      { source: 'ANALYTICS-ETL', target: 'LEDGER-DB', type: 'SOFT' },
    ];

    for (const edge of sampleEdges) {
      const sourceId = assetIdByCode.get(edge.source);
      const targetId = assetIdByCode.get(edge.target);
      if (sourceId && targetId) {
        await db
          .insert(assetDependencies)
          .values({
            workspaceId: workspace.id,
            sourceAssetId: sourceId,
            targetAssetId: targetId,
            dependencyType: edge.type,
          })
          .onConflictDoNothing({
            target: [
              assetDependencies.workspaceId,
              assetDependencies.sourceAssetId,
              assetDependencies.targetAssetId,
            ],
          });
      }
    }

    const payCoreId = assetIdByCode.get('PAY-CORE');
    if (payCoreId) {
      const [existingHandover] = await db
        .select({ id: handoverChecklists.id })
        .from(handoverChecklists)
        .where(
          and(
            eq(handoverChecklists.workspaceId, workspace.id),
            eq(handoverChecklists.assetId, payCoreId),
          ),
        )
        .limit(1);

      if (!existingHandover) {
        const [createdHandover] = await db
          .insert(handoverChecklists)
          .values({
            workspaceId: workspace.id,
            assetId: payCoreId,
            fromUserId: techLeadId,
            toUserId: devId,
            status: 'DRY_RUN_PENDING',
            receiverConfirmed: false,
          })
          .returning({ id: handoverChecklists.id });

        if (createdHandover) {
          await db.insert(handoverItems).values([
            {
              checklistId: createdHandover.id,
              title: 'Verify failover & rollback runbook dry-run on staging',
            },
            {
              checklistId: createdHandover.id,
              title: 'Confirm on-call pager & secret rotation access',
            },
          ]);
        }
      }
    }

    if (payCoreId) {
      const [existingDebt] = await db
        .select({ id: techDebtEntries.id })
        .from(techDebtEntries)
        .where(
          and(
            eq(techDebtEntries.workspaceId, workspace.id),
            eq(techDebtEntries.assetId, payCoreId),
          ),
        )
        .limit(1);

      if (!existingDebt) {
        const [createdDebt] = await db
          .insert(techDebtEntries)
          .values({
            workspaceId: workspace.id,
            assetId: payCoreId,
            title: 'Legacy synchronous ledger retry loop without idempotency key',
            description:
              'Temporary hotfix introduced during Q4 peak load; needs refactor to outbox pattern.',
            prUrl: 'https://github.com/aegisops/pay-core/pull/412',
            principalHours: '12.00',
            weeklyInterestRate: '0.1000',
            accruedHours: '14.52',
            status: 'OPEN',
            createdBy: devId,
          })
          .returning({ id: techDebtEntries.id });

        if (createdDebt) {
          await db
            .insert(debtInterestLogs)
            .values([
              {
                debtEntryId: createdDebt.id,
                weekIndex: 1,
                previousHours: '12.00',
                interestAdded: '1.20',
                newTotalHours: '13.20',
              },
              {
                debtEntryId: createdDebt.id,
                weekIndex: 2,
                previousHours: '13.20',
                interestAdded: '1.32',
                newTotalHours: '14.52',
              },
            ])
            .onConflictDoNothing();

          await db
            .update(techAssets)
            .set({ currentDebtHours: '14.52' })
            .where(eq(techAssets.id, payCoreId));
        }
      }

      const [existingFreeze] = await db
        .select({ id: freezeWindows.id })
        .from(freezeWindows)
        .where(
          and(
            eq(freezeWindows.workspaceId, workspace.id),
            eq(freezeWindows.name, 'End-of-Quarter Payment Freeze'),
          ),
        )
        .limit(1);

      if (!existingFreeze) {
        const now = Date.now();
        await db.insert(freezeWindows).values({
          workspaceId: workspace.id,
          name: 'End-of-Quarter Payment Freeze',
          startAt: new Date(now + 48 * 60 * 60 * 1000),
          endAt: new Date(now + 72 * 60 * 60 * 1000),
          isActive: true,
          createdBy: adminId,
        });
      }

      await db
        .insert(changeRequests)
        .values([
          {
            workspaceId: workspace.id,
            assetId: payCoreId,
            code: 'CR-2026-0001',
            type: 'NORMAL',
            isRefactorOnly: false,
            title: 'Enable idempotent settlement webhook retries',
            prUrl: 'https://github.com/aegisops/pay-core/pull/488',
            rollbackPlan:
              'Revert feature flag PAY_WEBHOOK_RETRY_V2 to false and drain DLQ replay queue.',
            postDeployTestPlan:
              'Run synthetic webhook replay suite and verify 0 duplicate settlement rows in staging.',
            scheduledStart: new Date(Date.now() + 2 * 60 * 60 * 1000),
            scheduledEnd: new Date(Date.now() + 4 * 60 * 60 * 1000),
            status: 'PENDING_APPROVAL',
            createdBy: devId,
          },
          {
            workspaceId: workspace.id,
            assetId: payCoreId,
            code: 'CR-2026-0002',
            type: 'NORMAL',
            isRefactorOnly: false,
            title: 'Upgrade connection pooler timeout config',
            prUrl: 'https://github.com/aegisops/pay-core/pull/480',
            rollbackPlan:
              'Restore previous pgbouncer pool_size=40 config and reload service gracefully.',
            postDeployTestPlan:
              'Monitor p99 query latency and connection saturation for 15 minutes post-deploy.',
            scheduledStart: new Date(Date.now() - 24 * 60 * 60 * 1000),
            scheduledEnd: new Date(Date.now() - 22 * 60 * 60 * 1000),
            status: 'ROLLED_BACK',
            createdBy: devId,
            approvedBy: techLeadId,
          },
        ])
        .onConflictDoNothing({
          target: [changeRequests.workspaceId, changeRequests.code],
        });
    }

    console.log(
      `Seed completed: workspace "${workspace.slug}", ${SEED_USERS.length} accounts, ${sampleAssets.length} assets, and sample handover/tech-debt ensured.`,
    );
  } finally {
    await client.end();
  }
}

runSeed().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
