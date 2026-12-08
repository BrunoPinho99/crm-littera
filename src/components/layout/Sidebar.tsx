'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Kanban,
  Workflow,
  ListChecks,
  Inbox,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  badge?: number;
  matchExact?: boolean;
}

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  unreadInboxCount?: number;
  agentWorking?: boolean;
  agentStatusLabel?: string;
  agentStatusTitle?: string;
}

export default function Sidebar({
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  unreadInboxCount = 0,
  agentWorking = false,
  agentStatusLabel,
  agentStatusTitle = 'Ver horários do agente',
}: SidebarProps) {
  const pathname = usePathname();
  const collapsed = isCollapsed && !isMobileOpen;

  const operationalItems: NavItem[] = [
    {
      href: '/',
      label: 'Dashboard',
      icon: LayoutDashboard,
      matchExact: true,
    },
    {
      href: '/pipeline',
      label: 'Escolas & Pipeline',
      icon: Kanban,
    },
    {
      href: '/cadencias',
      label: 'Cadências',
      icon: Workflow,
    },
    {
      href: '/fila',
      label: 'Fila de Envios',
      icon: ListChecks,
    },
    {
      href: '/inbox',
      label: 'Inbox',
      icon: Inbox,
      badge: unreadInboxCount,
    },
  ];

  const isRouteActive = (item: NavItem) => {
    if (item.matchExact) {
      return pathname === item.href;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const isSettingsActive =
    pathname === '/configuracoes' || pathname.startsWith('/configuracoes/');

  return (
    <>
      {/* Backdrop para menu mobile */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/80 backdrop-blur-xs z-40 lg:hidden transition-opacity"
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Navegação principal"
        className={`fixed lg:relative top-0 left-0 h-screen z-50 flex flex-col justify-between bg-[#0B0B0C] border-r border-zinc-800/80 transition-all duration-200 ease-out shrink-0 overflow-visible select-none ${
          collapsed ? 'lg:w-[68px]' : 'lg:w-60'
        } ${
          isMobileOpen
            ? 'translate-x-0 w-60'
            : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* TOPO: LOGO + TOGGLE RETRÁTIL */}
        <div className="flex flex-col">
          <div
            className={`h-14 flex items-center border-b border-zinc-800/80 transition-all duration-200 ease-out ${
              collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
            }`}
          >
            {collapsed ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Expandir barra lateral (⌘B)"
                className="group relative w-9 h-9 rounded-lg bg-white text-black font-extrabold flex items-center justify-center text-xs tracking-tight shrink-0 shadow-xs transition-transform duration-150 hover:scale-105 cursor-pointer"
              >
                <span className="transition-opacity duration-150 group-hover:opacity-0">
                  BD
                </span>
                <PanelLeftOpen className="w-4 h-4 absolute opacity-0 transition-opacity duration-150 group-hover:opacity-100" />

                {/* Tooltip à direita */}
                <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 z-50 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#111113] border border-zinc-800/80 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shadow-xl opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150">
                  <span>Expandir menu</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400">
                    ⌘B
                  </kbd>
                </span>
              </button>
            ) : (
              <>
                <Link
                  href="/"
                  onClick={onCloseMobile}
                  className="flex items-center gap-2.5 min-w-0 overflow-hidden"
                >
                  <div className="w-8 h-8 rounded-lg bg-white text-black font-extrabold flex items-center justify-center text-xs tracking-tight shrink-0 shadow-xs">
                    BD
                  </div>
                  <div className="flex flex-col min-w-0 overflow-hidden whitespace-nowrap">
                    <span className="text-sm font-semibold text-[#FAFAFA] tracking-tight leading-tight whitespace-nowrap">
                      BDR Flow
                    </span>
                    <span className="text-[10px] text-zinc-500 font-mono tracking-wide leading-tight whitespace-nowrap">
                      Littera Outbound
                    </span>
                  </div>
                </Link>

                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={onCloseMobile}
                    className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#111113] transition cursor-pointer"
                    aria-label="Fechar menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleCollapse}
                    className="hidden lg:flex p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-[#111113] transition cursor-pointer"
                    title="Recolher menu (⌘B)"
                    aria-label="Recolher barra lateral (⌘B)"
                  >
                    <PanelLeftClose className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* NAVEGAÇÃO OPERACIONAL (4 ROTAS) */}
          <div className="p-2.5 pt-3">
            <div
              className={`px-2 pb-1.5 text-[10px] font-mono uppercase tracking-widest text-zinc-500 whitespace-nowrap overflow-hidden transition-all duration-200 ease-out ${
                collapsed ? 'opacity-0 max-h-0 pb-0' : 'opacity-100 max-h-6'
              }`}
            >
              Prospecção
            </div>

            <nav className="space-y-1">
              {operationalItems.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item);
                const hasUnread = item.badge !== undefined && item.badge > 0;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onCloseMobile}
                    className={`group relative flex items-center rounded-xl text-xs font-medium border transition-all duration-200 ease-out ${
                      collapsed ? 'w-10 h-10 mx-auto justify-center px-0' : 'h-9 justify-between px-2.5'
                    } ${
                      active
                        ? 'bg-[#F97316]/15 border-[#F97316]/30 text-[#FAFAFA] font-semibold shadow-xs'
                        : 'border-transparent text-zinc-400 hover:text-[#FAFAFA] hover:bg-[#111113]'
                    }`}
                  >
                    <div className="flex items-center min-w-0">
                      <div className="relative flex items-center justify-center shrink-0">
                        <Icon
                          className={`w-4 h-4 transition-colors ${
                            active ? 'text-[#F97316]' : 'text-zinc-400 group-hover:text-[#FAFAFA]'
                          }`}
                        />
                        {collapsed && hasUnread && (
                          <span
                            className={`absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ${
                              active ? 'ring-[#1F130D]' : 'ring-[#0B0B0C]'
                            }`}
                          />
                        )}
                      </div>

                      <span
                        className={`whitespace-nowrap overflow-hidden transition-all duration-200 ease-out ${
                          collapsed
                            ? 'max-w-0 opacity-0 ml-0'
                            : 'max-w-[150px] opacity-100 ml-2.5'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>

                    {!collapsed && hasUnread && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold leading-none shrink-0 transition-opacity duration-200 ${
                          active
                            ? 'bg-[#F97316]/20 text-[#F97316] border border-[#F97316]/35'
                            : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}

                    {/* Tooltip flutuante à direita no modo retraído */}
                    {collapsed && (
                      <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 z-50 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#111113] border border-zinc-800/80 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shadow-xl opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150">
                        <span>{item.label}</span>
                        {hasUnread && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 leading-none">
                            {item.badge}
                          </span>
                        )}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {/* RODAPÉ FIXO: CONFIGURAÇÕES + CARD DO USUÁRIO */}
        <div className="p-2.5 border-t border-zinc-800/80 space-y-1.5">
          <Link
            href="/configuracoes"
            onClick={onCloseMobile}
            className={`group relative flex items-center rounded-xl text-xs font-medium border transition-all duration-200 ease-out ${
              collapsed ? 'w-10 h-10 mx-auto justify-center px-0' : 'h-9 px-2.5'
            } ${
              isSettingsActive
                ? 'bg-[#F97316]/15 border-[#F97316]/30 text-[#FAFAFA] font-semibold shadow-xs'
                : 'border-transparent text-zinc-400 hover:text-[#FAFAFA] hover:bg-[#111113]'
            }`}
          >
            <Settings
              className={`w-4 h-4 shrink-0 transition-colors ${
                isSettingsActive ? 'text-[#F97316]' : 'text-zinc-400 group-hover:text-[#FAFAFA]'
              }`}
            />
            <span
              className={`whitespace-nowrap overflow-hidden transition-all duration-200 ease-out ${
                collapsed ? 'max-w-0 opacity-0 ml-0' : 'max-w-[150px] opacity-100 ml-2.5'
              }`}
            >
              Configurações
            </span>

            {collapsed && (
              <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 z-50 px-2.5 py-1.5 rounded-lg bg-[#111113] border border-zinc-800/80 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shadow-xl opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150">
                Configurações
              </span>
            )}
          </Link>

          {/* Card do Usuário */}
          <Link
            href="/agente"
            onClick={onCloseMobile}
            title={agentStatusTitle}
            className={`group relative flex items-center rounded-xl transition-all duration-200 ease-out hover:bg-[#111113] ${
              collapsed ? 'justify-center p-1.5' : 'gap-2.5 p-2'
            }`}
          >
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-full bg-[#111113] border border-zinc-800/80 text-[#FAFAFA] flex items-center justify-center text-xs font-semibold">
                BP
              </div>
              <span
                className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-[#0B0B0C] ${
                  agentWorking ? 'bg-[#10B981]' : 'bg-zinc-600'
                }`}
              />
            </div>

            <div
              className={`flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-200 ease-out ${
                collapsed ? 'max-w-0 opacity-0' : 'max-w-[160px] opacity-100'
              }`}
            >
              <span className="text-xs font-medium text-[#FAFAFA] whitespace-nowrap">
                Bruno Pinho
              </span>
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    agentWorking ? 'bg-[#10B981] animate-pulse' : 'bg-zinc-600'
                  }`}
                />
                <span
                  className={`text-[11px] whitespace-nowrap ${
                    agentWorking ? 'text-[#10B981]' : 'text-zinc-500'
                  }`}
                >
                  {agentStatusLabel || (agentWorking ? 'Robô minerando' : 'Agente inativo')}
                </span>
              </div>
            </div>

            {collapsed && (
              <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 z-50 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#111113] border border-zinc-800/80 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shadow-xl opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    agentWorking ? 'bg-[#10B981]' : 'bg-zinc-600'
                  }`}
                />
                <span>
                  Bruno Pinho · {agentStatusLabel || (agentWorking ? 'Robô minerando' : 'Agente inativo')}
                </span>
              </span>
            )}
          </Link>
        </div>
      </aside>
    </>
  );
}
