'use client';

import { Button } from '@/components/ui/button';
import { ApiClientError } from '@/lib/api/client';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const tErrors = useTranslations('errors');
  const tActions = useTranslations('actions');

  const code =
    error instanceof ApiClientError ? error.code : 'INTERNAL_SERVER_ERROR';
  const message = tErrors.has(code)
    ? tErrors(code)
    : tErrors('INTERNAL_SERVER_ERROR');

  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-status-danger/30 bg-status-danger/5 px-6 py-10 text-center"
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-status-danger/15 text-status-danger">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <p className="font-mono text-xs text-status-danger">{code}</p>
      <p className="mt-1 max-w-md text-sm text-text-primary">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RotateCcw className="h-3.5 w-3.5" />
          {tActions('retry')}
        </Button>
      ) : null}
    </div>
  );
}
