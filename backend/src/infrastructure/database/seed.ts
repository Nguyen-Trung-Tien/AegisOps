import 'dotenv/config';
import * as argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import {
  type WorkspaceRole,
  workspaceMembers,
  workspaces,
  users,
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

    console.log(
      `Seed completed: workspace "${workspace.slug}" and ${SEED_USERS.length} role accounts ensured.`,
    );
  } finally {
    await client.end();
  }
}

runSeed().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
