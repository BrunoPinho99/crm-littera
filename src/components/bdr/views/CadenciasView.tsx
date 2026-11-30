'use client';

import React, { useState } from 'react';
import {
  Workflow,
  Plus,
  ArrowRight,
  Mail,
  Phone,
  Zap,
  Edit2,
  Pause,
  SlidersHorizontal,
} from 'lucide-react';
import { BDRCadencia } from '../BDRTypes';
import AutomationFlowBuilder from './AutomationFlowBuilder';

interface CadenciasViewProps {
  onOpenNovaCadenciaModal: () => void;
}

export default function CadenciasView({
  onOpenNovaCadenciaModal,
}: CadenciasViewProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [selectedCadenciaNome, setSelectedCadenciaNome] = useState('Cadência outbound · Mid-market');
  const [toast, setToast] = useState<string | null>(null);

  const cadencias: BDRCadencia[] = [
    {
      id: '1',
      nome: 'Outbound Mid-market',
      status: 'Ativa',
      leadsAtivos: 248,
      taxaResposta: '18,6%',
      reunioes: '21 reuniões',
    },
    {
      id: '2',
      nome: 'Fintech Founders',
      status: 'Ativa',
      leadsAtivos: 164,
      taxaResposta: '22,1%',
      reunioes: '14 reuniões',
    },
    {
      id: '3',
      nome: 'Reativação Q2',
      status: 'Pausada',
      leadsAtivos: 128,
      taxaResposta: '9,4%',
      reunioes: '5 reuniões',
    },
    {
      id: '4',
      nome: 'Evento RD Summit',
      status: 'Rascunho',
      leadsAtivos: 72,
      taxaResposta: '—',
      reunioes: '—',
    },
  ];

  const handlePublish = () => {
    setToast('Alterações publicadas com sucesso na cadência!');
    setTimeout(() => {
      setToast(null);
      setIsEditing(false);
    }, 1800);
  };

  const renderStatusBadge = (status: BDRCadencia['status']) => {
    switch (status) {
      case 'Ativa':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
            Ativa
          </span>
        );
      case 'Pausada':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F97316]/10 text-[#F97316] border border-[#F97316]/20">
            <Pause className="w-2.5 h-2.5" />
            Pausada
          </span>
        );
      case 'Rascunho':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/5 text-[#9CA3AF] border border-white/8">
            Rascunho
          </span>
        );
    }
  };

  // MODO EDITOR VISUAL DE FLUXO DA AUTOMAÇÃO
  if (isEditing) {
    return (
      <AutomationFlowBuilder
        onBack={() => setIsEditing(false)}
        cadenciaNome={selectedCadenciaNome}
      />
    );
  }

  // MODO PRINCIPAL: QUADRO DE AUTOMAÇÕES + TABELA DE TODAS AS CADÊNCIAS
  return (
    <div className="space-y-6">
      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
            AUTOMAÇÃO DE SEQUÊNCIAS E CADÊNCIAS MULTICANAL
          </div>
          <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
            Cadências
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Crie e personalize automações completas e fluxos visuais para acelerar o processo comercial.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setSelectedCadenciaNome('Cadência outbound · Mid-market');
              setIsEditing(true);
            }}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-[#FAFAFA] text-xs font-semibold border border-white/12 shadow-xs transition cursor-pointer active:scale-95"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#F97316]" />
            <span>Editor visual de automação</span>
          </button>

          <button
            type="button"
            onClick={onOpenNovaCadenciaModal}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Nova cadência</span>
          </button>
        </div>
      </div>

      {/* QUADRO VISUAL DE AUTOMAÇÕES */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[#FAFAFA]">
                Cadência outbound · Mid-market
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                Rodando
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF] mt-0.5">
              Ativa em 248 leads · 18,6% de resposta
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-medium text-[#FAFAFA] border border-white/8 transition cursor-pointer self-start sm:self-auto"
          >
            <Edit2 className="w-3 h-3 text-[#9CA3AF]" />
            <span>Editar automação</span>
          </button>
        </div>

        {/* CONTAINER COM FUNDO PONTILHADO E NÓS ESCUROS */}
        <div className="bg-grid-dots rounded-2xl p-6 border border-white/8 overflow-x-auto">
          <div className="flex items-center min-w-max gap-3 py-2">
            {/* NÓ 1: GATILHO (DESTAQUE EM LARANJA #F97316) */}
            <div className="w-60 p-4 rounded-xl bg-[#141417] border border-[#F97316]/40 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#F97316] font-semibold">
                  Gatilho
                </span>
                <div className="p-1 rounded-md bg-[#F97316]/15 text-[#F97316]">
                  <Zap className="w-3.5 h-3.5" />
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">Lead adicionado</span>
                <span className="text-[11px] text-[#9CA3AF] block mt-0.5">Lista: Mid-market BR</span>
              </div>
            </div>

            {/* CONECTOR: IMEDIATO */}
            <div className="flex flex-col items-center px-1 text-[10px] font-mono text-[#52525B]">
              <span className="mb-0.5">imediato</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#52525B]" />
            </div>

            {/* NÓ 2: PASSO 01 - E-MAIL INICIAL */}
            <div className="w-60 p-4 rounded-xl bg-[#141417] border border-white/12 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#9CA3AF]">
                  Passo 01
                </span>
                <div className="p-1 rounded-md bg-white/10 text-white">
                  <Mail className="w-3.5 h-3.5" />
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">E-mail inicial</span>
                <span className="text-[11px] text-[#9CA3AF] block mt-0.5">Personalizado por IA</span>
              </div>
            </div>

            {/* CONECTOR: + 2 DIAS */}
            <div className="flex flex-col items-center px-1 text-[10px] font-mono text-[#52525B]">
              <span className="mb-0.5">+ 2 dias</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#52525B]" />
            </div>

            {/* NÓ 3: PASSO 02 - FOLLOW-UP */}
            <div className="w-60 p-4 rounded-xl bg-[#141417] border border-white/12 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#9CA3AF]">
                  Passo 02
                </span>
                <div className="p-1 rounded-md bg-white/10 text-white">
                  <Mail className="w-3.5 h-3.5" />
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">Follow-up</span>
                <span className="text-[11px] text-[#9CA3AF] block mt-0.5">Se não respondeu</span>
              </div>
            </div>

            {/* CONECTOR: + 3 DIAS */}
            <div className="flex flex-col items-center px-1 text-[10px] font-mono text-[#52525B]">
              <span className="mb-0.5">+ 3 dias</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#52525B]" />
            </div>

            {/* NÓ 4: PASSO 03 - LIGAÇÃO */}
            <div className="w-60 p-4 rounded-xl bg-[#141417] border border-white/12 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#9CA3AF]">
                  Passo 03
                </span>
                <div className="p-1 rounded-md bg-white/10 text-white">
                  <Phone className="w-3.5 h-3.5" />
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">Ligação</span>
                <span className="text-[11px] text-[#9CA3AF] block mt-0.5">Tarefa manual</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* TABELA: TODAS AS CADÊNCIAS */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-[#FAFAFA]">Todas as cadências</h2>
          <span className="text-xs text-[#52525B] font-mono">{cadencias.length} cadências</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/8 text-[10px] font-mono uppercase tracking-wider text-[#52525B]">
                <th className="pb-3 font-medium">Nome da Cadência</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Leads Ativos</th>
                <th className="pb-3 font-medium">Taxa de Resposta</th>
                <th className="pb-3 font-medium">Reuniões</th>
                <th className="pb-3 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {cadencias.map((cad) => (
                <tr key={cad.id} className="hover:bg-[#1A1A1E]/40 transition group">
                  <td className="py-3.5 pr-4 font-semibold text-[#FAFAFA] group-hover:text-white">
                    {cad.nome}
                  </td>
                  <td className="py-3.5 px-2">{renderStatusBadge(cad.status)}</td>
                  <td className="py-3.5 px-2 font-mono text-[#FAFAFA]">{cad.leadsAtivos} leads</td>
                  <td className="py-3.5 px-2 font-mono text-[#FAFAFA]">{cad.taxaResposta}</td>
                  <td className="py-3.5 px-2 font-mono text-[#9CA3AF]">{cad.reunioes}</td>
                  <td className="py-3.5 pl-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCadenciaNome(cad.nome);
                        setIsEditing(true);
                      }}
                      className="px-3 py-1 rounded-full text-[11px] text-[#9CA3AF] hover:text-[#FAFAFA] bg-[#1A1A1E] hover:bg-white/10 border border-white/8 transition cursor-pointer"
                    >
                      Editar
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
