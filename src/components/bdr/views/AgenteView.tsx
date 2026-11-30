'use client';

import React, { useState } from 'react';
import {
  Bot,
  Play,
  Pause,
  Clock,
  Sparkles,
  Search,
  CheckCircle2,
  Mail,
  Zap,
} from 'lucide-react';

export default function AgenteView() {
  const [agenteAtivo, setAgenteAtivo] = useState(true);
  const [pesquisarNovosLeads, setPesquisarNovosLeads] = useState(true);
  const [personalizarAbordagens, setPersonalizarAbordagens] = useState(true);
  const [responderAutomaticamente, setResponderAutomaticamente] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const handleToggleAgente = () => {
    const novoStatus = !agenteAtivo;
    setAgenteAtivo(novoStatus);
    setToast(`Agente SDR ${novoStatus ? 'ativado com sucesso' : 'pausado'}`);
    setTimeout(() => setToast(null), 2500);
  };

  const atividadesAgente = [
    {
      id: '1',
      acao: 'Lead enriquecido',
      alvo: 'Marina Freitas · Cora',
      tempo: 'agora',
      icon: Sparkles,
      cor: 'text-[#10B981]',
    },
    {
      id: '2',
      acao: 'E-mail personalizado',
      alvo: 'Rafael Alves · Vindi',
      tempo: 'há 3 min',
      icon: Mail,
      cor: 'text-[#60A5FA]',
    },
    {
      id: '3',
      acao: 'Perfil encontrado',
      alvo: 'Camila Souza · Nuvemshop',
      tempo: 'há 8 min',
      icon: Search,
      cor: 'text-[#F97316]',
    },
    {
      id: '4',
      acao: 'Cadência atualizada',
      alvo: 'Outbound Mid-market',
      tempo: 'há 14 min',
      icon: Zap,
      cor: 'text-white',
    },
  ];

  return (
    <div className="space-y-6">
      {/* TOAST FEEDBACK */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#141417] border border-white/16 text-xs text-[#FAFAFA] shadow-xl animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          <span>{toast}</span>
        </div>
      )}

      {/* CABEÇALHO */}
      <div>
        <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
          AUTONOMIA & SDR INTELIGENTE
        </div>
        <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
          Agente
        </h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Supervisione as ações autônomas de enriquecimento, personalização e disparo do Agente SDR.
        </p>
      </div>

      {/* PAINEL 1: AGENTE DE PROSPECÇÃO */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#1A1A1E] border border-white/10 flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[#FAFAFA]">Agente de prospecção</h2>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                    agenteAtivo
                      ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20'
                      : 'bg-[#F97316]/10 text-[#F97316] border border-[#F97316]/20'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      agenteAtivo ? 'bg-[#10B981] animate-pulse' : 'bg-[#F97316]'
                    }`}
                  />
                  {agenteAtivo ? 'Ativo' : 'Pausado'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#9CA3AF] mt-1">
                <Clock className="w-3.5 h-3.5 text-[#52525B]" />
                <span>Próxima execução em aproximadamente 4 minutos</span>
              </div>
            </div>
          </div>

          {/* INTERRUPTOR ATIVAR / PAUSAR */}
          <button
            type="button"
            onClick={handleToggleAgente}
            className={`w-12 h-6 rounded-full p-0.5 transition-colors cursor-pointer relative shrink-0 ${
              agenteAtivo ? 'bg-[#10B981]' : 'bg-[#1A1A1E] border border-white/12'
            }`}
            title={agenteAtivo ? 'Pausar agente' : 'Ativar agente'}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white transition-transform ${
                agenteAtivo ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* MÉTRICAS DE EXECUÇÃO */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="p-3.5 rounded-xl bg-[#0E0E11] border border-white/6">
            <span className="text-xs text-[#9CA3AF]">Ações hoje</span>
            <div className="text-xl font-bold font-mono text-[#FAFAFA] mt-1">48 ações</div>
            <span className="text-[10px] text-[#52525B]">Varreduras e disparos</span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0E0E11] border border-white/6">
            <span className="text-xs text-[#9CA3AF]">Leads encontrados</span>
            <div className="text-xl font-bold font-mono text-[#FAFAFA] mt-1">12 leads</div>
            <span className="text-[10px] text-[#10B981] font-mono">100% qualificados no ICP</span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0E0E11] border border-white/6">
            <span className="text-xs text-[#9CA3AF]">Respostas geradas</span>
            <div className="text-xl font-bold font-mono text-[#FAFAFA] mt-1">4 respostas</div>
            <span className="text-[10px] text-[#52525B]">Prontas para follow-up</span>
          </div>
        </div>
      </div>

      {/* PAINEL 2: COMO O AGENTE DEVE TRABALHAR */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="pb-2 border-b border-white/8">
          <h2 className="text-sm font-medium text-[#FAFAFA]">Como o agente deve trabalhar</h2>
          <p className="text-[11px] text-[#52525B]">Controle fino de autonomia e limites operacionais</p>
        </div>

        <div className="divide-y divide-white/6">
          {/* Opção 1 */}
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold text-[#FAFAFA] block">Pesquisar novos leads</span>
              <span className="text-[11px] text-[#9CA3AF] block mt-0.5">
                Varrer bases públicas e LinkedIn em busca de decisores com os critérios do ICP ativo.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPesquisarNovosLeads(!pesquisarNovosLeads)}
              className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer relative shrink-0 ${
                pesquisarNovosLeads ? 'bg-[#10B981]' : 'bg-[#1A1A1E] border border-white/12'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  pesquisarNovosLeads ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Opção 2 */}
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold text-[#FAFAFA] block">Personalizar abordagens</span>
              <span className="text-[11px] text-[#9CA3AF] block mt-0.5">
                Gerar ganchos contextuais com base nas notícias recentes e perfil da empresa antes de enviar o e-mail.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPersonalizarAbordagens(!personalizarAbordagens)}
              className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer relative shrink-0 ${
                personalizarAbordagens ? 'bg-[#10B981]' : 'bg-[#1A1A1E] border border-white/12'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  personalizarAbordagens ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Opção 3 */}
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold text-[#FAFAFA] block">Responder automaticamente</span>
              <span className="text-[11px] text-[#9CA3AF] block mt-0.5">
                Enviar propostas de horários e respostas automáticas a perguntas frequentes de decisores.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setResponderAutomaticamente(!responderAutomaticamente)}
              className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer relative shrink-0 ${
                responderAutomaticamente ? 'bg-[#10B981]' : 'bg-[#1A1A1E] border border-white/12'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  responderAutomaticamente ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* PAINEL 3: ATIVIDADE DO AGENTE */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-white/8">
          <div>
            <h2 className="text-sm font-medium text-[#FAFAFA]">Atividade do agente</h2>
            <p className="text-[11px] text-[#52525B]">Linha do tempo de execuções recentes em segundo plano</p>
          </div>
          <span className="text-[11px] font-mono text-[#52525B]">Tempo real</span>
        </div>

        <div className="space-y-2.5">
          {atividadesAgente.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-[#0E0E11]/70 border border-white/6 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#1A1A1E] border border-white/8 flex items-center justify-center shrink-0">
                    <Icon className={`w-4 h-4 ${item.cor}`} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-medium text-[#FAFAFA] block truncate">
                      {item.acao}
                    </span>
                    <span className="text-[11px] text-[#9CA3AF] block truncate">
                      {item.alvo}
                    </span>
                  </div>
                </div>

                <span className="text-[11px] font-mono text-[#52525B] shrink-0">
                  {item.tempo}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
