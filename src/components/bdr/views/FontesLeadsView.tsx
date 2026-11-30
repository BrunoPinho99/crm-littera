'use client';

import React, { useState } from 'react';
import {
  Sparkles,
  Plus,
  Globe2,
  FileSpreadsheet,
  CheckCircle2,
  Sliders,
  MapPin,
  Users,
  Briefcase,
} from 'lucide-react';
import { LinkedInIcon } from '../LinkedInIcon';

interface FontesLeadsViewProps {
  onOpenAdicionarFonteModal: () => void;
}

export default function FontesLeadsView({
  onOpenAdicionarFonteModal,
}: FontesLeadsViewProps) {
  const [fontes, setFontes] = useState([
    {
      id: 'linkedin',
      nome: 'LinkedIn',
      descricao: 'Busca por cargo, setor e localização',
      ativo: true,
      icon: LinkedInIcon,
      leadsDescobertos: 842,
    },
    {
      id: 'web',
      nome: 'Enriquecimento web',
      descricao: 'Descoberta em sites e bases públicas',
      ativo: true,
      icon: Globe2,
      leadsDescobertos: 520,
    },
    {
      id: 'csv',
      nome: 'Importação CSV',
      descricao: 'Envie sua própria base de contatos',
      ativo: false,
      icon: FileSpreadsheet,
      leadsDescobertos: 312,
    },
  ]);

  const [toast, setToast] = useState<string | null>(null);

  const toggleFonte = (id: string) => {
    setFontes((prev) =>
      prev.map((f) => {
        if (f.id === id) {
          const novoEstado = !f.ativo;
          setToast(`${f.nome} ${novoEstado ? 'ativado' : 'pausado'}`);
          setTimeout(() => setToast(null), 2000);
          return { ...f, ativo: novoEstado };
        }
        return f;
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* TOAST FEEDBACK */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#141417] border border-white/16 text-xs text-[#FAFAFA] shadow-xl animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          <span>{toast}</span>
        </div>
      )}

      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
            CANAIS DE AQUISIÇÃO E PROSPECÇÃO
          </div>
          <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
            Fontes de leads
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Configure e ative fontes para que o Agente de IA descubra decisores de forma contínua.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAdicionarFonteModal}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Adicionar fonte</span>
        </button>
      </div>

      {/* CARDS COM INTERRUPTORES */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {fontes.map((f) => {
          const Icon = f.icon;
          return (
            <div
              key={f.id}
              className={`bg-[#141417] border rounded-2xl p-5 space-y-4 transition ${
                f.ativo ? 'border-white/12' : 'border-white/6 opacity-85'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-[#1A1A1E] text-white flex items-center justify-center border border-white/8">
                  <Icon className="w-4 h-4 text-[#FAFAFA]" />
                </div>

                {/* SWITCH INTERRUPTOR */}
                <button
                  type="button"
                  onClick={() => toggleFonte(f.id)}
                  className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer relative ${
                    f.ativo ? 'bg-[#10B981]' : 'bg-[#1A1A1E] border border-white/12'
                  }`}
                  title={f.ativo ? 'Desativar fonte' : 'Ativar fonte'}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      f.ativo ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#FAFAFA]">{f.nome}</h3>
                <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">{f.descricao}</p>
              </div>

              <div className="pt-2 border-t border-white/6 flex items-center justify-between text-[11px]">
                <span className="text-[#52525B]">Leads gerados</span>
                <span className="font-mono text-[#FAFAFA] font-medium">{f.leadsDescobertos}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* PAINEL: CRITÉRIOS DE DESCOBERTA */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/8">
          <div>
            <h2 className="text-sm font-medium text-[#FAFAFA]">Critérios de descoberta ativos</h2>
            <p className="text-[11px] text-[#52525B]">Regras globais que o agente obedece ao varrer novas contas</p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-mono text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/20">
            Filtro ativo
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div className="p-4 rounded-xl bg-[#0E0E11] border border-white/6 space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
              <MapPin className="w-3.5 h-3.5 text-[#60A5FA]" />
              <span>Localização</span>
            </div>
            <div className="text-sm font-semibold text-[#FAFAFA]">Brasil</div>
            <span className="text-[11px] text-[#52525B] block">Capitais e polos comerciais B2B</span>
          </div>

          <div className="p-4 rounded-xl bg-[#0E0E11] border border-white/6 space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
              <Users className="w-3.5 h-3.5 text-[#60A5FA]" />
              <span>Número de funcionários</span>
            </div>
            <div className="text-sm font-semibold text-[#FAFAFA]">51–500</div>
            <span className="text-[11px] text-[#52525B] block">Segmento Mid-market e Scale-ups</span>
          </div>

          <div className="p-4 rounded-xl bg-[#0E0E11] border border-white/6 space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
              <Briefcase className="w-3.5 h-3.5 text-[#F97316]" />
              <span>Cargos e Decisores</span>
            </div>
            <div className="text-sm font-semibold text-[#FAFAFA]">Head, Diretor, VP</div>
            <span className="text-[11px] text-[#52525B] block">Vendas, Growth, Operações e TI</span>
          </div>
        </div>
      </div>
    </div>
  );
}
