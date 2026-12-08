import { getDashboardRealDataAction } from '@/actions/dashboard';
import DashboardHomeClient from '@/components/bdr/views/DashboardHomeClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const data = await getDashboardRealDataAction();

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-[1560px] w-full mx-auto">
      <DashboardHomeClient initialData={data} />
    </div>
  );
}
