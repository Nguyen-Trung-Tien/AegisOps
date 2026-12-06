'use client';

import { HoldToConfirmButton } from '@/components/shared/HoldToConfirmButton';
import { Button } from '@/components/ui/button';
import { useAssetsList } from '@/features/assets/api/assets-api';
import { ApiClientError } from '@/lib/api/client';
import { AUTH_ME_QUERY_KEY, useAuth } from '@/lib/auth/auth-context';
import * as Dialog from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import { KeyRound, ShieldAlert, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  useActivateBreakGlassMutation,
  useTotpSetupMutation,
  useTotpVerifyMutation,
} from '../api/jit-access-api';

interface BreakGlassModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
}

export function BreakGlassModal({
  open,
  onOpenChange,
  workspaceId,
}: BreakGlassModalProps) {
  const t = useTranslations('jitAccess');
  const tErrors = useTranslations('errors');
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: assetsData } = useAssetsList({ workspaceId, limit: 100 });
  const assets = assetsData?.items ?? [];
  const activateMutation = useActivateBreakGlassMutation(workspaceId);
  const setupTotpMutation = useTotpSetupMutation();
  const verifyTotpMutation = useTotpVerifyMutation();

  const [assetId, setAssetId] = useState('');
  const [reason, setReason] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>([
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  const [setupData, setSetupData] = useState<{
    secret: string;
    otpauthUrl: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!open) {
      setReason('');
      setOtpDigits(['', '', '', '', '', '']);
      setSetupData(null);
      setVerifyCode('');
    } else if (!assetId && assets.length > 0 && assets[0]) {
      setAssetId(assets[0].id);
    }
  }, [open, assets, assetId]);

  const totpCode = otpDigits.join('');
  const isFormValid =
    Boolean(assetId) &&
    reason.trim().length >= 20 &&
    /^\d{6}$/.test(totpCode) &&
    Boolean(user?.totpEnabled);

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = [...otpDigits];
      chars.forEach((ch, offset) => {
        if (index + offset < 6) {
          next[index + offset] = ch;
        }
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, index + chars.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleSetupTotp = async () => {
    try {
      const res = await setupTotpMutation.mutateAsync();
      setSetupData(res);
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  const handleVerifyTotp = async () => {
    try {
      await verifyTotpMutation.mutateAsync(verifyCode);
      await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      setSetupData(null);
      setVerifyCode('');
      toast.success(t('modal.totpEnabledSuccess'));
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  const handleActivate = async () => {
    if (!isFormValid) return;
    try {
      await activateMutation.mutateAsync({
        assetId,
        breakGlassReason: reason.trim(),
        totpCode,
      });
      toast.success(t('toast.breakGlassActivated'));
      onOpenChange(false);
    } catch (err) {
      const code =
        err instanceof ApiClientError ? err.code : 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border border-red-500/25 bg-surface shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-4">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 shrink-0 text-red-500" />
              <Dialog.Title className="text-base font-semibold text-text-primary">
                {t('modal.title')}
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-md p-1 text-text-secondary hover:bg-elevated hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <Dialog.Description className="text-xs leading-relaxed text-text-secondary">
              {t('modal.description')}
            </Dialog.Description>

            {!user?.totpEnabled ? (
              <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
                <div className="flex items-start gap-2 text-amber-300">
                  <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{t('modal.totpSetupRequired')}</p>
                </div>

                {!setupData ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleSetupTotp}
                    disabled={setupTotpMutation.isPending}
                  >
                    {t('actions.setupTotp')}
                  </Button>
                ) : (
                  <div className="space-y-2.5">
                    <div>
                      <p className="mb-1 text-text-secondary">
                        {t('modal.totpSecretLabel')}
                      </p>
                      <code className="block break-all rounded bg-canvas px-2.5 py-1.5 font-mono text-xs text-text-primary">
                        {setupData.secret}
                      </code>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={verifyCode}
                        onChange={(e) =>
                          setVerifyCode(e.target.value.replace(/\D/g, ''))
                        }
                        placeholder={t('modal.totpVerifyPlaceholder')}
                        className="flex-1 rounded-md border border-border-subtle bg-canvas px-3 py-1.5 font-mono text-sm text-text-primary focus:border-accent-primary focus:outline-none"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          verifyCode.length !== 6 ||
                          verifyTotpMutation.isPending
                        }
                        onClick={handleVerifyTotp}
                      >
                        {t('actions.verifyTotp')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="break-glass-asset"
                className="text-xs font-medium text-text-secondary"
              >
                {t('modal.assetLabel')}
              </label>
              <select
                id="break-glass-asset"
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
              >
                <option value="">{t('modal.assetPlaceholder')}</option>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.code} — {asset.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="break-glass-reason"
                  className="font-medium text-text-secondary"
                >
                  {t('modal.reasonLabel')}
                </label>
                <span className="font-mono tabular-nums text-text-secondary">
                  {reason.trim().length}/20+
                </span>
              </div>
              <textarea
                id="break-glass-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('modal.reasonPlaceholder')}
                className="w-full rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus:border-accent-primary focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="break-glass-otp-0"
                className="text-xs font-medium text-text-secondary"
              >
                {t('modal.totpLabel')}
              </label>
              <div className="grid grid-cols-6 gap-2">
                {(['0', '1', '2', '3', '4', '5'] as const).map(
                  (slot, index) => (
                    <input
                      key={slot}
                      id={`break-glass-otp-${slot}`}
                      ref={(el) => {
                        otpRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpDigits[index] ?? ''}
                      onChange={(e) => handleOtpChange(index, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      className="h-11 rounded-lg border border-border-subtle bg-elevated text-center font-mono text-lg font-semibold text-text-primary focus:border-red-500 focus:outline-none"
                    />
                  ),
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border-subtle px-5 py-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              {t('actions.cancel')}
            </Button>
            <HoldToConfirmButton
              disabled={!isFormValid || activateMutation.isPending}
              holdingLabel={t('actions.holding')}
              onConfirm={handleActivate}
            >
              <ShieldAlert className="h-4 w-4" />
              {t('actions.holdToConfirm')}
            </HoldToConfirmButton>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
