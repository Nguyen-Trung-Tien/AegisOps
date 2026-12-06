import { AssetsPageClient } from '@/features/assets/components/AssetsPageClient';
import { Suspense } from 'react';

export default function AssetsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-text-secondary">Loading...</div>
      }
    >
      <AssetsPageClient />
    </Suspense>
  );
}
