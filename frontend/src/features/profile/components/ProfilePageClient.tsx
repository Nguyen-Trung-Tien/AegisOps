'use client';

import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiClientError } from '@/lib/api/client';
import { AUTH_ME_QUERY_KEY, useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  KeyRound,
  Laptop,
  Loader2,
  ShieldCheck,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  type TotpSetupPayload,
  useActiveSessions,
  useFocusPreferences,
  useRevokeSessionMutation,
  useSetupTotpMutation,
  useUpdateFocusPreferencesMutation,
  useVerifyTotpMutation,
} from '../api/profile-api';

const TABS = ['security', 'sessions', 'preferences'] as const;

export function ProfilePageClient() {
  const t = useTranslations('profile');
  const tErrors = useTranslations('errors');
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [tab, setTab] = useQueryState(
    'tab',
    parseAsStringLiteral(TABS).withDefault('security'),
  );

  const sessionsQuery = useActiveSessions();
  const revokeMutation = useRevokeSessionMutation();
  const setupTotpMutation = useSetupTotpMutation();
  const verifyTotpMutation = useVerifyTotpMutation();
  const prefsQuery = useFocusPreferences();
  const updatePrefsMutation = useUpdateFocusPreferencesMutation();

  const [totpSetup, setTotpSetup] = useState<TotpSetupPayload | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [durationMin, setDurationMin] = useState<60 | 120 | 180>(60);
  const [interruptLimit, setInterruptLimit] = useState(2);

  useEffect(() => {
    if (prefsQuery.data) {
      setDurationMin(prefsQuery.data.defaultFocusDurationMin as 60 | 120 | 180);
      setInterruptLimit(prefsQuery.data.defaultInterruptLimit);
    }
  }, [prefsQuery.data]);

  const handleStartTotpSetup = () => {
    setupTotpMutation.mutate(undefined, {
      onSuccess: (payload) => {
        setTotpSetup(payload);
        setVerifyCode('');
      },
      onError: (err) => {
        const code =
          err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
        toast.error(tErrors.has(code) ? tErrors(code) : code);
      },
    });
  };

  const handleVerifyTotp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(verifyCode)) return;
    verifyTotpMutation.mutate(verifyCode, {
      onSuccess: async () => {
        toast.success(t('security.enabledToast'));
        setTotpSetup(null);
        setVerifyCode('');
        await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      },
      onError: (err) => {
        const code =
          err instanceof ApiClientError ? err.code : 'JIT_TOTP_INVALID';
        toast.error(tErrors.has(code) ? tErrors(code) : code);
      },
    });
  };

  const handleCopySecret = async () => {
    if (!totpSetup?.secret) return;
    await navigator.clipboard.writeText(totpSetup.secret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 1800);
  };

  const handleSavePrefs = (e: React.FormEvent) => {
    e.preventDefault();
    updatePrefsMutation.mutate(
      {
        defaultFocusDurationMin: durationMin,
        defaultInterruptLimit: interruptLimit,
      },
      {
        onSuccess: () => toast.success(t('preferences.savedToast')),
        onError: (err) => {
          const code =
            err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
          toast.error(tErrors.has(code) ? tErrors(code) : code);
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t('title')}
          </h1>
          <p className="text-sm text-text-secondary">
            {user?.fullName} •{' '}
            <span className="font-mono text-xs">{user?.email}</span>
          </p>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-lg border border-border-subtle bg-surface p-1">
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => void setTab(item)}
            className={cn(
              'cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
              tab === item
                ? 'bg-accent-primary/15 text-accent-primary'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            {t(`tabs.${item}`)}
          </button>
        ))}
      </div>

      {/* Tab 1: Security & 2FA */}
      {tab === 'security' ? (
        <Card className="border-border-subtle bg-surface">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-5 w-5 text-accent-primary"
                  strokeWidth={1.75}
                />
                <CardTitle>{t('security.title')}</CardTitle>
              </div>
              <Badge variant={user?.totpEnabled ? 'success' : 'warning'}>
                {user?.totpEnabled
                  ? t('security.enabled')
                  : t('security.disabled')}
              </Badge>
            </div>
            <CardDescription>{t('security.description')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!totpSetup ? (
              <Button
                onClick={handleStartTotpSetup}
                disabled={setupTotpMutation.isPending}
              >
                {setupTotpMutation.isPending ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    strokeWidth={1.75}
                  />
                ) : (
                  <KeyRound className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span>
                  {user?.totpEnabled
                    ? t('security.reconfigure2fa')
                    : t('security.setup2fa')}
                </span>
              </Button>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                <div className="flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-canvas p-6">
                  <div className="rounded-lg bg-white p-3">
                    <QRCodeSVG value={totpSetup.otpauthUrl} size={168} />
                  </div>
                  <p className="mt-3 text-xs text-text-secondary">
                    {t('security.scanHint')}
                  </p>
                </div>

                <form onSubmit={handleVerifyTotp} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>{t('security.secretLabel')}</Label>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 truncate rounded-md border border-border-subtle bg-elevated px-3 py-2 font-mono text-xs">
                        {totpSetup.secret}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => void handleCopySecret()}
                        aria-label={t('security.copySecret')}
                      >
                        {copiedSecret ? (
                          <Check className="h-4 w-4 text-status-success" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="verify-totp">
                      {t('security.verifyCodeLabel')}
                    </Label>
                    <Input
                      id="verify-totp"
                      inputMode="numeric"
                      maxLength={6}
                      value={verifyCode}
                      onChange={(e) =>
                        setVerifyCode(
                          e.target.value.replace(/\D/g, '').slice(0, 6),
                        )
                      }
                      placeholder="000000"
                      className="font-mono text-base tracking-[0.35em] tabular-nums"
                    />
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setTotpSetup(null)}
                    >
                      {t('security.cancel')}
                    </Button>
                    <Button
                      type="submit"
                      disabled={
                        verifyTotpMutation.isPending || verifyCode.length !== 6
                      }
                    >
                      {verifyTotpMutation.isPending ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          strokeWidth={1.75}
                        />
                      ) : null}
                      <span>{t('security.activate')}</span>
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Tab 2: Active Sessions */}
      {tab === 'sessions' ? (
        <Card className="border-border-subtle bg-surface">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Laptop
                className="h-5 w-5 text-accent-primary"
                strokeWidth={1.75}
              />
              <span>{t('sessions.title')}</span>
            </CardTitle>
            <CardDescription>{t('sessions.description')}</CardDescription>
          </CardHeader>
          <CardContent>
            {sessionsQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : sessionsQuery.isError ? (
              <ErrorState
                error={sessionsQuery.error}
                onRetry={() => void sessionsQuery.refetch()}
              />
            ) : (sessionsQuery.data ?? []).length === 0 ? (
              <EmptyState
                icon={Laptop}
                title={t('sessions.emptyTitle')}
                description={t('sessions.emptyDescription')}
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border-subtle">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border-subtle bg-elevated text-xs text-text-secondary">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">
                        {t('sessions.columns.device')}
                      </th>
                      <th className="px-4 py-2.5 font-medium">
                        {t('sessions.columns.ip')}
                      </th>
                      <th className="px-4 py-2.5 font-medium">
                        {t('sessions.columns.createdAt')}
                      </th>
                      <th className="px-4 py-2.5 text-right font-medium">
                        {t('sessions.columns.actions')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {(sessionsQuery.data ?? []).map((session) => (
                      <tr key={session.id} className="hover:bg-elevated/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="max-w-[260px] truncate text-xs font-medium">
                              {session.userAgent ?? t('sessions.unknownDevice')}
                            </span>
                            {session.isCurrent ? (
                              <Badge variant="success">
                                {t('sessions.currentSession')}
                              </Badge>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-text-secondary">
                          {session.ipAddress ?? '—'}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-text-secondary">
                          {new Date(session.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {!session.isCurrent ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-status-danger hover:text-status-danger"
                              disabled={revokeMutation.isPending}
                              onClick={() => revokeMutation.mutate(session.id)}
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                              <span>{t('sessions.revoke')}</span>
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Tab 3: Focus Preferences */}
      {tab === 'preferences' ? (
        <Card className="border-border-subtle bg-surface">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sliders
                className="h-5 w-5 text-accent-primary"
                strokeWidth={1.75}
              />
              <span>{t('preferences.title')}</span>
            </CardTitle>
            <CardDescription>{t('preferences.description')}</CardDescription>
          </CardHeader>
          <CardContent>
            {prefsQuery.isLoading ? (
              <Skeleton className="h-36 w-full" />
            ) : (
              <form onSubmit={handleSavePrefs} className="max-w-md space-y-5">
                <div className="space-y-2">
                  <Label>{t('preferences.defaultDuration')}</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {([60, 120, 180] as const).map((min) => (
                      <button
                        key={min}
                        type="button"
                        onClick={() => setDurationMin(min)}
                        className={cn(
                          'cursor-pointer rounded-lg border px-3 py-2 font-mono text-sm tabular-nums transition-colors',
                          durationMin === min
                            ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                            : 'border-border-subtle bg-elevated text-text-secondary hover:text-text-primary',
                        )}
                      >
                        {min}m
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="interrupt-limit">
                    {t('preferences.defaultInterruptLimit')}
                  </Label>
                  <Input
                    id="interrupt-limit"
                    type="number"
                    min={0}
                    max={10}
                    value={interruptLimit}
                    onChange={(e) =>
                      setInterruptLimit(
                        Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                      )
                    }
                    className="font-mono tabular-nums"
                  />
                </div>

                <Button type="submit" disabled={updatePrefsMutation.isPending}>
                  {updatePrefsMutation.isPending ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      strokeWidth={1.75}
                    />
                  ) : null}
                  <span>{t('preferences.save')}</span>
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
