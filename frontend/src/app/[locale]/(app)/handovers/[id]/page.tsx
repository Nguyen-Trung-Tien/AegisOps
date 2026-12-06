import { HandoverWorkspaceClient } from '@/features/handovers/components/HandoverWorkspaceClient';

export default async function HandoverDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <HandoverWorkspaceClient handoverId={id} />;
}
