import { FirewallDashboard } from '@/features/firewall/components/FirewallDashboard';
import { getTranslations } from 'next-intl/server';

export default async function FirewallPage() {
  const t = await getTranslations('firewall');

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          {t('title')}
        </h1>
        <p className="text-sm text-text-secondary">{t('subtitle')}</p>
      </header>
      <FirewallDashboard />
    </div>
  );
}
