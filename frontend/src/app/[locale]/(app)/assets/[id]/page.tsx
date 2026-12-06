import { AssetDetailClient } from '@/features/assets/components/AssetDetailClient';

export default async function AssetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AssetDetailClient assetId={id} />;
}
