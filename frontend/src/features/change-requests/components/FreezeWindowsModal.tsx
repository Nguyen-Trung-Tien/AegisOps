'use client';

import { FormModal } from '@/components/shared/FormModal';
import { RoleGate } from '@/components/shared/RoleGate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { extractApiError } from '@/lib/api/client';
import { format } from 'date-fns';
import { Snowflake, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  useCreateFreezeWindow,
  useDeleteFreezeWindow,
  useFreezeWindowsList,
  useUpdateFreezeWindow,
} from '../api/change-requests-api';

interface FreezeWindowsModalProps {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FreezeWindowsModal({
  workspaceId,
  open,
  onOpenChange,
}: FreezeWindowsModalProps) {
  const t = useTranslations('changeRequests');
  const tErrors = useTranslations('errors');

  const { data: freezeWindows = [] } = useFreezeWindowsList(workspaceId);
  const createFw = useCreateFreezeWindow(workspaceId);
  const updateFw = useUpdateFreezeWindow(workspaceId);
  const deleteFw = useDeleteFreezeWindow(workspaceId);

  const [name, setName] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !startAt || !endAt) return;
    try {
      await createFw.mutateAsync({
        name: name.trim(),
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        isActive: true,
      });
      toast.success(t('toast.freezeCreated'));
      setName('');
      setStartAt('');
      setEndAt('');
    } catch (err) {
      const apiErr = extractApiError(err);
      toast.error(tErrors(apiErr.code));
    }
  };

  const handleToggle = async (id: string, currentActive: boolean) => {
    try {
      await updateFw.mutateAsync({
        freezeWindowId: id,
        isActive: !currentActive,
      });
      toast.success(t('toast.freezeUpdated'));
    } catch (err) {
      const apiErr = extractApiError(err);
      toast.error(tErrors(apiErr.code));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteFw.mutateAsync(id);
      toast.success(t('toast.freezeDeleted'));
    } catch (err) {
      const apiErr = extractApiError(err);
      toast.error(tErrors(apiErr.code));
    }
  };

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={t('freezeModal.title')}
      description={t('freezeModal.description')}
    >
      <div className="space-y-4">
        <RoleGate allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD']}>
          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-lg border border-border-subtle bg-canvas p-3"
          >
            <div className="space-y-1">
              <Label htmlFor="fw-name">{t('freezeModal.nameLabel')}</Label>
              <Input
                id="fw-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('freezeModal.namePlaceholder')}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="fw-start">
                  {t('freezeModal.startAtLabel')}
                </Label>
                <Input
                  id="fw-start"
                  type="datetime-local"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fw-end">{t('freezeModal.endAtLabel')}</Label>
                <Input
                  id="fw-end"
                  type="datetime-local"
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={
                  createFw.isPending || !name.trim() || !startAt || !endAt
                }
              >
                <Snowflake className="mr-1.5 h-3.5 w-3.5" />
                {t('actions.addFreezeWindow')}
              </Button>
            </div>
          </form>
        </RoleGate>

        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {freezeWindows.length === 0 ? (
            <p className="py-6 text-center text-xs text-text-secondary">
              {t('freezeModal.empty')}
            </p>
          ) : (
            freezeWindows.map((fw) => (
              <div
                key={fw.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-text-primary">
                      {fw.name}
                    </span>
                    <Badge
                      variant={fw.isActive ? 'warning' : 'secondary'}
                      className="text-[10px]"
                    >
                      {fw.isActive
                        ? t('freezeModal.activeBadge')
                        : t('freezeModal.inactiveBadge')}
                    </Badge>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-text-secondary">
                    {format(new Date(fw.startAt), 'MMM d, HH:mm')} →{' '}
                    {format(new Date(fw.endAt), 'MMM d, HH:mm')}
                  </p>
                </div>

                <RoleGate allowedRoles={['ADMIN_SECURITY', 'TECH_LEAD']}>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggle(fw.id, fw.isActive)}
                      disabled={updateFw.isPending}
                    >
                      {fw.isActive
                        ? t('actions.deactivate')
                        : t('actions.activate')}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-red-400 hover:text-red-300"
                      onClick={() => handleDelete(fw.id)}
                      disabled={deleteFw.isPending}
                      aria-label={t('actions.delete')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </RoleGate>
              </div>
            ))
          )}
        </div>
      </div>
    </FormModal>
  );
}
