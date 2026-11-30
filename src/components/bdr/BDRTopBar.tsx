'use client';

import React from 'react';
import { Menu, Search, Plus, Calendar } from 'lucide-react';
import { BDRTab, BDRPeriod } from './BDRTypes';

interface BDRTopBarProps {
  currentTab: BDRTab;
  period: BDRPeriod;
  onPeriodChange: (p: BDRPeriod) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenMobileMenu: () => void;
  onOpenNovaCadenciaModal: () => void;
  onFocusSearch?: () => void;
}

const tabTitles: Record<BDRTab, string> = {
  dashboard: 'Dashboard',
  sobre_voce: 'Sobre você',
  listas: 'Listas de empresas',
  fontes: 'Fontes de leads',
  cadencias: 'Cadências',
  leads: 'Leads',
  inbox: 'Inbox',
  agente: 'Agente',
  design_system: 'Design system',
  configuracoes: 'Configurações',
};

export default function BDRTopBar({
  currentTab,
  period,
  onPeriodChange,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  onOpenNovaCadenciaModal,
}: BDRTopBarProps) {
  const currentTitle = tabTitles[currentTab] || 'Dashboard';

  return (
    <header className="sticky top-0 z-30 h-14 bg-[#0B0B0D] border-b border-white/8 px-4 lg:px-6 flex items-center justify-between gap-3">
      {/* ESQUERDA: BOTÃO MOBILE & BREADCRUMB */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-[#1A1A1E] transition cursor-pointer"
          title="Abrir navegação"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-1.5 text-xs text-[#9CA3AF] truncate select-none">
          <span className="text-[#52525B]">Workspace</span>
          <span className="text-[#52525B]">/</span>
          <span className="text-[#FAFAFA] font-medium truncate">{currentTitle}</span>
        </div>
      </div>

      {/* CENTRO: BARRA DE BUSCA COM ⌘K */}
      <div className="hidden md:flex items-center flex-1 max-w-md mx-2">
        <div className="relative w-full">
          <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar leads, empresas ou ações..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full bg-[#141417] text-[#FAFAFA] placeholder:text-[#52525B] text-xs pl-8 pr-12 py-1.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
          />
          <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md text-[10px] font-mono text-[#52525B] bg-[#1A1A1E] border border-white/6 select-none">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* DIREITA: STATUS, SELETOR DE PERÍODO & BOTÃO NOVA CADÊNCIA */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Status Agente Ativo */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141417] border border-white/8 text-xs text-[#FAFAFA]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
          <span className="text-[11px] font-medium text-[#9CA3AF]">Agente ativo</span>
        </div>

        {/* Seletor de Período */}
        <div className="relative flex items-center">
          <Calendar className="w-3 h-3 text-[#52525B] absolute left-2.5 pointer-events-none hidden sm:block" />
          <select
            value={period}
            onChange={(e) => onPeriodChange(e.target.value as BDRPeriod)}
            className="bg-[#141417] text-[#FAFAFA] text-xs pl-2 sm:pl-7 pr-3 py-1.5 rounded-xl border border-white/8 hover:border-white/16 focus:outline-none cursor-pointer transition font-medium appearance-none"
          >
            <option value="7d" className="bg-[#141417] text-[#FAFAFA]">Últimos 7 dias</option>
            <option value="30d" className="bg-[#141417] text-[#FAFAFA]">Últimos 30 dias</option>
            <option value="trimestre" className="bg-[#141417] text-[#FAFAFA]">Este trimestre</option>
          </select>
        </div>

        {/* Botão Branco Pill: + Nova Cadência */}
        <button
          type="button"
          onClick={onOpenNovaCadenciaModal}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95 shrink-0"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Nova cadência</span>
        </button>
      </div>
    </header>
  );
}
