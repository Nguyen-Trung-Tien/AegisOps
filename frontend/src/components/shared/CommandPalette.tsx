'use client';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { usePathname, useRouter } from '@/i18n/routing';
import { useAuth } from '@/lib/auth/auth-context';
import { EASE_OUT_EXPO } from '@/lib/motion';
import { useUiStore } from '@/lib/stores/ui-store';
import { Command } from 'cmdk';
import {
  Activity,
  AlertTriangle,
  Boxes,
  CalendarClock,
  FileCode2,
  Flame,
  Inbox,
  KeyRound,
  Languages,
  LayoutDashboard,
  Moon,
  Plus,
  ScrollText,
  Search,
  Shield,
  Sun,
  UserCog,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useLocale, useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { useRef, useTransition } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';

export function CommandPalette() {
  const tNav = useTranslations('nav');
  const tTopbar = useTranslations('topbar');
  const tCmd = useTranslations('command');
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();
  const [, startLocaleTransition] = useTransition();
  const { theme, setTheme } = useTheme();
  const { activeWorkspace } = useAuth();

  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const toggleFocus = useUiStore((s) => s.toggleMinimalFocusMode);
  const shouldReduceMotion = useReducedMotion();

  const gPrefixUntilRef = useRef<number>(0);

  const canViewAuditLogs =
    activeWorkspace?.role === 'ADMIN_SECURITY' ||
    activeWorkspace?.role === 'TECH_LEAD';

  useHotkeys(
    'mod+k',
    (e) => {
      e.preventDefault();
      setOpen(!open);
    },
    { enableOnFormTags: true },
    [open, setOpen],
  );

  // Sequential G+D, G+A, G+T, G+C and single-key C shortcut
  useHotkeys(
    'g',
    () => {
      gPrefixUntilRef.current = Date.now() + 1000;
    },
    { enableOnFormTags: false },
    [],
  );

  useHotkeys(
    'd',
    () => {
      if (Date.now() <= gPrefixUntilRef.current) {
        gPrefixUntilRef.current = 0;
        router.push('/');
      }
    },
    { enableOnFormTags: false },
    [router],
  );

  useHotkeys(
    'a',
    () => {
      if (Date.now() <= gPrefixUntilRef.current) {
        gPrefixUntilRef.current = 0;
        router.push('/assets');
      }
    },
    { enableOnFormTags: false },
    [router],
  );

  useHotkeys(
    't',
    () => {
      if (Date.now() <= gPrefixUntilRef.current) {
        gPrefixUntilRef.current = 0;
        router.push('/tech-debt');
      }
    },
    { enableOnFormTags: false },
    [router],
  );

  useHotkeys(
    'c',
    (e) => {
      e.preventDefault();
      if (Date.now() <= gPrefixUntilRef.current) {
        gPrefixUntilRef.current = 0;
        router.push('/change-requests');
      } else {
        router.push('/change-requests/new');
      }
    },
    { enableOnFormTags: false },
    [router],
  );

  const navigate = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="overflow-hidden p-0">
        <DialogTitle className="sr-only">
          {tTopbar('commandTrigger')}
        </DialogTitle>
        <motion.div
          initial={
            shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }
          }
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.15, ease: EASE_OUT_EXPO }}
        >
          <Command className="flex w-full flex-col bg-elevated text-text-primary">
            <div className="flex items-center border-b border-border-subtle px-3">
              <Search className="mr-2 h-4 w-4 shrink-0 text-text-secondary" />
              <Command.Input
                placeholder={tTopbar('commandPlaceholder')}
                className="flex h-11 w-full bg-transparent text-sm text-text-primary outline-none placeholder:text-text-secondary"
              />
            </div>
            <Command.List className="max-h-80 overflow-y-auto p-2">
              <Command.Empty className="py-6 text-center text-sm text-text-secondary">
                {tCmd('noResults')}
              </Command.Empty>
              <Command.Group
                heading={tCmd('navigationGroup')}
                className="px-1 py-1 text-xs font-medium text-text-secondary"
              >
                <Command.Item
                  onSelect={() => navigate('/')}
                  className="flex cursor-pointer items-center justify-between rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <span className="flex items-center gap-2">
                    <LayoutDashboard className="h-4 w-4 text-text-secondary" />
                    <span>{tNav('dashboard')}</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-text-secondary">
                    G D
                  </kbd>
                </Command.Item>
                <Command.Item
                  onSelect={() => navigate('/assets')}
                  className="flex cursor-pointer items-center justify-between rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <span className="flex items-center gap-2">
                    <Boxes className="h-4 w-4 text-text-secondary" />
                    <span>{tNav('assets')}</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-text-secondary">
                    G A
                  </kbd>
                </Command.Item>
                <Command.Item
                  onSelect={() => navigate('/tech-debt')}
                  className="flex cursor-pointer items-center justify-between rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <span className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-text-secondary" />
                    <span>{tNav('techDebt')}</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-text-secondary">
                    G T
                  </kbd>
                </Command.Item>
                <Command.Item
                  onSelect={() => navigate('/change-requests')}
                  className="flex cursor-pointer items-center justify-between rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <span className="flex items-center gap-2">
                    <FileCode2 className="h-4 w-4 text-text-secondary" />
                    <span>{tNav('changeRequests')}</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-text-secondary">
                    G C
                  </kbd>
                </Command.Item>
                <Command.Item
                  onSelect={() => navigate('/jit-access')}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <KeyRound className="h-4 w-4 text-text-secondary" />
                  <span>{tNav('jitAccess')}</span>
                </Command.Item>
                <Command.Item
                  onSelect={() => navigate('/firewall')}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <Shield className="h-4 w-4 text-text-secondary" />
                  <span>{tNav('firewall')}</span>
                </Command.Item>
                <Command.Item
                  onSelect={() => navigate('/inbox')}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <Inbox className="h-4 w-4 text-text-secondary" />
                  <span>{tNav('inbox')}</span>
                </Command.Item>
                <Command.Item
                  onSelect={() => navigate('/freeze-windows')}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <CalendarClock className="h-4 w-4 text-text-secondary" />
                  <span>{tNav('freezeWindows')}</span>
                </Command.Item>
                <Command.Item
                  onSelect={() => navigate('/incidents')}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <AlertTriangle className="h-4 w-4 text-text-secondary" />
                  <span>{tNav('incidents')}</span>
                </Command.Item>
                <Command.Item
                  onSelect={() => navigate('/profile')}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <UserCog className="h-4 w-4 text-text-secondary" />
                  <span>{tTopbar('profile')}</span>
                </Command.Item>
                {canViewAuditLogs ? (
                  <Command.Item
                    onSelect={() => navigate('/audit-logs')}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                  >
                    <ScrollText className="h-4 w-4 text-text-secondary" />
                    <span>{tNav('auditLogs')}</span>
                  </Command.Item>
                ) : null}
              </Command.Group>
              <Command.Group
                heading={tCmd('actionsGroup')}
                className="mt-1 px-1 py-1 text-xs font-medium text-text-secondary"
              >
                <Command.Item
                  onSelect={() => navigate('/change-requests/new')}
                  className="flex cursor-pointer items-center justify-between rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <span className="flex items-center gap-2">
                    <Plus className="h-4 w-4 text-accent-primary" />
                    <span>{tCmd('newCr')}</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-text-secondary">
                    C
                  </kbd>
                </Command.Item>
                <Command.Item
                  onSelect={() => {
                    toggleFocus();
                    setOpen(false);
                  }}
                  className="flex cursor-pointer items-center justify-between rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <span className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-status-active" />
                    <span>{tCmd('toggleFocus')}</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-text-secondary">
                    F
                  </kbd>
                </Command.Item>
                <Command.Item
                  onSelect={() => {
                    setTheme(theme === 'dark' ? 'light' : 'dark');
                    setOpen(false);
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4 text-text-secondary" />
                  ) : (
                    <Moon className="h-4 w-4 text-text-secondary" />
                  )}
                  <span>{tCmd('toggleTheme')}</span>
                </Command.Item>
                <Command.Item
                  onSelect={() => {
                    const nextLocale = locale === 'vi' ? 'en' : 'vi';
                    setOpen(false);
                    startLocaleTransition(() => {
                      router.replace(pathname, {
                        locale: nextLocale,
                        scroll: false,
                      });
                    });
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
                >
                  <Languages className="h-4 w-4 text-text-secondary" />
                  <span>{tCmd('switchLanguage')}</span>
                </Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}
