'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Filter,
  Download,
  Mail,
  Calendar,
  Phone,
  MessageSquare,
  ExternalLink,
  SlidersHorizontal,
  CheckCircle2,
  Bot,
  Inbox as InboxIcon,
} from 'lucide-react';
import { BDRPeriod, BDRTab } from '../BDRTypes';
import { DashboardRealData } from '@/actions/dashboard';

interface DashboardViewProps {
  period: BDRPeriod;
  data?: DashboardRealData;
  onNavigateTab: (tab: BDRTab) => void;
  onSelectLeadForInbox?: (leadNome: string) => void;
}

const EMPTY_DATA: DashboardRealData = {
  metrics: {
    totalEscolas: 0,
    estoqueCenso: 0,
    prontasQualificadas: 0,
    contatadas: 0,
    respostasTotal: 0,
    taxaRespostaPct: '0,0%',
    reunioesAgendadas: 0,
    oportunidadesAtivas: 0,
    taxaConversaoPct: '0,0%',
    comEmail: 0,
    comTelefone: 0,
    comInstagram: 0,
    comSite: 0,
  },
  atividades: [],
  leadsRecentes: [],
  csvExportRows: [],
};

function renderStatusBadge(statusFunil: string) {
  switch (statusFunil) {
    case 'respondido':
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
          Respondeu
        </span>
      );
    case 'reuniao_agendada':
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F97316]/10 text-[#F97316] border border-[#F97316]/20">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />
          Reunião agendada
        </span>
      );
    case 'em_sequencia':
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#60A5FA]/10 text-[#60A5FA] border border-[#60A5FA]/20">
          <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
          Em cadência
        </span>
      );
    case 'contato_enviado':
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-500/10 text-sky-400 border border-sky-500/20">
          <Mail className="w-2.5 h-2.5" />
          Contato enviado
        </span>
      );
    case 'sem_interesse':
    case 'descadastrado':
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-500/10 text-red-400 border border-red-500/20">
          Descartada
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/5 text-[#9CA3AF] border border-white/8">
          Pronta / Nova
        </span>
      );
  }
}

function getActivityIcon(tipo: DashboardRealData['atividades'][number]['tipo']) {
  switch (tipo) {
    case 'resposta':
      return MessageSquare;
    case 'reuniao':
      return Calendar;
    case 'whatsapp':
      return Phone;
    case 'agente':
      return Bot;
    default:
      return Mail;
  }
}

