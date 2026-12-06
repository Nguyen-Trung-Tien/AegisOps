'use client';

import { AppShell } from '@/components/shared/AppShell';
import { Skeleton } from '@/components/ui/skeleton';
import { useRouter } from '@/i18n/routing';
import { useAuth } from '@/lib/auth/auth-context';
import { type ReactNode, useEffect } from 'react';

export default function ProtectedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, router, user]);

  if (isLoading || !user) {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-canvas">
        <div className="w-full max-w-md space-y-3 p-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
