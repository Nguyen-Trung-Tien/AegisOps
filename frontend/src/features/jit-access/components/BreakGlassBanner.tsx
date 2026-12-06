'use client';

import { ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { JitGrantItem } from '../api/jit-access-api';
import { LiveCountdownBar } from './LiveCountdownBar';

interface BreakGlassBannerProps {
  activeBreakGlassGrants: JitGrantItem[];
}

export function BreakGlassBanner({
  activeBreakGlassGrants,
}: BreakGlassBannerProps) {
  const t = useTranslations('jitAccess');

  if (activeBreakGlassGrants.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      {activeBreakGlassGrants.map((grant) => (
        <div
          key={grant.id}
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm"
        >
          <div className="flex items-center gap-3">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
            </span>
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-red-300">
                {t('banner.title')}
              </span>
              <span className="text-text-secondary">
                {t('banner.byLabel')}:{' '}
                <strong className="text-text-primary">
                  {grant.userFullName}
                </strong>
              </span>
              <span className="text-text-secondary">
                {t('banner.assetLabel')}:{' '}
                <code className="font-mono text-xs text-red-300">
                  {grant.assetCode}
                </code>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LiveCountdownBar
              startsAtIso={grant.startsAt}
              expiresAtIso={grant.expiresAt}
              compact
            />
            <span className="text-xs text-red-300">
              {t('banner.remaining')}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
