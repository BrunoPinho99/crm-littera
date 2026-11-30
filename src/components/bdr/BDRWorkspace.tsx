'use client';

import React, { useState, useEffect } from 'react';
import BDRSidebar from './BDRSidebar';
import BDRTopBar from './BDRTopBar';
import BDRCreationModal from './BDRCreationModal';
import DashboardView from './views/DashboardView';
import SobreVoceView from './views/SobreVoceView';
import ListasEmpresasView from './views/ListasEmpresasView';
import FontesLeadsView from './views/FontesLeadsView';
import CadenciasView from './views/CadenciasView';
import LeadsView from './views/LeadsView';
import InboxView from './views/InboxView';
import AgenteView from './views/AgenteView';
import ConfiguracoesView from './views/ConfiguracoesView';
import DesignSystemView from './views/DesignSystemView';
import { BDRTab, BDRPeriod, CreationModalType } from './BDRTypes';

export default function BDRWorkspace() {
  const [currentTab, setCurrentTab] = useState<BDRTab>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [period, setPeriod] = useState<BDRPeriod>('30d');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeModal, setActiveModal] = useState<CreationModalType>(null);
  const [selectedLeadForInbox, setSelectedLeadForInbox] = useState<string>('Marina Freitas');

  // Suporte ao atalho global ⌘K para focar na busca ou abrir leads
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCurrentTab('leads');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSelectLeadForInbox = (leadNome: string) => {
    setSelectedLeadForInbox(leadNome);
    setCurrentTab('inbox');
  };

  const handleModalSuccess = (data: { type: CreationModalType; nome: string; modo: string }) => {
    if (data.type === 'nova_cadencia') {
      setCurrentTab('cadencias');
    } else if (data.type === 'criar_lista') {
      setCurrentTab('listas');
    } else if (data.type === 'adicionar_fonte') {
      setCurrentTab('fontes');
    } else if (data.type === 'importar_leads') {
      setCurrentTab('leads');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-[#FAFAFA] flex">
      {/* MENU LATERAL FIXO (240px / 64px) */}
      <BDRSidebar
        currentTab={currentTab}
        onTabChange={(tab) => setCurrentTab(tab)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        inboxBadgeCount={3}
      />

      {/* ÁREA DE CONTEÚDO PRINCIPAL */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen bg-[#0B0B0D]">
        {/* BARRA SUPERIOR (56px) */}
        <BDRTopBar
          currentTab={currentTab}
          period={period}
          onPeriodChange={setPeriod}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          onOpenNovaCadenciaModal={() => setActiveModal('nova_cadencia')}
        />

        {/* CONTAINER DO CONTEÚDO RESPONSIVO (MAX-WIDTH 1560PX) */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-[1560px] w-full mx-auto overflow-y-auto">
          {currentTab === 'dashboard' && (
            <DashboardView
              period={period}
              onNavigateTab={(tab) => setCurrentTab(tab)}
              onSelectLeadForInbox={handleSelectLeadForInbox}
            />
          )}

          {currentTab === 'sobre_voce' && <SobreVoceView />}

          {currentTab === 'listas' && (
            <ListasEmpresasView
              onNavigateTab={(tab) => setCurrentTab(tab)}
              onOpenCriarListaModal={() => setActiveModal('criar_lista')}
              onOpenNovaCadenciaModal={() => setActiveModal('nova_cadencia')}
            />
          )}

          {currentTab === 'fontes' && (
            <FontesLeadsView
              onOpenAdicionarFonteModal={() => setActiveModal('adicionar_fonte')}
            />
          )}

          {currentTab === 'cadencias' && (
            <CadenciasView
              onOpenNovaCadenciaModal={() => setActiveModal('nova_cadencia')}
            />
          )}

          {currentTab === 'leads' && (
            <LeadsView
              onOpenImportarModal={() => setActiveModal('importar_leads')}
              onNavigateTab={(tab) => setCurrentTab(tab)}
              onSelectLeadForInbox={handleSelectLeadForInbox}
              initialSearch={searchQuery}
            />
          )}

          {currentTab === 'inbox' && (
            <InboxView
              onNavigateTab={(tab) => setCurrentTab(tab)}
              selectedLeadNome={selectedLeadForInbox}
            />
          )}

          {currentTab === 'agente' && <AgenteView />}

          {currentTab === 'configuracoes' && <ConfiguracoesView />}

          {currentTab === 'design_system' && <DesignSystemView />}
        </main>
      </div>

      {/* MODAL CONSISTENTE DE DUAS ETAPAS */}
      <BDRCreationModal
        type={activeModal}
        isOpen={activeModal !== null}
        onClose={() => setActiveModal(null)}
        onSuccess={handleModalSuccess}
      />
    </div>
  );
}
