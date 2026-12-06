// Example: Exact-Second Delayed Job Scheduling for JIT Grant Revocation
import type { Queue } from 'bullmq';

export async function scheduleJitExpiry(
  queue: Queue,
  grantId: string,
  workspaceId: string,
  expiresAt: Date,
): Promise<void> {
  const delayMs = Math.max(0, expiresAt.getTime() - Date.now());
  await queue.add(
    'expire-jit-grant',
    { grantId, workspaceId },
    {
      jobId: `jit-expire-${grantId}`,
      delay: delayMs,
      removeOnComplete: true,
    },
  );
}
