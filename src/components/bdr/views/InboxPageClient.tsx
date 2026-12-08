'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import InboxView from './InboxView';
import { InboxConversationThread } from '@/actions/dashboard';
import { BDRTab } from '../BDRTypes';

export default function InboxPageClient({
  initialThreads,
}: {
  initialThreads: InboxConversationThread[];
}) {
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

  return <InboxView onNavigateTab={handleNavigateTab} initialThreads={initialThreads} />;
}
