import { getCadenciasRealDataAction } from '@/actions/dashboard';
import CadenciasPageClient from '@/components/bdr/views/CadenciasPageClient';

export const dynamic = 'force-dynamic';

export default async function CadenciasPage() {
  const cadencias = await getCadenciasRealDataAction();

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
      <CadenciasPageClient initialCadencias={cadencias} />
    </div>
  );
}