export default function DashboardView({
  period,
  data = EMPTY_DATA,
  onNavigateTab,
  onSelectLeadForInbox,
}: DashboardViewProps) {
  const [onlyWithContactChannel, setOnlyWithContactChannel] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const periodLabels: Record<BDRPeriod, string> = {
    '7d': 'ÚLTIMOS 7 DIAS',
    '30d': 'VISÃO ATUAL DO FUNIL',
    'trimestre': 'ESTE TRIMESTRE',
  };

  const visibleLeads = useMemo(() => {
    if (!onlyWithContactChannel) return data.leadsRecentes;
    return data.leadsRecentes.filter((l) => Boolean(l.email || l.telefone || l.instagram));
  }, [data.leadsRecentes, onlyWithContactChannel]);

  const handleExport = () => {
    const rows = data.csvExportRows;
    if (rows.length === 0) {
      setToastMessage('Nenhuma escola real encontrada para exportar.');
      setTimeout(() => setToastMessage(null), 2500);
      return;
    }
    const headers = [
      'Escola',
      'Cidade',
      'UF',
      'Score',
      'Status',
      'Decisor',
      'Cargo',
      'Email',
      'Telefone',
      'Instagram',
      'Site',
    ];
    const escapeCell = (val: string | number) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csv = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.escola,
          r.cidade,
          r.uf,
          r.score,
          r.status,
          r.decisor,
          r.cargo,
          r.email,
          r.telefone,
          r.instagram,
          r.site,
        ]
          .map(escapeCell)
          .join(',')
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crm-littera-escolas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    setToastMessage(`Exportando ${rows.length} escolas reais em CSV.`);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const { metrics } = data;

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#141417] border border-white/16 text-xs text-[#FAFAFA] shadow-xl">
          <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* CABEÇALHO DA PÁGINA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
            DADOS REAIS DO SUPABASE · {periodLabels[period]}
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
          <span>Abrir Pipeline</span>
        </button>
      </div>

      {/* 4 CARTÕES DE MÉTRICAS REAIS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5">
          <span className="text-xs text-[#9CA3AF]">Leads entregues</span>
          <div className="mt-2 text-[24px] font-bold font-mono text-[#FAFAFA] tracking-tight">
            {metrics.totalEscolas.toLocaleString('pt-BR')}
          </div>
          <div className="mt-2 text-[11px] text-[#71717A]">
            {metrics.prontasQualificadas} prontas · {metrics.estoqueCenso} no estoque do agente
          </div>
        </div>

        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5">
          <span className="text-xs text-[#9CA3AF]">Canais de prospecção</span>
          <div className="mt-2 text-[24px] font-bold font-mono text-[#FAFAFA] tracking-tight">
            {metrics.comEmail + metrics.comInstagram}
          </div>
          <div className="mt-2 text-[11px] text-[#71717A]">
            {metrics.comEmail} e-mail · {metrics.comTelefone} tel · {metrics.comInstagram} IG · {metrics.comSite} sites
          </div>
        </div>

        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5">
          <span className="text-xs text-[#9CA3AF]">Taxa de resposta</span>
          <div className="mt-2 text-[24px] font-bold font-mono text-[#FAFAFA] tracking-tight">
            {metrics.taxaRespostaPct}
          </div>
          <div className="mt-2 text-[11px] text-[#71717A]">
            {metrics.respostasTotal} respostas em {metrics.contatadas} contatadas
          </div>
        </div>

        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5">
          <span className="text-xs text-[#9CA3AF]">Reuniões agendadas</span>
          <div className="mt-2 text-[24px] font-bold font-mono text-[#FAFAFA] tracking-tight">
            {metrics.reunioesAgendadas}
          </div>
          <div className="mt-2 text-[11px] text-[#71717A]">
            {metrics.oportunidadesAtivas} oportunidades · {metrics.taxaConversaoPct} conversão
          </div>
        </div>
      </div>

      {/* PAINEL INBOX & ATIVIDADE REAL */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-[#FAFAFA]">Inbox &amp; atividade recente</h2>
            <p className="text-[11px] text-[#52525B]">
              Eventos reais registrados no banco (respostas, reuniões, envios e agente)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('inbox')}
            className="text-xs text-[#9CA3AF] hover:text-[#FAFAFA] transition cursor-pointer"
          >
            Ver inbox
          </button>
        </div>

        {data.atividades.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-white/10 text-center space-y-1">
            <InboxIcon className="w-5 h-5 text-zinc-500 mx-auto" />
            <p className="text-xs text-zinc-400">
              Nenhuma resposta ou interação registrada ainda.
            </p>
            <p className="text-[11px] text-zinc-500">
              Inicie uma cadência no Pipeline ou aprove envios na Fila para começar a acompanhar.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {data.atividades.map((item) => {
              const Icon = getActivityIcon(item.tipo);
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (item.tipo === 'resposta') {
                      onSelectLeadForInbox?.(item.escolaNome);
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
        )}
      </div>

      {/* TABELA: ESCOLAS REAIS PRIORIZADAS */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-[#FAFAFA]">Escolas com dados para prospecção</h2>
            <p className="text-[11px] text-[#52525B]">
              Leads reais do Supabase ordenados por atividade recente e dados de contato
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyWithContactChannel(!onlyWithContactChannel)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer border ${
                onlyWithContactChannel
                  ? 'bg-white text-black border-white'
                  : 'bg-[#1A1A1E] text-[#9CA3AF] hover:text-[#FAFAFA] border-white/8'
              }`}
            >
              <Filter className="w-3 h-3" />
              <span>Com canal direto</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-medium text-[#FAFAFA] border border-white/8 transition cursor-pointer"
            >
              <Download className="w-3 h-3 text-[#9CA3AF]" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/8 text-[10px] font-mono uppercase tracking-wider text-[#52525B]">
                <th className="pb-3 font-medium">Escola</th>
                <th className="pb-3 font-medium">Decisor / Contato</th>
                <th className="pb-3 font-medium">Canais</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {visibleLeads.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-zinc-500">
                    Nenhuma escola encontrada com os filtros atuais.
                  </td>
                </tr>
              ) : (
                visibleLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-[#1A1A1E]/40 transition group">
                    <td className="py-3 pr-4">
                      <span className="text-xs font-medium text-[#FAFAFA] block">
                        {lead.escolaNome}
                      </span>
                      <span className="text-[11px] text-[#52525B] block">
                        {lead.cidadeUf} {lead.score !== null ? `· Score ${lead.score}` : ''}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      <span className="text-xs text-[#FAFAFA] block">{lead.decisorNome}</span>
                      <span className="text-[11px] text-[#52525B] block">{lead.decisorCargo}</span>
                    </td>
                    <td className="py-3 px-2 space-y-0.5 text-[11px] text-[#9CA3AF]">
                      {lead.email && <div className="truncate max-w-[220px]">{lead.email}</div>}
                      {lead.telefone && <div className="font-mono">{lead.telefone}</div>}
                      {lead.instagram && <div className="text-pink-400">{lead.instagram}</div>}
                      {!lead.email && !lead.telefone && !lead.instagram && (
                        <span className="text-[#52525B]">Sem canal</span>
                      )}
                    </td>
                    <td className="py-3 px-2">{renderStatusBadge(lead.statusFunil)}</td>
                    <td className="py-3 pl-4 text-right">
                      <Link
                        href="/pipeline"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] text-[#9CA3AF] hover:text-[#FAFAFA] bg-[#1A1A1E] hover:bg-white/10 border border-white/8 transition"
                      >
                        <span>Pipeline</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
