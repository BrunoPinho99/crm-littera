'use client';

import React, { useState } from 'react';
import {
  Search,
  Send,
  User,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import { BDRTab } from '../BDRTypes';

interface InboxViewProps {
  onNavigateTab: (tab: BDRTab) => void;
  selectedLeadNome?: string;
}

export default function InboxView({
  onNavigateTab,
  selectedLeadNome = 'Marina Freitas',
}: InboxViewProps) {
  const [activeLead, setActiveLead] = useState(selectedLeadNome || 'Marina Freitas');
  const [search, setSearch] = useState('');
  const [resposta, setResposta] = useState('');
  const [enviado, setEnviado] = useState(false);

  const conversas = [
    {
      id: '1',
      nome: 'Marina Freitas',
      cargo: 'Head de Vendas na Cora',
      empresa: 'Cora',
      preview: 'Podemos conversar na quinta à tarde? Queria entender melhor...',
      tempo: '10:42',
      naoLida: true,
      mensagem:
        'Oi Bruno, gostei da proposta. Podemos conversar na quinta à tarde? Queria entender melhor como vocês trabalham a personalização em escala.',
    },
    {
      id: '2',
      nome: 'Rafael Alves',
      cargo: 'Revenue Ops na Vindi',
      empresa: 'Vindi',
      preview: 'Convite aceito para quinta-feira às 14h. Até lá!',
      tempo: '09:18',
      naoLida: false,
      mensagem:
        'Convite aceito para quinta-feira às 14h. Já adicionei o Rafael da nossa equipe de produto também. Até lá!',
    },
    {
      id: '3',
      nome: 'Camila Souza',
      cargo: 'Sales Director na Nuvemshop',
      empresa: 'Nuvemshop',
      preview: 'Recebi seu e-mail sobre automações B2B. Tem algum material?',
      tempo: 'Ontem',
      naoLida: false,
      mensagem:
        'Olá Bruno, recebi seu e-mail sobre automações B2B. Vocês atendem operações com times distribuídos de SDR?',
    },
    {
      id: '4',
      nome: 'Gabriel Lima',
      cargo: 'Growth Manager na Conta Azul',
      empresa: 'Conta Azul',
      preview: 'Legal! Vou verificar nossa agenda para a próxima semana.',
      tempo: 'Ontem',
      naoLida: false,
      mensagem:
        'Legal Bruno! Vou avaliar internamente com nosso diretor e retorno com uma data na semana que vem.',
    },
  ];

  const currentConversa = conversas.find((c) => c.nome === activeLead) || conversas[0];

  const handleEnviarResposta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resposta.trim()) return;
    setEnviado(true);
    setTimeout(() => {
      setResposta('');
      setEnviado(false);
    }, 2000);
  };

  const filteredConversas = conversas.filter(
    (c) =>
      c.nome.toLowerCase().includes(search.toLowerCase()) ||
      c.empresa.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* CABEÇALHO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
            CENTRAL DE MENSAGENS E RESPOSTAS
          </div>
          <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
            Inbox
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Respostas recebidas dos decisores em cadências de e-mail e LinkedIn.
          </p>
        </div>
      </div>

      {/* LAYOUT DE DUAS COLUNAS */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl overflow-hidden flex flex-col md:flex-row min-h-[580px]">
        {/* COLUNA ESQUERDA: LISTA DE CONVERSAS (~340px) */}
        <div className="w-full md:w-[340px] border-b md:border-b-0 md:border-r border-white/8 flex flex-col bg-[#0E0E11]/80 shrink-0">
          {/* BUSCA */}
          <div className="p-3.5 border-b border-white/8">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar conversas..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs pl-8 pr-3 py-1.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition placeholder:text-[#52525B]"
              />
            </div>
          </div>

          {/* LISTA */}
          <div className="flex-1 overflow-y-auto divide-y divide-white/6 p-2 space-y-1">
            {filteredConversas.map((c) => {
              const isSelected = c.nome === activeLead;
              return (
                <div
                  key={c.id}
                  onClick={() => setActiveLead(c.nome)}
                  className={`p-3 rounded-xl transition cursor-pointer text-left ${
                    isSelected
                      ? 'bg-[#1A1A1E] border border-white/12 shadow-xs'
                      : 'hover:bg-white/4 border border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#FAFAFA] truncate">
                      {c.nome}
                    </span>
                    <span className="text-[10px] font-mono text-[#52525B] shrink-0">
                      {c.tempo}
                    </span>
                  </div>

                  <span className="text-[11px] text-[#9CA3AF] block truncate mt-0.5">
                    {c.cargo}
                  </span>

                  <p className="text-[11px] text-[#52525B] line-clamp-1 mt-1">
                    {c.preview}
                  </p>

                  {c.naoLida && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />
                      <span className="text-[10px] text-[#F97316] font-medium font-mono uppercase">
                        Nova resposta
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* COLUNA DIREITA: CONVERSA SELECIONADA */}
        <div className="flex-1 flex flex-col justify-between bg-[#141417]">
          {/* HEADER DA CONVERSA */}
          <div className="p-4 md:p-5 border-b border-white/8 flex items-center justify-between gap-3 bg-[#141417]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#1A1A1E] border border-white/10 text-white flex items-center justify-center font-bold text-xs shrink-0">
                {currentConversa.nome
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)}
              </div>
              <div className="min-w-0">
                <span className="text-sm font-semibold text-[#FAFAFA] block truncate">
                  {currentConversa.nome}
                </span>
                <span className="text-[11px] text-[#9CA3AF] block truncate">
                  {currentConversa.cargo}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('leads')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-medium text-[#FAFAFA] border border-white/8 transition cursor-pointer shrink-0"
            >
              <span>Ver lead</span>
              <ExternalLink className="w-3 h-3 text-[#9CA3AF]" />
            </button>
          </div>

          {/* MENSAGEM DO LEAD */}
          <div className="flex-1 p-5 md:p-6 overflow-y-auto space-y-4">
            <div className="flex items-center justify-center">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#52525B] bg-[#0E0E11] px-2.5 py-0.5 rounded-md border border-white/6">
                Hoje, 10:42
              </span>
            </div>

            {/* Balão do Lead */}
            <div className="max-w-lg bg-[#1A1A1E] border border-white/8 rounded-2xl rounded-tl-sm p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                <span className="font-semibold text-[#FAFAFA]">{currentConversa.nome}</span>
                <span className="font-mono text-[#52525B]">10:42</span>
              </div>
              <p className="text-xs text-[#FAFAFA] leading-relaxed">
                “{currentConversa.mensagem}”
              </p>
            </div>

            {enviado && (
              <div className="flex justify-end animate-in fade-in slide-in-from-bottom-2">
                <div className="max-w-lg bg-white text-black rounded-2xl rounded-tr-sm p-4 space-y-1">
                  <span className="text-[10px] font-mono text-black/60 block">Enviado agora</span>
                  <p className="text-xs font-medium">
                    Olá {currentConversa.nome.split(' ')[0]}, perfeito! Quinta-feira às 14h funciona muito bem para você? Já envio o convite para a sua agenda.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* CAMPO DE RESPOSTA */}
          <div className="p-4 border-t border-white/8 bg-[#0E0E11]/40">
            <form onSubmit={handleEnviarResposta} className="space-y-3">
              <div className="relative">
                <textarea
                  rows={3}
                  value={resposta}
                  onChange={(e) => setResposta(e.target.value)}
                  placeholder="Escreva uma resposta..."
                  className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs p-3.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition resize-none placeholder:text-[#52525B]"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] text-[#52525B]">
                  <Sparkles className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>Sugestão de IA pronta para responder com link do Google Agenda</span>
                </div>

                <button
                  type="submit"
                  disabled={!resposta.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-3 h-3 stroke-[2.5]" />
                  <span>Enviar resposta</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
