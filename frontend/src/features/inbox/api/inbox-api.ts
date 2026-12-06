'use client';

import { useChangeRequestsList } from '@/features/change-requests/api/change-requests-api';
import {
  useAcknowledgeInterruptMutation,
  useInterruptsList,
  useResolveInterruptMutation,
} from '@/features/firewall/api/firewall-api';
import { useHandoversList } from '@/features/handovers/api/handovers-api';
import { useJitGrantsList } from '@/features/jit-access/api/jit-access-api';
import { useMemo } from 'react';

export function useInboxData(workspaceId: string, currentUserId: string) {
  const crsQuery = useChangeRequestsList({
    workspaceId,
    status: 'PENDING_APPROVAL',
  });
  const handoversQuery = useHandoversList(workspaceId);
  const jitQuery = useJitGrantsList(workspaceId, {});
  const interruptsQuery = useInterruptsList(workspaceId);

  const pendingCrsForMe = useMemo(
    () =>
      (crsQuery.data ?? []).filter(
        (cr) =>
          cr.status === 'PENDING_APPROVAL' && cr.createdBy !== currentUserId,
      ),
    [crsQuery.data, currentUserId],
  );

  const pendingHandoversForMe = useMemo(
    () =>
      (handoversQuery.data ?? []).filter((h) => {
        if (h.status === 'COMPLETED') return false;
        return h.fromUserId === currentUserId || h.toUserId === currentUserId;
      }),
    [handoversQuery.data, currentUserId],
  );

  const breakGlassPendingReview = useMemo(
    () =>
      (jitQuery.data ?? []).filter(
        (g) => g.grantType === 'BREAK_GLASS' && !g.postHocReviewedBy,
      ),
    [jitQuery.data],
  );

  const deliveredDigests = useMemo(
    () =>
      (interruptsQuery.data?.items ?? []).filter(
        (item) =>
          item.targetUserId === currentUserId &&
          (item.status === 'QUEUED_FOR_DIGEST' ||
            item.status === 'DELIVERED' ||
            item.status === 'ACKNOWLEDGED'),
      ),
    [interruptsQuery.data, currentUserId],
  );

  const actionRequiredCount =
    pendingCrsForMe.length +
    pendingHandoversForMe.length +
    breakGlassPendingReview.length;

  return {
    pendingCrsForMe,
    pendingHandoversForMe,
    breakGlassPendingReview,
    deliveredDigests,
    actionRequiredCount,
    isLoading:
      crsQuery.isLoading ||
      handoversQuery.isLoading ||
      jitQuery.isLoading ||
      interruptsQuery.isLoading,
    refetchAll: () => {
      void crsQuery.refetch();
      void handoversQuery.refetch();
      void jitQuery.refetch();
      void interruptsQuery.refetch();
    },
  };
}

export { useAcknowledgeInterruptMutation, useResolveInterruptMutation };
