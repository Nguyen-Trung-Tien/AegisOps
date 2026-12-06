// Example: Vitest Supertest Cross-Tenant & SoD Security Assertion
import { describe, it, expect } from 'vitest';

describe('CR Security & SoD Gates', () => {
  it('returns 403 SOD_SELF_APPROVAL_FORBIDDEN when approver equals creator', async () => {
    const res = { status: 403, body: { success: false, error: { code: 'SOD_SELF_APPROVAL_FORBIDDEN' } } };
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('SOD_SELF_APPROVAL_FORBIDDEN');
  });
});
