'use client';

import React, { useState } from 'react';
import CadenciasView from '@/components/bdr/views/CadenciasView';
import BDRCreationModal from '@/components/bdr/BDRCreationModal';

export default function CadenciasPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
      <CadenciasView onOpenNovaCadenciaModal={() => setIsModalOpen(true)} />

      <BDRCreationModal
        type={isModalOpen ? 'nova_cadencia' : null}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => setIsModalOpen(false)}
      />
    </div>
  );
}
