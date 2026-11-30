'use client';

import React from 'react';
import {
  LayoutDashboard,
  User,
  Layers,
  Sparkles,
  Workflow,
  Users,
  Inbox,
  Bot,
  Palette,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { BDRTab } from './BDRTypes';

interface BDRSidebarProps {
  currentTab: BDRTab;
  onTabChange: (tab: BDRTab) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  inboxBadgeCount?: number;
}

export default function BDRSidebar({
  currentTab,
  onTabChange,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  inboxBadgeCount = 3,
}: BDRSidebarProps) {
  const prospecaoItems: { id: BDRTab; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'sobre_voce', label: 'Sobre você', icon: User },
    { id: 'listas', label: 'Listas de empresas', icon: Layers },
    { id: 'fontes', label: 'Fontes de leads', icon: Sparkles },
    { id: 'cadencias', label: 'Cadências', icon: Workflow },
    { id: 'leads', label: 'Leads', icon: Users },
    { id: 'inbox', label: 'Inbox', icon: Inbox, badge: inboxBadgeCount },
    { id: 'agente', label: 'Agente', icon: Bot },
    { id: 'design_system', label: 'Design system', icon: Palette },
  ];

  const handleSelectTab = (tab: BDRTab) => {
    onTabChange(tab);
    if (isMobileOpen) {
      onCloseMobile();
    }
  };

  return (
    <>
      {/* Backdrop para mobile */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/80 backdrop-blur-xs z-40 lg:hidden transition-opacity"
        />
      )}

      {/* Barra Lateral Desktop e Mobile */}
      <aside
        className={`fixed lg:sticky top-0 left-0 h-screen z-50 flex flex-col justify-between bg-[#0E0E11] border-r border-white/8 transition-all duration-300 ease-in-out shrink-0 ${
          isCollapsed ? 'lg:w-[64px]' : 'lg:w-[240px]'
        } ${
          isMobileOpen ? 'translate-x-0 w-[240px]' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* TOPO: LOGO & TÍTULO */}
        <div className="flex flex-col">
          <div className="h-14 px-3.5 flex items-center justify-between border-b border-white/8">
            <div
              onClick={() => handleSelectTab('dashboard')}
              className="flex items-center gap-2.5 cursor-pointer overflow-hidden select-none"
            >
              <div className="w-8 h-8 rounded-full bg-white text-black font-extrabold flex items-center justify-center text-xs tracking-tight shrink-0 shadow-xs">
                BD
              </div>
              {(!isCollapsed || isMobileOpen) && (
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-[#FAFAFA] tracking-tight leading-tight truncate">
                    BDR Flow
                  </span>
                  <span className="text-[10px] text-[#52525B] font-mono tracking-wide leading-tight truncate">
                    Revenue workspace
                  </span>
                </div>
              )}
            </div>

            {/* Botão de Fechar no Mobile / Recolher no Desktop */}
            <div className="flex items-center">
              <button
                type="button"
                onClick={onCloseMobile}
                className="lg:hidden p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-[#1A1A1E] transition cursor-pointer"
                title="Fechar menu"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden lg:flex p-1.5 rounded-lg text-[#52525B] hover:text-white hover:bg-[#1A1A1E] transition cursor-pointer"
                title={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              >
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronLeft className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* LISTA DE NAVEGAÇÃO */}
          <div className="p-2 space-y-4 overflow-y-auto max-h-[calc(100vh-140px)]">
            {/* GRUPO PROSPECÇÃO */}
            <div>
              {(!isCollapsed || isMobileOpen) && (
                <div className="px-2.5 pb-1.5 pt-1 text-[10px] font-mono uppercase tracking-widest text-[#52525B]">
                  Prospecção
                </div>
              )}
              <nav className="space-y-0.5">
                {prospecaoItems.map((item) => {
                  const Icon = item.icon;
                  const isSelected = currentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      title={isCollapsed && !isMobileOpen ? item.label : undefined}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                        isSelected
                          ? 'bg-white text-black shadow-xs font-semibold'
                          : 'text-[#9CA3AF] hover:text-[#FAFAFA] hover:bg-[#1A1A1E]'
                      } ${isCollapsed && !isMobileOpen ? 'justify-center px-0' : 'justify-between'}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-black' : 'text-[#9CA3AF]'}`} />
                        {(!isCollapsed || isMobileOpen) && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </div>
                      {(!isCollapsed || isMobileOpen) && item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                            isSelected
                              ? 'bg-black text-white'
                              : 'bg-white/10 text-[#FAFAFA]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* DIVISOR */}
            <div className="border-t border-white/8 my-2" />

            {/* GRUPO WORKSPACE */}
            <div>
              {(!isCollapsed || isMobileOpen) && (
                <div className="px-2.5 pb-1.5 text-[10px] font-mono uppercase tracking-widest text-[#52525B]">
                  Workspace
                </div>
              )}
              <nav className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => handleSelectTab('configuracoes')}
                  title={isCollapsed && !isMobileOpen ? 'Configurações' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    currentTab === 'configuracoes'
                      ? 'bg-white text-black shadow-xs font-semibold'
                      : 'text-[#9CA3AF] hover:text-[#FAFAFA] hover:bg-[#1A1A1E]'
                  } ${isCollapsed && !isMobileOpen ? 'justify-center px-0' : ''}`}
                >
                  <Settings
                    className={`w-4 h-4 shrink-0 ${
                      currentTab === 'configuracoes' ? 'text-black' : 'text-[#9CA3AF]'
                    }`}
                  />
                  {(!isCollapsed || isMobileOpen) && <span>Configurações</span>}
                </button>
              </nav>
            </div>
          </div>
        </div>

        {/* RODAPÉ DO MENU: PERFIL DO USUÁRIO */}
        <div className="p-2 border-t border-white/8">
          <button
            type="button"
            onClick={() => handleSelectTab('sobre_voce')}
            className={`w-full flex items-center gap-2.5 p-2 rounded-xl transition hover:bg-[#1A1A1E] text-left cursor-pointer ${
              isCollapsed && !isMobileOpen ? 'justify-center p-1' : ''
            }`}
            title="Perfil · Bruno Martins (Admin)"
          >
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-full bg-[#1A1A1E] border border-white/12 text-[#FAFAFA] flex items-center justify-center text-xs font-semibold">
                BM
              </div>
              <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-[#10B981] ring-2 ring-[#0E0E11]" />
            </div>

            {(!isCollapsed || isMobileOpen) && (
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-medium text-[#FAFAFA] truncate">Bruno Martins</span>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                  <span className="text-[11px] text-[#9CA3AF] truncate">Admin · Agente ativo</span>
                </div>
              </div>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
