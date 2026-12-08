'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Menu, Search, Sparkles } from 'lucide-react';
import { getAgentLiveStatusAction, getUnreadInboxCountAction } from '@/actions/dashboard';
import { getStatusHorariosAgente } from '@/lib/agente/horario';
import Sidebar from './Sidebar';

const SIDEBAR_STORAGE_KEY = 'bdr-flow-sidebar-collapsed';

const ROUTE_TITLES: { prefix: string; title: string }[] = [
  { prefix: '/pipeline', title: 'Escolas & Pipeline' },
  { prefix: '/cadencias', title: 'Cadências' },
  { prefix: '/inbox', title: 'Inbox' },
  { prefix: '/agente', title: 'Agente Diário' },
  { prefix: '/fila', title: 'Fila de Envios' },
  { prefix: '/configuracoes', title: 'Configurações' },
];

const STANDALONE_PREFIXES = ['/login', '/auth', '/descadastro'];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [unreadInboxCount, setUnreadInboxCount] = useState(0);
  const [roboRodando, setRoboRodando] = useState(false);
  const [agora, setAgora] = useState<Date>(() => new Date());

  const isStandalone = STANDALONE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  // Hidrata preferência de recolhimento do localStorage no cliente
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === 'true') {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsCollapsed(true);
      }
    } catch {
      // Ignora indisponibilidade de storage
    }

    if (!isStandalone) {
      getUnreadInboxCountAction()
        .then((count) => setUnreadInboxCount(count))
        .catch(() => {});
      getAgentLiveStatusAction()
        .then((s) => setRoboRodando(s.isRunning))
        .catch(() => {});
    }

    const timer = setInterval(() => setAgora(new Date()), 30000);
    return () => clearInterval(timer);
  }, [isStandalone]);

  const toggleCollapse = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignora indisponibilidade de storage
      }
      return next;
    });
  }, []);

  // Atalho global Cmd+B / Ctrl+B para alternar a sidebar e Cmd+K / Ctrl+K para ir ao Pipeline
  useEffect(() => {
    if (isStandalone) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleCollapse();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        router.push('/pipeline');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isStandalone, toggleCollapse, router]);

  if (isStandalone) {
    return <>{children}</>;
  }

  const matchedRoute = ROUTE_TITLES.find(
    (r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`)
  );
  const currentTitle = matchedRoute ? matchedRoute.title : 'Dashboard';

  const scheduleStatus = getStatusHorariosAgente(agora, roboRodando);
  const minerandoAgora = scheduleStatus.roboRodandoAgora;
  const enviosAtivosAgora = scheduleStatus.emHorarioComercial;
  const statusPillLabel = minerandoAgora
    ? 'Robô minerando'
    : enviosAtivosAgora
      ? 'Envios ativos · Robô inativo'
      : 'Agente inativo';

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#09090B] text-[#FAFAFA]">
      <Sidebar
        isCollapsed={isCollapsed}
        onToggleCollapse={toggleCollapse}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
        unreadInboxCount={unreadInboxCount}
        agentWorking={minerandoAgora}
        agentStatusLabel={statusPillLabel}
        agentStatusTitle={scheduleStatus.resumoLabel}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#09090B]">
        {/* Barra Superior Compacta */}
        <header className="h-14 shrink-0 bg-[#09090B] border-b border-zinc-800/80 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#111113] transition cursor-pointer"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1.5 text-xs text-zinc-400 truncate select-none">
              <span className="text-zinc-500">BDR Flow</span>
              <span className="text-zinc-600">/</span>
              <span className="text-[#FAFAFA] font-medium truncate">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => router.push('/pipeline')}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111113] border border-zinc-800/80 hover:border-zinc-700 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-zinc-500" />
              <span>Buscar escola ou decisor...</span>
              <kbd className="ml-2 px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-500">
                ⌘K
              </kbd>
            </button>

            <Link
              href="/agente"
              title={`${scheduleStatus.resumoLabel} · ${scheduleStatus.proximoTurnoLabel}`}
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap transition ${
                minerandoAgora
                  ? 'bg-[#10B981]/10 hover:bg-[#10B981]/15 border-[#10B981]/30 text-[#10B981]'
                  : 'bg-[#111113] hover:bg-zinc-900 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  minerandoAgora ? 'bg-[#10B981] animate-pulse' : 'bg-zinc-600'
                }`}
              />
              <span>{statusPillLabel}</span>
            </Link>

            <Link
              href="/pipeline"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold shadow-xs transition active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ver Pipeline</span>
            </Link>
          </div>
        </header>

        {/* Container principal rolável que se adapta imediatamente ao recolhimento da sidebar */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}
