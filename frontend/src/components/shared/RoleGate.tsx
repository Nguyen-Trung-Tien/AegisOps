'use client';

import { type WorkspaceRole, useAuth } from '@/lib/auth/auth-context';
import type { ReactNode } from 'react';

interface RoleGateProps {
  allowedRoles: readonly WorkspaceRole[];
  children: ReactNode;
  fallback?: ReactNode;
}

export function RoleGate({
  allowedRoles,
  children,
  fallback = null,
}: RoleGateProps) {
  const { activeWorkspace } = useAuth();
  if (!activeWorkspace || !allowedRoles.includes(activeWorkspace.role)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}
