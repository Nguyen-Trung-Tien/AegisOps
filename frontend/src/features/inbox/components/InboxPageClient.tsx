'use client';

import { EmptyState } from '@/components/shared/EmptyState';
import { AnimatedTabs } from '@/components/shared/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/lib/auth/auth-context';
import { EASE_OUT_EXPO } from '@/lib/motion';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  ClipboardCheck,
  FileCode2,
  Inbox,
  ShieldAlert,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useEffect, useState } from 'react';
import {
  useAcknowledgeInterruptMutation,
  useInboxData,
  useResolveInterruptMutation,
} from '../api/inbox-api';

const TABS = ['action-required', 'digests'] as const;

function formatRemaining(deadlineIso: string, nowMs: number): string {
  const diffSec = Math.max(
    0,
    Math.floor((new Date(deadlineIso).getTime() - nowMs) / 1000),
  );
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function InboxPageClient() {
  const t = useTranslations('inbox');
  const { user, activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.workspaceId ?? '';
  const currentUserId = user?.id ?? '';

  const [tab, setTab] = useQueryState(
    'tab',
    parseAsStringLiteral(TABS).withDefault('action-required'),
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const inbox = useInboxData(workspaceId, currentUserId);
  const ackMutation = useAcknowledgeInterruptMutation(workspaceId);
  const resolveMutation = useResolveInterruptMutation(workspaceId);
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-sm text-text-secondary">{t('subtitle')}</p>
      </div>

      {/* Tabs */}
      <AnimatedTabs
        layoutId="inbox-tabs"
        value={tab}
        onValueChange={(next) => void setTab(next)}
        items={[
          {
            value: 'action-required',
            label: t('tabs.actionRequired'),
            badge:
              inbox.actionRequiredCount > 0 ? (
                <Badge
                  variant="danger"
                  className="font-mono text-[10px] tabular-nums"
                >
                  {inbox.actionRequiredCount}
                </Badge>
              ) : null,
          },
          {
            value: 'digests',
            label: t('tabs.digests'),
            badge:
              inbox.deliveredDigests.length > 0 ? (
                <Badge
                  variant="secondary"
                  className="font-mono text-[10px] tabular-nums"
                >
                  {inbox.deliveredDigests.length}
                </Badge>
              ) : null,
          },
        ]}
      />

      {inbox.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : tab === 'action-required' ? (
        inbox.actionRequiredCount === 0 ? (
          <EmptyState
            icon={Inbox}
            title={t('emptyActionTitle')}
            description={t('emptyActionDescription')}
          />
        ) : (
          <div className="space-y-6">
            {/* Group 1: Pending CR Approvals (SoD safe) */}
            {inbox.pendingCrsForMe.length > 0 ? (
              <Card className="border-border-subtle bg-surface">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <FileCode2
                      className="h-4 w-4 text-accent-primary"
                      strokeWidth={1.75}
                    />
                    <span>{t('groups.pendingCrs')}</span>
                    <Badge variant="outline" className="font-mono tabular-nums">
                      {inbox.pendingCrsForMe.length}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {inbox.pendingCrsForMe.map((cr) => (
                    <div
                      key={cr.id}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-border-subtle bg-elevated p-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-accent-primary">
                            {cr.code}
                          </span>
                          <Badge variant="warning">{cr.type}</Badge>
                        </div>
                        <p className="truncate text-sm font-medium">
                          {cr.title}
                        </p>
                      </div>
                      <Link href={`/change-requests/${cr.id}`}>
                        <Button size="sm" variant="outline" className="gap-1.5">
                          <span>{t('actions.reviewCr')}</span>
                          <ArrowRight
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                          />
                        </Button>
                      </Link>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}

            {/* Group 2: Handovers pending evidence / sign-off */}
            {inbox.pendingHandoversForMe.length > 0 ? (
              <Card className="border-border-subtle bg-surface">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <ClipboardCheck
                      className="h-4 w-4 text-status-warning"
                      strokeWidth={1.75}
                    />
                    <span>{t('groups.pendingHandovers')}</span>
                    <Badge variant="outline" className="font-mono tabular-nums">
                      {inbox.pendingHandoversForMe.length}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {inbox.pendingHandoversForMe.map((h) => (
                    <div
                      key={h.id}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-border-subtle bg-elevated p-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-text-secondary">
                            {h.assetCode}
                          </span>
                          <Badge variant="secondary">{h.status}</Badge>
                        </div>
                        <p className="truncate text-sm font-medium">
                          {h.assetName}
                        </p>
                      </div>
                      <Link href={`/handovers/${h.id}`}>
                        <Button size="sm" variant="outline" className="gap-1.5">
                          <span>{t('actions.openHandover')}</span>
                          <ArrowRight
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                          />
                        </Button>
                      </Link>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}

            {/* Group 3: Break-Glass 24h SLA Review */}
            {inbox.breakGlassPendingReview.length > 0 ? (
              <Card className="border-red-500/30 bg-surface">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm text-red-400">
                    <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                    <span>{t('groups.breakGlassSla')}</span>
                    <Badge variant="danger" className="font-mono tabular-nums">
                      {inbox.breakGlassPendingReview.length}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {inbox.breakGlassPendingReview.map((g) => {
                    const slaIso = new Date(
                      new Date(g.createdAt).getTime() + 24 * 3600 * 1000,
                    ).toISOString();
                    return (
                      <div
                        key={g.id}
                        className="flex flex-col justify-between gap-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-red-400">
                              {g.assetCode}
                            </span>
                            <span className="font-mono text-xs text-red-400 tabular-nums">
                              SLA {formatRemaining(slaIso, nowMs)}
                            </span>
                          </div>
                          <p className="truncate text-sm font-medium">
                            {g.userFullName} — {g.assetName}
                          </p>
                        </div>
                        <Link href="/jit-access?tab=review">
                          <Button
                            size="sm"
                            variant="destructive"
                            className="gap-1.5"
                          >
                            <span>{t('actions.reviewBreakGlass')}</span>
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                          </Button>
                        </Link>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            ) : null}
          </div>
        )
      ) : inbox.deliveredDigests.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={t('emptyDigestTitle')}
          description={t('emptyDigestDescription')}
        />
      ) : (
        <div className="space-y-2">
          <AnimatePresence mode="popLayout" initial={false}>
            {inbox.deliveredDigests.map((item) => (
              <motion.div
                key={item.id}
                layout={!shouldReduceMotion}
                initial={
                  shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: 20, scale: 0.98 }
                }
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
              >
                <Card className="border-border-subtle bg-surface">
                  <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{item.status}</Badge>
                        <span className="font-mono text-xs text-text-secondary tabular-nums">
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm font-medium">{item.title}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {item.status !== 'ACKNOWLEDGED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={ackMutation.isPending}
                          onClick={() => ackMutation.mutate(item.id)}
                        >
                          <CheckCheck
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                          />
                          <span>{t('actions.markRead')}</span>
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        disabled={resolveMutation.isPending}
                        onClick={() => resolveMutation.mutate(item.id)}
                      >
                        <span>{t('actions.resolve')}</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
