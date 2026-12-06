import { CrExecutionConsoleClient } from '@/features/change-requests/components/CrExecutionConsoleClient';

export default async function ChangeRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CrExecutionConsoleClient crId={id} />;
}
