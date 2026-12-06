'use client';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useRouter } from '@/i18n/routing';
import { useUiStore } from '@/lib/stores/ui-store';
import { Command } from 'cmdk';
import {
  Activity,
  Boxes,
  FileCode2,
  Flame,
  KeyRound,
  LayoutDashboard,
  Search,
  Shield,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useHotkeys } from 'react-hotkeys-hook';

export function CommandPalette() {
  const tNav = useTranslations('nav');
  const tTopbar = useTranslations('topbar');
  const tCmd = useTranslations('command');
  const router = useRouter();

  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const toggleFocus = useUiStore((s) => s.toggleMinimalFocusMode);

  useHotkeys(
    'mod+k',
    (e) => {
      e.preventDefault();
      setOpen(!open);
    },
    { enableOnFormTags: true },
    [open, setOpen],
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
        <Command className="flex w-full flex-col bg-elevated text-text-primary">
          <div className="flex items-center border-b border-border-subtle px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 text-text-secondary" />
            <Command.Input
              placeholder={tTopbar('commandPlaceholder')}
              className="flex h-11 w-full bg-transparent text-sm text-text-primary outline-none placeholder:text-text-secondary"
            />
          </div>
          <Command.List className="max-h-72 overflow-y-auto p-2">
            <Command.Empty className="py-6 text-center text-sm text-text-secondary">
              {tCmd('noResults')}
            </Command.Empty>
            <Command.Group
              heading={tCmd('navigationGroup')}
              className="px-1 py-1 text-xs font-medium text-text-secondary"
            >
              <Command.Item
                onSelect={() => navigate('/')}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
              >
                <LayoutDashboard className="h-4 w-4 text-text-secondary" />
                <span>{tNav('dashboard')}</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigate('/assets')}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
              >
                <Boxes className="h-4 w-4 text-text-secondary" />
                <span>{tNav('assets')}</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigate('/tech-debt')}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
              >
                <Flame className="h-4 w-4 text-text-secondary" />
                <span>{tNav('techDebt')}</span>
              </Command.Item>
              <Command.Item
                onSelect={() => navigate('/change-requests')}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
              >
                <FileCode2 className="h-4 w-4 text-text-secondary" />
                <span>{tNav('changeRequests')}</span>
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
            </Command.Group>
            <Command.Group
              heading={tCmd('actionsGroup')}
              className="mt-1 px-1 py-1 text-xs font-medium text-text-secondary"
            >
              <Command.Item
                onSelect={() => {
                  toggleFocus();
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-text-primary aria-selected:bg-surface"
              >
                <Activity className="h-4 w-4 text-status-active" />
                <span>{tTopbar('statusInFlow')}</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
