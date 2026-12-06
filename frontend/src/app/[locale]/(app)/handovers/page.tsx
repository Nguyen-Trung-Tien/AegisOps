import { HandoversPageClient } from '@/features/handovers/components/HandoversPageClient';
import { Suspense } from 'react';

export default function HandoversPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-text-secondary">Loading...</div>
      }
    >
      <HandoversPageClient />
    </Suspense>
  );
}
