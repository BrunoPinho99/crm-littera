'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import DashboardView from '@/components/bdr/views/DashboardView';
import { BDRTab } from '@/components/bdr/BDRTypes';

export default function HomePage() {
  const router = useRouter();

  const handleNavigateTab = (tab: BDRTab) => {
    switch (tab) {
      case 'cadencias':
        router.push('/cadencias');
        break;
      case 'inbox':
        router.push('/inbox');
        break;
      case 'configuracoes':
      case 'agente':
      case 'sobre_voce':
        router.push('/configuracoes');
        break;
      case 'leads':
      case 'listas':
      case 'fontes':
        router.push('/pipeline');
        break;
      default:
        router.push('/');
    }
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-[1560px] w-full mx-auto">
      <DashboardView
        period="30d"
        onNavigateTab={handleNavigateTab}
        onSelectLeadForInbox={() => router.push('/inbox')}
      />
    </div>
  );
}
