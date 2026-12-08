import { getPipelineSchoolsAction } from '@/actions/pipeline';
import PipelineClient from '@/components/pipeline/PipelineClient';

export const dynamic = 'force-dynamic';

export default async function PipelinePage() {
  const { schools, cadences, pendingStockCount, source } = await getPipelineSchoolsAction();

  return (
    <PipelineClient
      initialSchools={schools}
      initialCadences={cadences}
      initialPendingStockCount={pendingStockCount}
      initialSource={source}
    />
  );
}
