'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  useEndFocusMutation,
  useMyFocusStatus,
  useStartFocusMutation,
} from '@/features/firewall/api/firewall-api';
import { Link, usePathname, useRouter } from '@/i18n/routing';
import { useWorkspaceEvents } from '@/lib/api/use-workspace-events';
import { useAuth } from '@/lib/auth/auth-context';
import { useUiStore } from '@/lib/stores/ui-store';
import { cn } from '@/lib/utils';
import {
  Activity,
  Boxes,
  ChevronDown,
  ClipboardCheck,
  FileCode2,
  Flame,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Search,
  Shield,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { type ReactNode, useCallback, useEffect, useState, useTransition } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { Drawer } from 'vaul';
import { CommandPalette } from './CommandPalette';
import { DevRoleSwitcher } from './DevRoleSwitcher';
import { GlobalWarRoomBanner } from './GlobalWarRoomBanner';
import { SseStatusPill } from './SseStatusPill';

const NAV_ITEMS = [
  { key: 'dashboard', href: '/', icon: LayoutDashboard },
  { key: 'assets', href: '/assets', icon: Boxes },
  { key: 'handovers', href: '/handovers', icon: ClipboardCheck },
  { key: 'techDebt', href: '/tech-debt', icon: Flame },
  { key: 'changeRequests', href: '/change-requests', icon: FileCode2 },
  { key: 'jitAccess', href: '/jit-access', icon: KeyRound },
  { key: 'firewall', href: '/firewall', icon: Shield },
  {
    key: 'auditLogs',
    href: '/audit-logs',
    icon: ScrollText,
    roles: ['ADMIN_SECURITY', 'TECH_LEAD'] as const,
  },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const tNav = useTranslations('nav');
  const tTopbar = useTranslations('topbar');
  const tApp = useTranslations('app');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [isPendingLocale, startLocaleTransition] = useTransition();
  const { theme, setTheme } = useTheme();
  const { user, activeWorkspace, logout } = useAuth();

  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed);
  const minimalFocusMode = useUiStore((s) => s.minimalFocusMode);
  const setMinimalFocusMode = useUiStore((s) => s.setMinimalFocusMode);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);

  const workspaceId = activeWorkspace?.workspaceId ?? '';
  const { connected: sseConnected } = useWorkspaceEvents(workspaceId);
  const { data: focusStatus } = useMyFocusStatus(workspaceId);
  const startFocusMutation = useStartFocusMutation(workspaceId);
  const endFocusMutation = useEndFocusMutation(workspaceId);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const isInFlow =
    focusStatus?.status === 'IN_FLOW' && Boolean(focusStatus.session);
  const endsAtMs = focusStatus?.session?.endsAt
    ? new Date(focusStatus.session.endsAt).getTime()
    : 0;

  useEffect(() => {
    setMinimalFocusMode(isInFlow);
    if (isInFlow) {
      setSidebarCollapsed(true);
    }
  }, [isInFlow, setMinimalFocusMode, setSidebarCollapsed]);

  useEffect(() => {
    if (!isInFlow) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isInFlow]);

  const handleToggleFocus = useCallback(() => {
    if (!workspaceId) return;
    if (startFocusMutation.isPending || endFocusMutation.isPending) return;
    if (isInFlow) {
      endFocusMutation.mutate();
    } else {
      startFocusMutation.mutate({ durationMinutes: 60 });
    }
  }, [workspaceId, isInFlow, startFocusMutation, endFocusMutation]);

  useHotkeys('f', () => handleToggleFocus(), { enableOnFormTags: false }, [
    handleToggleFocus,
  ]);

  const remainingSeconds = isInFlow
    ? Math.max(0, Math.floor((endsAtMs - nowMs) / 1000))
    : 0;
  const formattedCountdown = (() => {
    const h = Math.floor(remainingSeconds / 3600);
    const m = Math.floor((remainingSeconds % 3600) / 60);
    const s = remainingSeconds % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  })();

  const switchLocale = (nextLocale: 'vi' | 'en') => {
    if (nextLocale === locale) return;
    startLocaleTransition(() => {
      router.replace(pathname, { locale: nextLocale, scroll: false });
    });
  };

  const renderNavLinks = (collapsed: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 space-y-1 px-2 py-3">
      {NAV_ITEMS.filter((item) => {
        if (!('roles' in item)) return true;
        return activeWorkspace
          ? (item.roles as readonly string[]).includes(activeWorkspace.role)
          : false;
      }).map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

        return (
          <Link
            key={item.key}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-accent-primary/15 text-accent-primary'
                : 'text-text-secondary hover:bg-elevated hover:text-text-primary',
              collapsed && 'justify-center px-2',
            )}
            title={collapsed ? tNav(item.key) : undefined}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed ? (
              <span className="truncate">{tNav(item.key)}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-dvh w-full overflow-x-clip bg-canvas text-text-primary">
      <CommandPalette />

      {/* Desktop Left Sidebar (z-30, 240px / 64px) */}
      <aside
        className={cn(
          'z-30 hidden shrink-0 flex-col border-r border-border-subtle bg-surface transition-[width,opacity] duration-200 md:flex',
          sidebarCollapsed ? 'w-16' : 'w-60',
          minimalFocusMode && 'opacity-40 hover:opacity-100',
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-border-subtle px-3">
          {!sidebarCollapsed ? (
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-5 w-5 text-accent-primary" />
              <span className="tracking-tight">{tApp('name')}</span>
            </Link>
          ) : (
            <ShieldCheck className="mx-auto h-5 w-5 text-accent-primary" />
          )}
          {!sidebarCollapsed ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              aria-label={tNav('collapseSidebar')}
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          ) : null}
        </div>

        {sidebarCollapsed ? (
          <div className="flex justify-center border-b border-border-subtle py-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              aria-label={tNav('expandSidebar')}
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
          </div>
        ) : null}

        {renderNavLinks(sidebarCollapsed)}

        <div className="space-y-2 border-t border-border-subtle p-2">
          <SseStatusPill
            connected={sseConnected}
            collapsed={sidebarCollapsed}
          />
          <DevRoleSwitcher collapsed={sidebarCollapsed} />
        </div>
      </aside>

      {/* Mobile Drawer (< 768px via vaul) */}
      <Drawer.Root
        open={mobileNavOpen}
        onOpenChange={setMobileNavOpen}
        direction="left"
      >
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60 md:hidden" />
          <Drawer.Content className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border-subtle bg-surface md:hidden">
            <Drawer.Title className="sr-only">{tNav('openMenu')}</Drawer.Title>
            <div className="flex h-14 items-center gap-2 border-b border-border-subtle px-4 font-semibold">
              <ShieldCheck className="h-5 w-5 text-accent-primary" />
              <span>{tApp('name')}</span>
            </div>
            {renderNavLinks(false, () => setMobileNavOpen(false))}
            <div className="space-y-2 border-t border-border-subtle p-3">
              <SseStatusPill connected={sseConnected} />
              <DevRoleSwitcher />
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Right Column: Topbar + Single Vertical Scroll Main Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar (56px, z-20) */}
        <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-surface/90 px-4 backdrop-blur-xs">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label={tNav('openMenu')}
            >
              <Menu className="h-5 w-5" />
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setCommandPaletteOpen(true)}
              className="h-8 gap-2 border-border-subtle bg-elevated px-2.5 text-xs text-text-secondary hover:text-text-primary"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {tTopbar('commandTrigger')}
              </span>
              <kbd className="rounded border border-border-strong bg-surface px-1.5 py-0.5 font-mono text-[10px]">
                Cmd+K
              </kbd>
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleFocus}
              disabled={
                !workspaceId ||
                startFocusMutation.isPending ||
                endFocusMutation.isPending
              }
              className="cursor-pointer disabled:opacity-60"
              title="F"
            >
              <Badge
                variant={isInFlow ? 'default' : 'success'}
                className={cn(
                  'font-mono tabular-nums',
                  isInFlow &&
                    'border-indigo-500/40 bg-indigo-500/20 text-indigo-300',
                )}
              >
                <Activity className="mr-1 h-3 w-3" />
                {isInFlow
                  ? `${tTopbar('statusInFlow')} • ${formattedCountdown}`
                  : tTopbar('statusAvailable')}
              </Badge>
            </button>

            <div
              className={cn(
                'flex items-center rounded-md border border-border-subtle bg-elevated p-0.5 text-xs transition-opacity',
                isPendingLocale && 'opacity-70',
              )}
            >
              <button
                type="button"
                disabled={isPendingLocale}
                onClick={() => switchLocale('vi')}
                className={cn(
                  'cursor-pointer rounded px-2 py-0.5 font-medium transition-colors disabled:cursor-wait',
                  locale === 'vi'
                    ? 'bg-surface text-text-primary shadow-xs'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                VI
              </button>
              <button
                type="button"
                disabled={isPendingLocale}
                onClick={() => switchLocale('en')}
                className={cn(
                  'cursor-pointer rounded px-2 py-0.5 font-medium transition-colors disabled:cursor-wait',
                  locale === 'en'
                    ? 'bg-surface text-text-primary shadow-xs'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                EN
              </button>
            </div>

            <Button
              variant="ghost"
              size="icon"
              aria-label={tTopbar('toggleTheme')}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              <Sun className="h-4 w-4 scale-100 rotate-0 transition-transform dark:scale-0 dark:-rotate-90" />
              <Moon className="absolute h-4 w-4 scale-0 rotate-90 transition-transform dark:scale-100 dark:rotate-0" />
            </Button>

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="gap-1.5 px-2">
                    <span className="max-w-[120px] truncate text-xs font-medium">
                      {user.fullName}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-text-secondary" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <div className="px-2 py-1.5 text-xs">
                    <p className="font-medium text-text-primary">
                      {user.email}
                    </p>
                    {activeWorkspace ? (
                      <p className="font-mono text-[11px] text-text-secondary">
                        {activeWorkspace.role}
                      </p>
                    ) : null}
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => void logout()}
                    className="text-status-danger focus:text-status-danger"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{tTopbar('logout')}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </header>

        {/* Global War Room Banner (Break-Glass / Freeze Window) */}
        <GlobalWarRoomBanner workspaceId={workspaceId} />

        {/* Main Canvas — ONLY vertical scrollbar at app level */}
        <main className="min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
