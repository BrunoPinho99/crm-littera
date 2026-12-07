'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import InboxView from '@/components/bdr/views/InboxView';
import { BDRTab } from '@/components/bdr/BDRTypes';

export default function InboxPage() {
  const router = useRouter();

  const handleNavigateTab = (tab: BDRTab) => {
    if (tab === 'leads' || tab === 'listas' || tab === 'fontes') {
      router.push('/pipeline');
    } else if (tab === 'cadencias') {
      router.push('/cadencias');
    } else if (tab === 'configuracoes') {
      router.push('/configuracoes');
    } else {
      router.push('/');
    }
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
      <InboxView onNavigateTab={handleNavigateTab} />
    </div>
  );
}
