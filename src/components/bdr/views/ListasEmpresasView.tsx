'use client';

import React, { useState } from 'react';
import {
  Layers,
  Plus,
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  Workflow,
  CheckCircle2,
} from 'lucide-react';
import { LinkedInIcon } from '../LinkedInIcon';
import { BDRListaEmpresa, BDRTab } from '../BDRTypes';

interface ListasEmpresasViewProps {
  onNavigateTab: (tab: BDRTab) => void;
  onOpenCriarListaModal: () => void;
  onOpenNovaCadenciaModal: () => void;
}

export default function ListasEmpresasView({
  onNavigateTab,
  onOpenCriarListaModal,
  onOpenNovaCadenciaModal,
}: ListasEmpresasViewProps) {
  const [selectedList, setSelectedList] = useState<BDRListaEmpresa | null>(null);

  const listas: BDRListaEmpresa[] = [
    {
      id: '1',
      nome: 'SaaS Mid-market BR',
      totalEmpresas: 428,
      percentualEnriquecidas: 73,
    },
    {
      id: '2',
      nome: 'Fintechs em expansão',
      totalEmpresas: 186,
      percentualEnriquecidas: 61,
    },
    {
      id: '3',
      nome: 'E-commerce Enterprise',
      totalEmpresas: 94,
      percentualEnriquecidas: 48,
    },
    {
      id: '4',
      nome: 'Eventos RD Summit',
      totalEmpresas: 312,
      percentualEnriquecidas: 35,
    },
  ];

  const empresasDetalhe = [
    {
      id: '1',
      nome: 'Nuvemshop',
      setor: 'E-commerce Platforms',
      cidade: 'São Paulo, SP',
      decisor: 'Camila Souza (Sales Director)',
      status: 'Enriquecida',
      email: 'camila.souza@nuvemshop.com.br',
      linkedin: 'linkedin.com/in/camilasouza',
      telefone: '+55 11 4003-8822',
    },
    {
      id: '2',
      nome: 'Conta Azul',
      setor: 'Financial SaaS',
      cidade: 'Joinville, SC',
      decisor: 'Gabriel Lima (Growth Manager)',
      status: 'Enriquecida',
      email: 'gabriel.lima@contaazul.com',
      linkedin: 'linkedin.com/in/gabriellima',
      telefone: '+55 47 3431-4700',
    },
    {
      id: '3',
      nome: 'Vindi',
      setor: 'Subscription & Recurring',
      cidade: 'São Paulo, SP',
      decisor: 'Rafael Alves (Revenue Ops)',
      status: 'Enriquecida',
      email: 'rafael.alves@vindi.com.br',
      linkedin: 'linkedin.com/in/rafaelalves',
      telefone: '+55 11 3181-7000',
    },
    {
      id: '4',
      nome: 'Cora',
      setor: 'Fintech B2B',
      cidade: 'São Paulo, SP',
      decisor: 'Marina Freitas (Head de Vendas)',
      status: 'Enriquecida',
      email: 'marina.freitas@cora.com.br',
      linkedin: 'linkedin.com/in/marinafreitas',
      telefone: '+55 11 3230-0610',
    },
    {
      id: '5',
      nome: 'Asaas',
      setor: 'Fintech Payments',
      cidade: 'Joinville, SC',
      decisor: 'Ana Beatriz (VP Comercial)',
      status: 'Enriquecida',
      email: 'ana.beatriz@asaas.com.br',
      linkedin: 'linkedin.com/in/anabeatriz',
      telefone: '+55 47 3803-8800',
    },
  ];

  // Se abriu uma lista, mostra a visão detalhada (drill-down)
  if (selectedList) {
    return (
      <div className="space-y-6">
        {/* CABEÇALHO DO DETALHE */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedList(null)}
              className="p-1.5 rounded-lg bg-[#1A1A1E] text-[#9CA3AF] hover:text-[#FAFAFA] border border-white/8 transition cursor-pointer"
              title="Voltar para todas as listas"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
                LISTA DE EMPRESAS · {selectedList.totalEmpresas} CONTATOS
              </div>
              <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight">
                {selectedList.nome}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenNovaCadenciaModal();
              }}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95"
            >
              <Workflow className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Criar cadência</span>
            </button>
          </div>
        </div>

        {/* PAINEL DE COBERTURA (73%) */}
        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#FAFAFA]">Painel de cobertura de dados</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
                Alta prontidão
              </span>
            </div>
            <span className="text-base font-mono font-bold text-[#FAFAFA]">
              {selectedList.percentualEnriquecidas}% enriquecidas
            </span>
          </div>

          <div className="w-full bg-[#1A1A1E] h-2 rounded-full overflow-hidden">
            <div
              className="bg-[#10B981] h-full rounded-full transition-all duration-500"
              style={{ width: `${selectedList.percentualEnriquecidas}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="p-3 rounded-xl bg-[#0E0E11] border border-white/6 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#60A5FA]/10 text-[#60A5FA] flex items-center justify-center border border-[#60A5FA]/20">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <span className="text-sm font-mono font-bold text-[#FAFAFA]">312</span>
                <span className="text-[11px] text-[#9CA3AF] block">e-mails verificados</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#0E0E11] border border-white/6 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#60A5FA]/10 text-[#60A5FA] flex items-center justify-center border border-[#60A5FA]/20">
                <LinkedInIcon className="w-4 h-4" />
              </div>
              <div>
                <span className="text-sm font-mono font-bold text-[#FAFAFA]">248</span>
                <span className="text-[11px] text-[#9CA3AF] block">perfis do LinkedIn</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#0E0E11] border border-white/6 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#10B981]/10 text-[#10B981] flex items-center justify-center border border-[#10B981]/20">
                <Phone className="w-4 h-4" />
              </div>
              <div>
                <span className="text-sm font-mono font-bold text-[#FAFAFA]">186</span>
                <span className="text-[11px] text-[#9CA3AF] block">telefones encontrados</span>
              </div>
            </div>
          </div>
        </div>

        {/* LISTA DAS EMPRESAS */}
        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-[#FAFAFA]">Empresas mapeadas na lista</h2>
            <span className="text-xs text-[#52525B] font-mono">{empresasDetalhe.length} de {selectedList.totalEmpresas}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/8 text-[10px] font-mono uppercase tracking-wider text-[#52525B]">
                  <th className="pb-3 font-medium">Empresa</th>
                  <th className="pb-3 font-medium">Setor & Cidade</th>
                  <th className="pb-3 font-medium">Decisor Mapeado</th>
                  <th className="pb-3 font-medium">Canais Disponíveis</th>
                  <th className="pb-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {empresasDetalhe.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[#1A1A1E]/40 transition group">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#1A1A1E] border border-white/8 text-[#FAFAFA] flex items-center justify-center font-bold text-xs">
                          {emp.nome[0]}
                        </div>
                        <span className="text-xs font-semibold text-[#FAFAFA] group-hover:text-white">
                          {emp.nome}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-2">
                      <span className="text-xs text-[#FAFAFA] block">{emp.setor}</span>
                      <span className="text-[11px] text-[#52525B]">{emp.cidade}</span>
                    </td>
                    <td className="py-3.5 px-2 text-[#9CA3AF]">{emp.decisor}</td>
                    <td className="py-3.5 px-2">
                      <div className="flex items-center gap-2 text-[#9CA3AF]">
                        <span title={emp.email}><Mail className="w-3.5 h-3.5 text-[#60A5FA]" /></span>
                        <span title={emp.linkedin}><LinkedInIcon className="w-3.5 h-3.5 text-[#60A5FA]" /></span>
                        <span title={emp.telefone}><Phone className="w-3.5 h-3.5 text-[#10B981]" /></span>
                      </div>
                    </td>
                    <td className="py-3.5 pl-4 text-right">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
                        <CheckCircle2 className="w-3 h-3" />
                        {emp.status}
                      </span>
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

  // Visão Geral das Listas (Grid de Cards)
  return (
    <div className="space-y-6">
      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
            ORGANIZAÇÃO DE PIPELINE & ICP
          </div>
          <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
            Listas de empresas
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Segmentação de mercado com enriquecimento contínuo de decisores pelo Agente SDR.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCriarListaModal}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Criar lista</span>
        </button>
      </div>

      {/* GRID DE CARDS DAS LISTAS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {listas.map((lista) => (
          <div
            key={lista.id}
            onClick={() => setSelectedList(lista)}
            className="bg-[#141417] border border-white/8 hover:border-white/16 rounded-2xl p-5 space-y-4 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <div className="w-8 h-8 rounded-lg bg-[#1A1A1E] text-white flex items-center justify-center border border-white/8">
                <Layers className="w-4 h-4 text-[#FAFAFA]" />
              </div>
              <span className="text-[11px] font-mono text-[#9CA3AF] bg-[#1A1A1E] px-2 py-0.5 rounded-md border border-white/6">
                {lista.percentualEnriquecidas}% enriquecidas
              </span>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#FAFAFA] group-hover:text-white transition">
                {lista.nome}
              </h3>
              <p className="text-xs text-[#9CA3AF] mt-1 font-mono">
                {lista.totalEmpresas} empresas cadastradas
              </p>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="w-full bg-[#1A1A1E] h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-[#10B981] h-full rounded-full transition-all duration-300"
                  style={{ width: `${lista.percentualEnriquecidas}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#52525B]">
                <span>Cobertura de decisores</span>
                <span className="text-[#9CA3AF] group-hover:text-white transition">Abrir lista →</span>
              </div>
            </div>
          </div>
        ))}

        {/* CARD TRACEJADO: CRIAR LISTA */}
        <div
          onClick={onOpenCriarListaModal}
          className="border border-dashed border-white/16 hover:border-white/30 rounded-2xl p-5 flex flex-col items-center justify-center text-center space-y-2.5 transition cursor-pointer hover:bg-white/2 min-h-[170px]"
        >
          <div className="w-9 h-9 rounded-full bg-[#1A1A1E] text-[#FAFAFA] flex items-center justify-center border border-white/8">
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </div>
          <div>
            <span className="text-xs font-semibold text-[#FAFAFA] block">Criar lista</span>
            <span className="text-[11px] text-[#52525B]">Importar ou filtrar novo segmento</span>
          </div>
        </div>
      </div>
    </div>
  );
}
