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
import { AlertTriangle, Send, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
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

  const isOverrideBlocked =
    myTrustScore < 50 ||
    (myOverrideBlockedUntil !== null &&
      new Date(myOverrideBlockedUntil).getTime() > Date.now());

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
          <span className={cn('font-mono font-semibold', trustTextColor)}>
            {myTrustScore} / 100
          </span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface">
          <div
            className={cn('h-full rounded-full transition-all', trustBarColor)}
            style={{ width: `${myTrustScore}%` }}
          />
        </div>
        {isOverrideBlocked && myOverrideBlockedUntil ? (
          <p className="mt-1.5 text-xs text-status-danger">
            {t('trustScoreBlocked', {
              date: new Date(myOverrideBlockedUntil).toLocaleDateString(),
            })}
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
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              {...form.register('isOverride')}
              className="mt-0.5 h-4 w-4 rounded border-border-strong accent-amber-500"
            />
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-sm font-medium text-amber-300">
                <AlertTriangle className="h-4 w-4" />
                <span>{t('overrideToggle')}</span>
              </div>
              <p className="text-xs text-text-secondary">{t('overrideHint')}</p>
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
