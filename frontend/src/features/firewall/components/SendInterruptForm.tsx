'use client';

import { HoldToConfirmButton } from '@/components/shared/HoldToConfirmButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Lock, Send, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  type MemberFocusStatus,
  useCreateInterruptMutation,
} from '../api/firewall-api';

const SendInterruptSchema = z.object({
  targetUserId: z.string().uuid(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  title: z.string().trim().min(3).max(200),
  contextUrl: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^https?:\/\/.+/.test(val), 'Must be a valid URL'),
  isOverride: z.boolean(),
});

type SendInterruptFormValues = z.infer<typeof SendInterruptSchema>;

interface SendInterruptFormProps {
  workspaceId: string;
  members: MemberFocusStatus[];
  myTrustScore: number;
  myOverrideBlockedUntil: string | null;
}

export function SendInterruptForm({
  workspaceId,
  members,
  myTrustScore,
  myOverrideBlockedUntil,
}: SendInterruptFormProps) {
  const t = useTranslations('firewall.sendForm');
  const tPriorities = useTranslations('firewall.priorities');
  const tErrors = useTranslations('errors');
  const { user } = useAuth();

  const createMutation = useCreateInterruptMutation(workspaceId);
  const selectableMembers = members.filter((m) => m.userId !== user?.id);

  const form = useForm<SendInterruptFormValues>({
    resolver: zodResolver(SendInterruptSchema),
    defaultValues: {
      targetUserId: selectableMembers[0]?.userId ?? '',
      priority: 'LOW',
      title: '',
      contextUrl: '',
      isOverride: false,
    },
  });

  const selectedTargetId = form.watch('targetUserId');
  const isOverride = form.watch('isOverride');
  const selectedTarget = selectableMembers.find(
    (m) => m.userId === selectedTargetId,
  );

  const trustBarColor =
    myTrustScore >= 75
      ? 'bg-emerald-500'
      : myTrustScore >= 50
        ? 'bg-amber-500'
        : 'bg-status-danger';

  const trustTextColor =
    myTrustScore >= 75
      ? 'text-emerald-400'
      : myTrustScore >= 50
        ? 'text-amber-400'
        : 'text-status-danger';

  const [nowMs, setNowMs] = useState(() => Date.now());

  const blockedUntilMs = myOverrideBlockedUntil
    ? new Date(myOverrideBlockedUntil).getTime()
    : 0;
  const hasActiveBlockTimer = blockedUntilMs > nowMs;

  useEffect(() => {
    if (!hasActiveBlockTimer) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasActiveBlockTimer]);

  const remainingBlockLabel = (() => {
    if (!hasActiveBlockTimer) return null;
    const diffSec = Math.max(0, Math.floor((blockedUntilMs - nowMs) / 1000));
    const days = Math.floor(diffSec / 86400);
    const hours = Math.floor((diffSec % 86400) / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const secs = diffSec % 60;
    const hms = [hours, mins, secs]
      .map((v) => String(v).padStart(2, '0'))
      .join(':');
    return days > 0 ? `${days}d ${hms}` : hms;
  })();

  const isOverrideBlocked = myTrustScore < 50 || hasActiveBlockTimer;

  const onSubmit = async (values: SendInterruptFormValues) => {
    try {
      const created = await createMutation.mutateAsync({
        targetUserId: values.targetUserId,
        priority: values.priority,
        title: values.title,
        contextUrl: values.contextUrl ? values.contextUrl : null,
        isOverride: values.isOverride,
      });
      toast.success(
        created.status === 'QUEUED_FOR_DIGEST'
          ? t('queuedSuccess')
          : t('deliveredSuccess'),
      );
      form.reset({
        ...values,
        title: '',
        contextUrl: '',
        isOverride: false,
      });
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-text-primary">
          {t('title')}
        </h2>
      </div>

      {/* Sender Trust Score Meter */}
      <div className="mb-4 rounded-lg border border-border-subtle bg-elevated p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-text-secondary">{t('trustScoreLabel')}</span>
          <span
            className={cn(
              'font-mono font-semibold tabular-nums',
              trustTextColor,
            )}
          >
            {myTrustScore} / 100
          </span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface">
          <div
            className={cn('h-full rounded-full transition-all', trustBarColor)}
            style={{ width: `${myTrustScore}%` }}
          />
        </div>
        {isOverrideBlocked ? (
          <p className="mt-2 flex items-center gap-1.5 font-mono text-xs tabular-nums text-status-danger">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              {remainingBlockLabel
                ? t('trustScoreBlockedCountdown', {
                    remaining: remainingBlockLabel,
                  })
                : t('trustScoreLowLock')}
            </span>
          </p>
        ) : null}
      </div>

      <form
        onSubmit={form.handleSubmit((v) => void onSubmit(v))}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="fw-target">{t('targetLabel')}</Label>
          <select
            id="fw-target"
            {...form.register('targetUserId')}
            className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary"
          >
            <option value="">{t('targetPlaceholder')}</option>
            {selectableMembers.map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.fullName} ({member.role}) — {member.status}
              </option>
            ))}
          </select>
          {selectedTarget ? (
            <div className="flex items-center gap-2 pt-1">
              <Badge
                variant={
                  selectedTarget.status === 'IN_FLOW' ? 'default' : 'success'
                }
                className={cn(
                  'font-mono text-[11px]',
                  selectedTarget.status === 'IN_FLOW' &&
                    'border-indigo-500/40 bg-indigo-500/20 text-indigo-300',
                )}
              >
                {selectedTarget.status === 'IN_FLOW' && selectedTarget.endsAt
                  ? t('targetInFlow', {
                      time: new Date(selectedTarget.endsAt).toLocaleTimeString(
                        [],
                        { hour: '2-digit', minute: '2-digit' },
                      ),
                    })
                  : t('targetAvailable')}
              </Badge>
            </div>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="fw-priority">{t('priorityLabel')}</Label>
          <select
            id="fw-priority"
            {...form.register('priority')}
            className="h-9 w-full rounded-md border border-border-subtle bg-elevated px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary"
          >
            {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((p) => (
              <option key={p} value={p}>
                {tPriorities(p)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="fw-title">{t('titleLabel')}</Label>
          <Input
            id="fw-title"
            placeholder={t('titlePlaceholder')}
            {...form.register('title')}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="fw-url">{t('contextUrlLabel')}</Label>
          <Input
            id="fw-url"
            placeholder={t('contextUrlPlaceholder')}
            {...form.register('contextUrl')}
          />
        </div>

        {/* Emergency Override Toggle */}
        <div
          className={cn(
            'rounded-lg border p-3',
            isOverrideBlocked
              ? 'border-status-danger/30 bg-status-danger/5 opacity-75'
              : 'border-amber-500/30 bg-amber-500/10',
          )}
        >
          <label
            className={cn(
              'flex items-start gap-3',
              isOverrideBlocked ? 'cursor-not-allowed' : 'cursor-pointer',
            )}
          >
            <input
              type="checkbox"
              disabled={isOverrideBlocked}
              {...form.register('isOverride')}
              className="mt-0.5 h-4 w-4 rounded border-border-strong accent-amber-500 disabled:cursor-not-allowed"
            />
            <div className="space-y-0.5">
              <div
                className={cn(
                  'flex items-center gap-1.5 text-sm font-medium',
                  isOverrideBlocked ? 'text-status-danger' : 'text-amber-300',
                )}
              >
                {isOverrideBlocked ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <AlertTriangle className="h-4 w-4" />
                )}
                <span>{t('overrideToggle')}</span>
              </div>
              <p className="text-xs text-text-secondary">
                {isOverrideBlocked
                  ? remainingBlockLabel
                    ? t('trustScoreBlockedCountdown', {
                        remaining: remainingBlockLabel,
                      })
                    : t('trustScoreLowLock')
                  : t('overrideHint')}
              </p>
            </div>
          </label>
        </div>

        {isOverride ? (
          <HoldToConfirmButton
            onConfirm={() => {
              void form.handleSubmit((v) => void onSubmit(v))();
            }}
            disabled={createMutation.isPending || isOverrideBlocked}
            holdingLabel={t('overrideHolding')}
            className="w-full"
          >
            <ShieldAlert className="h-4 w-4" />
            {t('overrideHoldLabel')}
          </HoldToConfirmButton>
        ) : (
          <Button
            type="submit"
            disabled={createMutation.isPending || !selectedTargetId}
            className="w-full gap-2"
          >
            <Send className="h-4 w-4" />
            {t('submitButton')}
          </Button>
        )}
      </form>
    </section>
  );
}
