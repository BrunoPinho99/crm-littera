'use client';

import React, { useState } from 'react';
import { Check, CheckCircle2, Save, User, Building2, Globe, Target } from 'lucide-react';

export default function SobreVoceView() {
  const [nome, setNome] = useState('Bruno Martins');
  const [cargo, setCargo] = useState('Head de Growth');
  const [empresa, setEmpresa] = useState('BDR Flow');
  const [website, setWebsite] = useState('bdrflow.com.br');
  const [propostaValor, setPropostaValor] = useState(
    'Ajudamos times B2B a criar pipelines previsíveis com prospecção inteligente.'
  );
  const [mercados, setMercados] = useState('SaaS B2B, Fintech e E-commerce');
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const handleSalvar = (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    setTimeout(() => {
      setSalvando(false);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2500);
    }, 600);
  };

  return (
    <div className="space-y-6">
      {/* CABEÇALHO */}
      <div>
        <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
          POSICIONAMENTO E CONTEXTO DE PROSPECÇÃO
        </div>
        <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
          Sobre você e perfil
        </h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Essas informações são usadas pelo Agente de IA para calibrar a linguagem dos e-mails e ganchos personalizados.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* PAINEL PRINCIPAL: DADOS DE POSICIONAMENTO */}
        <div className="lg:col-span-2 bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-white/8">
            <h2 className="text-sm font-medium text-[#FAFAFA]">Posicionamento comercial</h2>
            <span className="text-[11px] font-mono text-[#52525B]">Contexto do remetente</span>
          </div>

          <form onSubmit={handleSalvar} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#FAFAFA] mb-1.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#9CA3AF]" />
                  <span>Nome completo</span>
                </label>
                <input
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs px-3.5 py-2.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#FAFAFA] mb-1.5 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-[#9CA3AF]" />
                  <span>Cargo / Função</span>
                </label>
                <input
                  type="text"
                  value={cargo}
                  onChange={(e) => setCargo(e.target.value)}
                  className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs px-3.5 py-2.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#FAFAFA] mb-1.5 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#9CA3AF]" />
                  <span>Empresa</span>
                </label>
                <input
                  type="text"
                  value={empresa}
                  onChange={(e) => setEmpresa(e.target.value)}
                  className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs px-3.5 py-2.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#FAFAFA] mb-1.5 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#9CA3AF]" />
                  <span>Website institucional</span>
                </label>
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs px-3.5 py-2.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#FAFAFA] mb-1.5">
                Proposta de valor principal
              </label>
              <textarea
                rows={3}
                value={propostaValor}
                onChange={(e) => setPropostaValor(e.target.value)}
                className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs p-3 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition leading-relaxed"
              />
              <span className="text-[11px] text-[#52525B] mt-1 block">
                O agente usa essa frase para estruturar o pitch de 1 frase nos passos 01 e 02 das cadências.
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#FAFAFA] mb-1.5">
                Mercados-alvo & Segmentos
              </label>
              <input
                type="text"
                value={mercados}
                onChange={(e) => setMercados(e.target.value)}
                className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs px-3.5 py-2.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
              />
            </div>

            <div className="pt-2 flex items-center justify-between">
              <span className="text-xs text-[#10B981] flex items-center gap-1.5">
                {salvo && (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Alterações salvas com sucesso!</span>
                  </>
                )}
              </span>

              <button
                type="submit"
                disabled={salvando}
                className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{salvando ? 'Salvando...' : 'Salvar alterações'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* PAINEL LATERAL: COMPLETUDE DO PERFIL */}
        <div className="space-y-4">
          <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#9CA3AF]">Completude do perfil</span>
              <span className="text-sm font-mono font-bold text-[#FAFAFA]">84%</span>
            </div>

            {/* BARRA DE PROGRESSO */}
            <div className="w-full bg-[#1A1A1E] h-1.5 rounded-full overflow-hidden">
              <div className="h-full bg-[#10B981] rounded-full" style={{ width: '84%' }} />
            </div>

            {/* CHECKLIST */}
            <div className="pt-2 space-y-2.5 text-xs">
              <div className="flex items-center gap-2.5 text-[#FAFAFA]">
                <div className="w-4 h-4 rounded-full bg-[#10B981]/15 text-[#10B981] flex items-center justify-center border border-[#10B981]/30 shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </div>
                <span>Dados da empresa</span>
              </div>

              <div className="flex items-center gap-2.5 text-[#FAFAFA]">
                <div className="w-4 h-4 rounded-full bg-[#10B981]/15 text-[#10B981] flex items-center justify-center border border-[#10B981]/30 shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </div>
                <span>Persona principal</span>
              </div>

              <div className="flex items-center gap-2.5 text-[#FAFAFA]">
                <div className="w-4 h-4 rounded-full bg-[#10B981]/15 text-[#10B981] flex items-center justify-center border border-[#10B981]/30 shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </div>
                <span>Proposta de valor</span>
              </div>

              <div className="flex items-center gap-2.5 text-[#52525B]">
                <div className="w-4 h-4 rounded-full border border-white/12 flex items-center justify-center shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-white/20" />
                </div>
                <span>Cases de sucesso (pendente)</span>
              </div>
            </div>
          </div>

          {/* DICA OPERACIONAL */}
          <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-2">
            <span className="text-xs font-semibold text-[#FAFAFA] block">Dica de Conversão</span>
            <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
              Adicionar ao menos um case de sucesso de clientes SaaS B2B aumentará a taxa de resposta em cadências frias em até 22%.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
