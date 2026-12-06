'use client';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiClientError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import {
  Check,
  CheckCheck,
  ExternalLink,
  Flag,
  Inbox,
  Send,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  type InterruptItem,
  useAcknowledgeInterruptMutation,
  useFlagAbuseMutation,
  useResolveInterruptMutation,
} from '../api/firewall-api';

interface IncomingInterruptsListProps {
  workspaceId: string;
  items: InterruptItem[];
  direction: 'incoming' | 'outgoing';
  onDirectionChange: (dir: 'incoming' | 'outgoing') => void;
}

export function IncomingInterruptsList({
  workspaceId,
  items,
  direction,
  onDirectionChange,
}: IncomingInterruptsListProps) {
  const t = useTranslations('firewall.list');
  const tStatuses = useTranslations('firewall.statuses');
  const tErrors = useTranslations('errors');

  const [flagTargetId, setFlagTargetId] = useState<string | null>(null);

  const ackMutation = useAcknowledgeInterruptMutation(workspaceId);
  const resolveMutation = useResolveInterruptMutation(workspaceId);
  const flagAbuseMutation = useFlagAbuseMutation(workspaceId);

  const handleAck = async (id: string) => {
    try {
      await ackMutation.mutateAsync(id);
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  const handleResolve = async (id: string) => {
    try {
      await resolveMutation.mutateAsync(id);
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  const handleConfirmFlag = async () => {
    if (!flagTargetId) return;
    try {
      const result = await flagAbuseMutation.mutateAsync(flagTargetId);
      toast.success(t('flaggedSuccess', { score: result.nextTrustScore }));
      setFlagTargetId(null);
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  const priorityBadgeVariant = (priority: InterruptItem['priority']) => {
    if (priority === 'CRITICAL') return 'danger';
    if (priority === 'HIGH') return 'warning';
    return 'secondary';
  };

  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-text-primary">
          {t('title')}
        </h2>

        <div className="flex items-center rounded-lg border border-border-subtle bg-elevated p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onDirectionChange('incoming')}
            className={cn(
              'flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors',
              direction === 'incoming'
                ? 'bg-surface text-text-primary shadow-xs'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            <Inbox className="h-3.5 w-3.5" />
            {t('tabIncoming')}
          </button>
          <button
            type="button"
            onClick={() => onDirectionChange('outgoing')}
            className={cn(
              'flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors',
              direction === 'outgoing'
                ? 'bg-surface text-text-primary shadow-xs'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            <Send className="h-3.5 w-3.5" />
            {t('tabOutgoing')}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title={
            direction === 'incoming' ? t('emptyIncoming') : t('emptyOutgoing')
          }
          description=""
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-border-subtle bg-elevated p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={priorityBadgeVariant(item.priority)}>
                      {item.priority}
                    </Badge>
                    {item.isOverride ? (
                      <Badge variant="danger">{t('overrideBadge')}</Badge>
                    ) : null}
                    {item.abuseFlagged ? (
                      <Badge variant="danger">{t('flaggedBadge')}</Badge>
                    ) : null}
                    <Badge variant="outline">{tStatuses(item.status)}</Badge>
                  </div>
                  <p className="text-sm font-medium text-text-primary">
                    {item.title}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {direction === 'incoming'
                      ? `${t('from')}: ${item.senderName} (${item.senderEmail})`
                      : `${t('to')}: ${item.targetName} (${item.targetEmail})`}
                    {' • '}
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>

                {item.contextUrl ? (
                  <a
                    href={item.contextUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-accent-primary hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Link
                  </a>
                ) : null}
              </div>

              {direction === 'incoming' ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {item.status === 'DELIVERED' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleAck(item.id)}
                      disabled={ackMutation.isPending}
                      className="h-7 gap-1 text-xs"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {t('acknowledge')}
                    </Button>
                  ) : null}

                  {item.status === 'DELIVERED' ||
                  item.status === 'ACKNOWLEDGED' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleResolve(item.id)}
                      disabled={resolveMutation.isPending}
                      className="h-7 gap-1 text-xs"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      {t('resolve')}
                    </Button>
                  ) : null}

                  {item.isOverride && !item.abuseFlagged ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setFlagTargetId(item.id)}
                      disabled={flagAbuseMutation.isPending}
                      className="h-7 gap-1 text-xs"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      {t('flagAbuse')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(flagTargetId)}
        onOpenChange={(open) => {
          if (!open) setFlagTargetId(null);
        }}
        title={t('flagAbuseConfirmTitle')}
        description={t('flagAbuseConfirmDesc')}
        destructive
        isLoading={flagAbuseMutation.isPending}
        onConfirm={() => void handleConfirmFlag()}
      />
    </section>
  );
}
