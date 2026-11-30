'use client';

import React, { useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Filter,
  Download,
  Mail,
  Calendar,
  Phone,
  MessageSquare,
  ExternalLink,
  SlidersHorizontal,
  CheckCircle2,
} from 'lucide-react';
import { BDRLead, BDRPeriod, BDRTab } from '../BDRTypes';

interface DashboardViewProps {
  period: BDRPeriod;
  onNavigateTab: (tab: BDRTab) => void;
  onSelectLeadForInbox?: (leadNome: string) => void;
}

export default function DashboardView({
  period,
  onNavigateTab,
  onSelectLeadForInbox,
}: DashboardViewProps) {
  const [filterActive, setFilterActive] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const periodLabels: Record<BDRPeriod, string> = {
    '7d': 'ÚLTIMOS 7 DIAS',
    '30d': 'ÚLTIMOS 30 DIAS',
    'trimestre': 'ESTE TRIMESTRE',
  };

  const leadsRecentes: BDRLead[] = [
    {
      id: '1',
      nome: 'Marina Freitas',
      cargo: 'Head de Vendas',
      empresa: 'Cora',
      status: 'Respondeu',
      ultimoContato: 'Hoje, 10:42',
      email: 'marina.freitas@cora.com.br',
    },
    {
      id: '2',
      nome: 'Rafael Alves',
      cargo: 'Revenue Ops',
      empresa: 'Vindi',
      status: 'Reunião agendada',
      ultimoContato: 'Hoje, 09:18',
      email: 'rafael.alves@vindi.com.br',
    },
    {
      id: '3',
      nome: 'Camila Souza',
      cargo: 'Sales Director',
      empresa: 'Nuvemshop',
      status: 'Em cadência',
      ultimoContato: 'Ontem, 16:04',
      email: 'camila.souza@nuvemshop.com.br',
    },
    {
      id: '4',
      nome: 'Gabriel Lima',
      cargo: 'Growth Manager',
      empresa: 'Conta Azul',
      status: 'E-mail aberto',
      ultimoContato: 'Ontem, 14:36',
      email: 'gabriel.lima@contaazul.com',
    },
    {
      id: '5',
      nome: 'Ana Beatriz',
      cargo: 'VP Comercial',
      empresa: 'Asaas',
      status: 'Reunião agendada',
      ultimoContato: '12 Jun, 11:20',
      email: 'ana.beatriz@asaas.com.br',
    },
  ];

  const atividades = [
    {
      id: '1',
      lead: 'Marina Freitas',
      titulo: 'Marina respondeu seu e-mail',
      detalhe: 'Re: Uma ideia para o time da Cora',
      tempo: 'há 8 min',
      icon: MessageSquare,
      destaqueLaranja: true,
    },
    {
      id: '2',
      lead: 'Rafael Alves',
      titulo: 'Nova reunião agendada',
      detalhe: 'Rafael Alves · quinta, 14h',
      tempo: 'há 1h',
      icon: Calendar,
      destaqueLaranja: false,
    },
    {
      id: '3',
      lead: 'Gabriel Lima',
      titulo: 'E-mail aberto 3 vezes',
      detalhe: 'Gabriel Lima · Conta Azul',
      tempo: 'há 3h',
      icon: Mail,
      destaqueLaranja: false,
    },
    {
      id: '4',
      lead: 'Camila Souza',
      titulo: 'Ligação concluída',
      detalhe: 'Camila Souza · 04:32 min',
      tempo: 'ontem',
      icon: Phone,
      destaqueLaranja: false,
    },
  ];

  const handleExport = () => {
    setToastMessage('Exportando 1.284 leads em CSV...');
    setTimeout(() => setToastMessage(null), 2500);
  };

  const renderStatusBadge = (status: BDRLead['status']) => {
    switch (status) {
      case 'Respondeu':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Respondeu
          </span>
        );
      case 'Reunião agendada':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F97316]/10 text-[#F97316] border border-[#F97316]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />
            Reunião agendada
          </span>
        );
      case 'Em cadência':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#60A5FA]/10 text-[#60A5FA] border border-[#60A5FA]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
            Em cadência
          </span>
        );
      case 'E-mail aberto':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/5 text-[#9CA3AF] border border-white/8">
            <Mail className="w-2.5 h-2.5 text-[#9CA3AF]" />
            E-mail aberto
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/5 text-[#9CA3AF] border border-white/8">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* TOAST FEEDBACK */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#141417] border border-white/16 text-xs text-[#FAFAFA] shadow-xl animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* CABEÇALHO DA PÁGINA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
            VISÃO GERAL · {periodLabels[period]}
          </div>
          <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
            Pipeline de prospecção
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('leads')}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-medium text-[#FAFAFA] border border-white/8 transition cursor-pointer self-start sm:self-auto"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#9CA3AF]" />
          <span>Prioridades</span>
        </button>
      </div>

      {/* 4 CARTÕES DE MÉTRICAS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1 */}
        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 transition-colors">
          <span className="text-xs text-[#9CA3AF]">Leads prospectados</span>
          <div className="mt-2 text-[24px] font-bold font-mono text-[#FAFAFA] tracking-tight">
            1.284
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-0.5 text-[#10B981] font-mono font-medium">
              <TrendingUp className="w-3 h-3" />
              +12,4%
            </span>
            <span className="text-[#52525B]">vs. período anterior</span>
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 transition-colors">
          <span className="text-xs text-[#9CA3AF]">Taxa de resposta</span>
          <div className="mt-2 text-[24px] font-bold font-mono text-[#FAFAFA] tracking-tight">
            18,6%
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-0.5 text-[#10B981] font-mono font-medium">
              <TrendingUp className="w-3 h-3" />
              +3,2%
            </span>
            <span className="text-[#52525B]">238 respostas</span>
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 transition-colors">
          <span className="text-xs text-[#9CA3AF]">Reuniões agendadas</span>
          <div className="mt-2 text-[24px] font-bold font-mono text-[#FAFAFA] tracking-tight">
            42
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-0.5 text-[#10B981] font-mono font-medium">
              <TrendingUp className="w-3 h-3" />
              +8,1%
            </span>
            <span className="text-[#52525B]">3 nesta semana</span>
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 transition-colors">
          <span className="text-xs text-[#9CA3AF]">Conversão total</span>
          <div className="mt-2 text-[24px] font-bold font-mono text-[#FAFAFA] tracking-tight">
            6,8%
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-0.5 text-[#EF4444] font-mono font-medium">
              <TrendingDown className="w-3 h-3" />
              -0,4%
            </span>
            <span className="text-[#52525B]">87 oportunidades</span>
          </div>
        </div>
      </div>

      {/* PAINEL INBOX & ATIVIDADE */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-[#FAFAFA]">Inbox & atividade</h2>
            <p className="text-[11px] text-[#52525B]">Notificações e respostas prioritárias dos decisores</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('inbox')}
            className="text-xs text-[#9CA3AF] hover:text-[#FAFAFA] transition cursor-pointer"
          >
            Ver todas
          </button>
        </div>

        <div className="space-y-2.5">
          {atividades.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                onClick={() => {
                  if (item.destaqueLaranja) {
                    onSelectLeadForInbox?.(item.lead);
                    onNavigateTab('inbox');
                  }
                }}
                className={`p-3 rounded-xl border border-white/6 bg-[#0E0E11]/60 flex items-center justify-between gap-3 transition ${
                  item.destaqueLaranja
                    ? 'hover:border-[#F97316]/40 cursor-pointer'
                    : 'hover:border-white/12'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      item.destaqueLaranja
                        ? 'bg-[#F97316]/10 text-[#F97316] border border-[#F97316]/20'
                        : 'bg-[#1A1A1E] text-[#9CA3AF] border border-white/8'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-medium text-[#FAFAFA] block truncate">
                      {item.titulo}
                    </span>
                    <span className="text-[11px] text-[#9CA3AF] block truncate">
                      {item.detalhe}
                    </span>
                  </div>
                </div>

                <div className="text-[11px] font-mono text-[#52525B] shrink-0">
                  {item.tempo}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* TABELA: LEADS RECENTES */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-[#FAFAFA]">Leads recentes</h2>
            <p className="text-[11px] text-[#52525B]">Contatos com atividade nas últimas 24 horas</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterActive(!filterActive)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer border ${
                filterActive
                  ? 'bg-white text-black border-white'
                  : 'bg-[#1A1A1E] text-[#9CA3AF] hover:text-[#FAFAFA] border-white/8'
              }`}
            >
              <Filter className="w-3 h-3" />
              <span>Filtrar</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-medium text-[#FAFAFA] border border-white/8 transition cursor-pointer"
            >
              <Download className="w-3 h-3 text-[#9CA3AF]" />
              <span>Exportar</span>
            </button>
          </div>
        </div>

        {/* TABELA DE LEADS */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/8 text-[10px] font-mono uppercase tracking-wider text-[#52525B]">
                <th className="pb-3 font-medium">Lead</th>
                <th className="pb-3 font-medium">Empresa</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Último contato</th>
                <th className="pb-3 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {leadsRecentes.map((lead) => (
                <tr key={lead.id} className="hover:bg-[#1A1A1E]/40 transition group">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-[#1A1A1E] border border-white/10 text-[#FAFAFA] flex items-center justify-center text-[10px] font-semibold">
                        {lead.nome
                          .split(' ')
                          .map((n) => n[0])
                          .join('')
                          .slice(0, 2)}
                      </div>
                      <div>
                        <span className="text-xs font-medium text-[#FAFAFA] block group-hover:text-white transition">
                          {lead.nome}
                        </span>
                        <span className="text-[11px] text-[#52525B] block">{lead.cargo}</span>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-2 font-medium text-[#FAFAFA]">{lead.empresa}</td>
                  <td className="py-3 px-2">{renderStatusBadge(lead.status)}</td>
                  <td className="py-3 px-2 font-mono text-[11px] text-[#9CA3AF]">
                    {lead.ultimoContato}
                  </td>
                  <td className="py-3 pl-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectLeadForInbox?.(lead.nome);
                        onNavigateTab('inbox');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] text-[#9CA3AF] hover:text-[#FAFAFA] bg-[#1A1A1E] hover:bg-white/10 border border-white/8 transition cursor-pointer"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
