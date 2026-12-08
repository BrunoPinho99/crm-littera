'use client';

import React, { useState } from 'react';
import CadenciasView from './CadenciasView';
import BDRCreationModal from '../BDRCreationModal';
import { BDRCadencia } from '../BDRTypes';

export default function CadenciasPageClient({
  initialCadencias,
}: {
  initialCadencias: BDRCadencia[];
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <CadenciasView
        initialCadencias={initialCadencias}
        onOpenNovaCadenciaModal={() => setIsModalOpen(true)}
      />

      <BDRCreationModal
        type={isModalOpen ? 'nova_cadencia' : null}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => setIsModalOpen(false)}
      />
    </>
  );
}
