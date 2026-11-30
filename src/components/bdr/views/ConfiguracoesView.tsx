'use client';

import React, { useState } from 'react';
import { Save, CheckCircle2 } from 'lucide-react';

export default function ConfiguracoesView() {
  const [personalizacaoIA, setPersonalizacaoIA] = useState(true);
  const [pausarResposta, setPausarResposta] = useState(true);
  const [resumoDiario, setResumoDiario] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const handleSalvar = (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    setTimeout(() => {
      setSalvando(false);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2500);
    }, 500);
  };

  return (
    <div className="space-y-6">
      {/* CABEÇALHO */}
      <div>
        <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
          WORKSPACE · PREFERÊNCIAS GERAIS
        </div>
        <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
          Configurações
        </h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Ajustes globais do workspace, regras de cadência e preferências do agente autônomo.
        </p>
      </div>

      {/* PAINEL: PREFERÊNCIAS DO AGENTE */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-5 max-w-3xl">
        <div className="pb-3 border-b border-white/8 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-[#FAFAFA]">Preferências do agente</h2>
            <p className="text-[11px] text-[#52525B]">
              Comportamento padrão para novos contatos e respostas no workspace BDR Flow
            </p>
          </div>
          <span className="text-[10px] font-mono text-[#52525B]">BDR-V1.0</span>
        </div>

        <form onSubmit={handleSalvar} className="space-y-4">
          <div className="divide-y divide-white/6">
            {/* Opção 1: Personalização por IA */}
            <div className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">Personalização por IA</span>
                <span className="text-[11px] text-[#9CA3AF] block mt-0.5">
                  Gera ganchos e linhas de abertura individuais para cada decisor antes de enfileirar disparos.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPersonalizacaoIA(!personalizacaoIA)}
                className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer relative shrink-0 ${
                  personalizacaoIA ? 'bg-[#10B981]' : 'bg-[#1A1A1E] border border-white/12'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    personalizacaoIA ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Opção 2: Pausar ao receber resposta */}
            <div className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">Pausar ao receber resposta</span>
                <span className="text-[11px] text-[#9CA3AF] block mt-0.5">
                  Interrompe imediatamente qualquer sequência futura de e-mails assim que o lead responder.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPausarResposta(!pausarResposta)}
                className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer relative shrink-0 ${
                  pausarResposta ? 'bg-[#10B981]' : 'bg-[#1A1A1E] border border-white/12'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    pausarResposta ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Opção 3: Resumo diário */}
            <div className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">Resumo diário</span>
                <span className="text-[11px] text-[#9CA3AF] block mt-0.5">
                  Receba às 08h de Brasília um resumo com taxas de abertura, reuniões agendadas e novos leads.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setResumoDiario(!resumoDiario)}
                className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer relative shrink-0 ${
                  resumoDiario ? 'bg-[#10B981]' : 'bg-[#1A1A1E] border border-white/12'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    resumoDiario ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-white/8 flex items-center justify-between">
            <span className="text-xs text-[#10B981] flex items-center gap-1.5">
              {salvo && (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Configurações salvas com sucesso!</span>
                </>
              )}
            </span>

            <button
              type="submit"
              disabled={salvando}
              className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{salvando ? 'Salvando...' : 'Salvar'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
