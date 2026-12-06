import { expect, test } from '@playwright/test';

const API_BASE =
  process.env.PLAYWRIGHT_API_URL ?? 'http://localhost:3001/api/v1';

const DEMO_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@aegisops.local';
const DEMO_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? '';
const DEV_EMAIL = process.env.E2E_DEV_EMAIL ?? 'dev@aegisops.local';
const DEV_PASSWORD = process.env.E2E_DEV_PASSWORD ?? '';

test.describe('AegisOps Cross-Module Governance Flows', () => {
  test.skip(
    !DEMO_PASSWORD || !DEV_PASSWORD,
    'Requires live backend + seeded credentials (E2E_ADMIN_PASSWORD, E2E_DEV_PASSWORD)',
  );

  test('Flow 1: Tech Debt Compounding -> Asset FROZEN -> NORMAL CR Blocked -> Payoff Unlock -> CR Approved', async ({
    page,
    request,
  }) => {
    // 1. Authenticate Developer to create Tech Debt & CR (for SoD separation)
    const devLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { email: DEV_EMAIL, password: DEV_PASSWORD },
    });
    expect(devLogin.ok()).toBeTruthy();
    const devToken = (await devLogin.json()).data.accessToken as string;

    const wsRes = await request.get(`${API_BASE}/workspaces`, {
      headers: { Authorization: `Bearer ${devToken}` },
    });
    const workspaceId = (await wsRes.json()).data[0].id as string;

    const assetsRes = await request.get(
      `${API_BASE}/workspaces/${workspaceId}/assets`,
      { headers: { Authorization: `Bearer ${devToken}` } },
    );
    const asset = (await assetsRes.json()).data.items[0];
    expect(asset).toBeTruthy();

    // 2. Create Tech Debt near/above ceiling
    const debtRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/tech-debts`,
      {
        headers: { Authorization: `Bearer ${devToken}` },
        data: {
          assetId: asset.id,
          title: 'E2E Debt Freeze Gate Test',
          description: 'Testing compounding interest freeze gate',
          prUrl: 'https://github.com/aegisops/core/pull/901',
          principalHours: Number(asset.debtCeilingHours) + 5,
          weeklyInterestRate: 0.1,
        },
      },
    );
    expect(debtRes.ok()).toBeTruthy();
    const debt = (await debtRes.json()).data;

    // 3. Admin triggers compounding job -> asset freezes
    const adminLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
    });
    expect(adminLogin.ok()).toBeTruthy();
    const adminToken = (await adminLogin.json()).data.accessToken as string;

    const compoundRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/admin/jobs/compounding`,
      { headers: { Authorization: `Bearer ${adminToken}` }, data: {} },
    );
    expect(compoundRes.ok()).toBeTruthy();

    // 4. Developer creates NORMAL CR -> Submit -> Admin Approve blocked by CR_BLOCKED_ASSET_FROZEN
    const now = Date.now();
    const crRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/change-requests`,
      {
        headers: { Authorization: `Bearer ${devToken}` },
        data: {
          assetId: asset.id,
          code: `CR-E2E-${now}`,
          type: 'NORMAL',
          isRefactorOnly: false,
          title: 'E2E Blocked Normal CR',
          prUrl: 'https://github.com/aegisops/core/pull/902',
          rollbackPlan:
            'Revert deployment tag and restore previous container image immediately.',
          postDeployTestPlan:
            'Run smoke suite and verify /health endpoint returns 200 OK.',
          scheduledStart: new Date(now + 60_000).toISOString(),
          scheduledEnd: new Date(now + 3_660_000).toISOString(),
        },
      },
    );
    expect(crRes.ok()).toBeTruthy();
    const cr = (await crRes.json()).data;

    await request.post(
      `${API_BASE}/workspaces/${workspaceId}/change-requests/${cr.id}/submit`,
      {
        headers: { Authorization: `Bearer ${devToken}` },
        data: { version: cr.version },
      },
    );

    const blockedApprove = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/change-requests/${cr.id}/approve`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: { version: cr.version + 1 },
      },
    );
    expect(blockedApprove.status()).toBe(409);
    const blockedBody = await blockedApprove.json();
    expect(blockedBody.error.code).toBe('CR_BLOCKED_ASSET_FROZEN');

    // 5. Approve payoff -> Asset unlocks ACTIVE -> CR approval succeeds
    const payoffRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/tech-debts/${debt.id}/payoff`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: {
          refactorPrUrl: 'https://github.com/aegisops/core/pull/903',
          version: debt.version,
        },
      },
    );
    expect(payoffRes.ok()).toBeTruthy();

    const approvedRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/change-requests/${cr.id}/approve`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: { version: cr.version + 1 },
      },
    );
    expect(approvedRes.ok()).toBeTruthy();

    // Verify in Dashboard UI
    await page.goto('/en/login');
    await page.getByLabel(/email/i).fill(DEMO_EMAIL);
    await page.getByLabel(/password/i).fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/en$/);
  });

  test('Flow 2: CR Approved -> Auto JIT Grant Countdown -> Deploy CR -> JIT REVOKED', async ({
    page,
    request,
  }) => {
    const devLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { email: DEV_EMAIL, password: DEV_PASSWORD },
    });
    const devToken = (await devLogin.json()).data.accessToken as string;
    const adminLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
    });
    const adminToken = (await adminLogin.json()).data.accessToken as string;

    const wsRes = await request.get(`${API_BASE}/workspaces`, {
      headers: { Authorization: `Bearer ${devToken}` },
    });
    const workspaceId = (await wsRes.json()).data[0].id as string;
    const assetsRes = await request.get(
      `${API_BASE}/workspaces/${workspaceId}/assets`,
      { headers: { Authorization: `Bearer ${devToken}` } },
    );
    const asset = (await assetsRes.json()).data.items[0];

    const now = Date.now();
    const crRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/change-requests`,
      {
        headers: { Authorization: `Bearer ${devToken}` },
        data: {
          assetId: asset.id,
          code: `CR-JIT-${now}`,
          type: 'STANDARD',
          isRefactorOnly: true,
          title: 'E2E Auto JIT Lifecycle',
          prUrl: 'https://github.com/aegisops/core/pull/904',
          rollbackPlan:
            'Revert deployment tag and restore previous container image immediately.',
          postDeployTestPlan:
            'Run smoke suite and verify /health endpoint returns 200 OK.',
          scheduledStart: new Date(now - 60_000).toISOString(),
          scheduledEnd: new Date(now + 3_600_000).toISOString(),
        },
      },
    );
    const cr = (await crRes.json()).data;

    await request.post(
      `${API_BASE}/workspaces/${workspaceId}/change-requests/${cr.id}/submit`,
      {
        headers: { Authorization: `Bearer ${devToken}` },
        data: { version: cr.version },
      },
    );

    const approveRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/change-requests/${cr.id}/approve`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: { version: cr.version + 1 },
      },
    );
    expect(approveRes.ok()).toBeTruthy();

    // Transition CR -> IN_PROGRESS -> DEPLOYED
    await request.post(
      `${API_BASE}/workspaces/${workspaceId}/change-requests/${cr.id}/transition`,
      {
        headers: { Authorization: `Bearer ${devToken}` },
        data: { targetStatus: 'IN_PROGRESS', version: cr.version + 2 },
      },
    );
    await request.post(
      `${API_BASE}/workspaces/${workspaceId}/change-requests/${cr.id}/transition`,
      {
        headers: { Authorization: `Bearer ${devToken}` },
        data: { targetStatus: 'DEPLOYED', version: cr.version + 3 },
      },
    );

    const grantsRes = await request.get(
      `${API_BASE}/workspaces/${workspaceId}/jit-grants`,
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    const grants = (await grantsRes.json()).data as Array<{
      crId: string | null;
      status: string;
    }>;
    const crGrant = grants.find((g) => g.crId === cr.id);
    expect(crGrant?.status).toBe('REVOKED');

    await page.goto('/en/jit-access');
  });

  test('Flow 3: IN_FLOW -> LOW Interrupt in Digest -> Override -> Flag Abuse deducts Trust Score', async ({
    request,
  }) => {
    const devLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { email: DEV_EMAIL, password: DEV_PASSWORD },
    });
    const devToken = (await devLogin.json()).data.accessToken as string;
    const adminLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
    });
    const adminToken = (await adminLogin.json()).data.accessToken as string;

    const wsRes = await request.get(`${API_BASE}/workspaces`, {
      headers: { Authorization: `Bearer ${devToken}` },
    });
    const workspaceId = (await wsRes.json()).data[0].id as string;

    const membersRes = await request.get(
      `${API_BASE}/workspaces/${workspaceId}/members`,
      { headers: { Authorization: `Bearer ${devToken}` } },
    );
    const members = (await membersRes.json()).data as Array<{
      userId: string;
      email: string;
      trustScore: number;
    }>;
    const devMember = members.find((m) => m.email === DEV_EMAIL);
    const adminMember = members.find((m) => m.email === DEMO_EMAIL);
    expect(devMember).toBeTruthy();
    expect(adminMember).toBeTruthy();

    // 1. Developer starts IN_FLOW
    const focusRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/focus-sessions`,
      {
        headers: { Authorization: `Bearer ${devToken}` },
        data: { durationMinutes: 60 },
      },
    );
    expect(focusRes.ok()).toBeTruthy();

    // 2. Admin sends LOW interrupt -> held in Digest Queue
    const lowRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/interrupts`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: {
          targetUserId: devMember?.userId,
          urgency: 'LOW',
          isOverride: false,
          message: 'Non-urgent PR review request',
        },
      },
    );
    expect(lowRes.ok()).toBeTruthy();
    expect((await lowRes.json()).data.status).toBe('QUEUED_FOR_DIGEST');

    // 3. Admin sends Override -> bypasses firewall
    const overrideRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/interrupts`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: {
          targetUserId: devMember?.userId,
          urgency: 'CRITICAL',
          isOverride: true,
          message: 'Production incident override',
        },
      },
    );
    expect(overrideRes.ok()).toBeTruthy();
    const overrideInterrupt = (await overrideRes.json()).data;

    // 4. Developer flags abuse -> deducts 25 points from Admin's trustScore
    const flagRes = await request.post(
      `${API_BASE}/workspaces/${workspaceId}/interrupts/${overrideInterrupt.id}/flag-abuse`,
      { headers: { Authorization: `Bearer ${devToken}` } },
    );
    expect(flagRes.ok()).toBeTruthy();
    const flagData = (await flagRes.json()).data;
    expect(flagData.senderNewTrustScore).toBe(
      Math.max(0, (adminMember?.trustScore ?? 100) - 25),
    );
  });
});
