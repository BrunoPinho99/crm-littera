'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import DashboardView from './DashboardView';
import { DashboardRealData } from '@/actions/dashboard';
import { BDRTab } from '../BDRTypes';

export default function DashboardHomeClient({
  initialData,
}: {
  initialData: DashboardRealData;
}) {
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
    <DashboardView
      period="30d"
      data={initialData}
      onNavigateTab={handleNavigateTab}
      onSelectLeadForInbox={() => router.push('/inbox')}
    />
  );
}
