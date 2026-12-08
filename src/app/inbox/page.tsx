import { getInboxRealDataAction } from '@/actions/dashboard';
import InboxPageClient from '@/components/bdr/views/InboxPageClient';

export const dynamic = 'force-dynamic';

export default async function InboxPage() {
  const threads = await getInboxRealDataAction();

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
      <InboxPageClient initialThreads={threads} />
    </div>
  );
}
