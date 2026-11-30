'use client';

import React, { useState } from 'react';
import {
  Palette,
  Check,
  AlertTriangle,
  XCircle,
  HelpCircle,
  FileText,
  Mail,
  Phone,
  Calendar,
  Users,
  Search,
  Sliders,
  CheckCircle2,
  Workflow,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Download,
  Trash2,
} from 'lucide-react';

export default function DesignSystemView() {
  const [inputText, setInputText] = useState('Exemplo de texto');
  const [switchState, setSwitchState] = useState(true);

  const colors = [
    { nome: 'Canvas', hex: '#0B0B0D', uso: 'Fundo principal da tela' },
    { nome: 'Menu lateral', hex: '#0E0E11', uso: 'Barra lateral de navegação' },
    { nome: 'Surface', hex: '#141417', uso: 'Painéis e cartões principais' },
    { nome: 'Secondary', hex: '#1A1A1E', uso: 'Campos e superfícies secundárias' },
    { nome: 'Texto principal', hex: '#FAFAFA', uso: 'Títulos e corpo de alta prioridade' },
    { nome: 'Texto secundário', hex: '#9CA3AF', uso: 'Subtítulos e rótulos de apoio' },
    { nome: 'Texto discreto', hex: '#52525B', uso: 'Rótulos superiores e monoespaçados' },
    { nome: 'Success', hex: '#10B981', uso: 'Operação ativa, respostas e sucesso' },
    { nome: 'Warning', hex: '#F97316', uso: 'Gatilhos, alertas e reuniões agendadas' },
    { nome: 'Danger', hex: '#EF4444', uso: 'Erros e perdas de conversão' },
    { nome: 'Info', hex: '#60A5FA', uso: 'Links e canais multicanal' },
  ];

  return (
    <div className="space-y-8 max-w-5xl">
      {/* CABEÇALHO DO DESIGN SYSTEM */}
      <div className="pb-4 border-b border-white/8">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
            BDR FLOW DESIGN SYSTEM
          </span>
          <span className="px-2 py-0.2 rounded-full text-[10px] font-mono font-bold bg-white/10 text-[#FAFAFA] border border-white/8">
            Versão 1.0
          </span>
        </div>
        <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight">
          Clareza para operações de alta velocidade.
        </h1>
        <p className="text-xs text-[#9CA3AF] mt-1 max-w-2xl">
          Diretrizes de interface, tokens semânticos e biblioteca de componentes reutilizáveis para o workspace operacional dark.
        </p>
      </div>

      {/* SEÇÃO 1: PRINCÍPIOS DE DESIGN */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#FAFAFA] uppercase tracking-wider font-mono text-[11px] text-[#52525B]">
          Princípios fundamentais
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-2xl bg-[#141417] border border-white/8 space-y-1.5">
            <span className="text-xs font-semibold text-[#FAFAFA] block">Calmo</span>
            <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
              Sem gradientes agressivos, sombras exageradas ou ruído visual. Foco absoluto no dado comercial.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-[#141417] border border-white/8 space-y-1.5">
            <span className="text-xs font-semibold text-[#FAFAFA] block">Preciso</span>
            <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
              Métricas e horários em tipografia monoespaçada tabular. Sem ambiguidade no status dos leads.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-[#141417] border border-white/8 space-y-1.5">
            <span className="text-xs font-semibold text-[#FAFAFA] block">Operacional</span>
            <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
              Componentes compactos, botões em pill, e fluxos executáveis em no máximo duas etapas.
            </p>
          </div>
        </div>
      </div>

      {/* SEÇÃO 2: AMOSTRAS DE CORES SEMÂNTICAS */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#FAFAFA] uppercase tracking-wider font-mono text-[11px] text-[#52525B]">
          Tokens de Cor
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {colors.map((c) => (
            <div
              key={c.nome}
              className="p-3.5 rounded-2xl bg-[#141417] border border-white/8 space-y-2.5"
            >
              <div
                className="w-full h-8 rounded-lg border border-white/10"
                style={{ backgroundColor: c.hex }}
              />
              <div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">{c.nome}</span>
                <span className="text-[11px] font-mono text-[#9CA3AF] block">{c.hex}</span>
                <span className="text-[10px] text-[#52525B] block mt-0.5">{c.uso}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SEÇÃO 3: ESCALA TIPOGRÁFICA */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#FAFAFA] uppercase tracking-wider font-mono text-[11px] text-[#52525B]">
          Escala Tipográfica (Inter & JetBrains Mono)
        </h2>
        <div className="divide-y divide-white/6 text-xs space-y-3">
          <div className="pt-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <span className="font-mono text-[11px] text-[#52525B] w-48">Título de Página (20px, 600)</span>
            <span className="text-[20px] font-semibold text-[#FAFAFA]">Pipeline de prospecção</span>
          </div>
          <div className="pt-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <span className="font-mono text-[11px] text-[#52525B] w-48">Título de Painel (14px, 500)</span>
            <span className="text-[14px] font-medium text-[#FAFAFA]">Inbox & atividade recente</span>
          </div>
          <div className="pt-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <span className="font-mono text-[11px] text-[#52525B] w-48">Texto Funcional (12px)</span>
            <span className="text-[12px] text-[#FAFAFA]">Marina Freitas · Head de Vendas na Cora</span>
          </div>
          <div className="pt-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <span className="font-mono text-[11px] text-[#52525B] w-48">Texto Auxiliar (10–11px)</span>
            <span className="text-[11px] text-[#9CA3AF]">Re: Uma ideia para o time da Cora — há 8 min</span>
          </div>
          <div className="pt-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <span className="font-mono text-[11px] text-[#52525B] w-48">Rótulo Superior (Mono, Caixa-alta)</span>
            <span className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">VISÃO GERAL · ÚLTIMOS 30 DIAS</span>
          </div>
          <div className="pt-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <span className="font-mono text-[11px] text-[#52525B] w-48">Números & Métricas (Mono, Bold)</span>
            <span className="text-[20px] font-bold font-mono text-[#FAFAFA]">1.284 · 18,6% · 42 reuniões</span>
          </div>
        </div>
      </div>

      {/* SEÇÃO 4: BOTÕES */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#FAFAFA] uppercase tracking-wider font-mono text-[11px] text-[#52525B]">
          Botões & Controles
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          {/* Primário (Pill branco) */}
          <button
            type="button"
            className="px-4 py-2 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            Botão Primário (Pill)
          </button>

          {/* Secundário */}
          <button
            type="button"
            className="px-4 py-2 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-medium text-[#FAFAFA] border border-white/8 transition cursor-pointer"
          >
            Botão Secundário
          </button>

          {/* Terciário */}
          <button
            type="button"
            className="px-3 py-2 rounded-lg text-xs font-medium text-[#9CA3AF] hover:text-white transition cursor-pointer"
          >
            Botão Terciário
          </button>

          {/* Destrutivo */}
          <button
            type="button"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] text-xs font-medium border border-[#EF4444]/20 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Destrutivo</span>
          </button>
        </div>
      </div>

      {/* SEÇÃO 5: BADGES SEMÂNTICOS */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#FAFAFA] uppercase tracking-wider font-mono text-[11px] text-[#52525B]">
          Badges & Status
        </h2>
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Ativa */}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
            Ativa
          </span>

          {/* Requer atenção */}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F97316]/10 text-[#F97316] border border-[#F97316]/20">
            <AlertTriangle className="w-3 h-3 text-[#F97316]" />
            Requer atenção
          </span>

          {/* Falhou */}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#EF4444]/10 text-[#EF4444] border border-[#EF4444]/20">
            <XCircle className="w-3 h-3 text-[#EF4444]" />
            Falhou
          </span>

          {/* Em análise */}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#60A5FA]/10 text-[#60A5FA] border border-[#60A5FA]/20">
            <HelpCircle className="w-3 h-3 text-[#60A5FA]" />
            Em análise
          </span>

          {/* Rascunho */}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/5 text-[#9CA3AF] border border-white/8">
            <FileText className="w-3 h-3 text-[#9CA3AF]" />
            Rascunho
          </span>
        </div>
      </div>

      {/* SEÇÃO 6: CAMPOS DE ENTRADA & SELEÇÃO */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#FAFAFA] uppercase tracking-wider font-mono text-[11px] text-[#52525B]">
          Campos de Formulário & Interruptor
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-[#FAFAFA] mb-1.5">
              Campo de Texto (Raio 12px)
            </label>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs px-3.5 py-2.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#FAFAFA] mb-1.5">
              Seletor Dropdown
            </label>
            <select className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs px-3 py-2.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 cursor-pointer transition">
              <option value="1">Opção Selecionada A</option>
              <option value="2">Opção Selecionada B</option>
            </select>
          </div>

          <div className="flex items-center justify-between p-2.5 bg-[#1A1A1E] rounded-xl border border-white/8">
            <span className="text-xs text-[#FAFAFA]">Interruptor Ativo</span>
            <button
              type="button"
              onClick={() => setSwitchState(!switchState)}
              className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer relative ${
                switchState ? 'bg-[#10B981]' : 'bg-[#0E0E11] border border-white/12'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  switchState ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* SEÇÃO 7: GALERIA DE ÍCONES LINEARES */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 md:p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#FAFAFA] uppercase tracking-wider font-mono text-[11px] text-[#52525B]">
          Galeria de Ícones Lineares (16–20px)
        </h2>
        <div className="flex flex-wrap items-center gap-4 text-[#FAFAFA]">
          <div className="p-2.5 rounded-xl bg-[#1A1A1E] border border-white/8">
            <Mail className="w-4 h-4" />
          </div>
          <div className="p-2.5 rounded-xl bg-[#1A1A1E] border border-white/8">
            <Phone className="w-4 h-4" />
          </div>
          <div className="p-2.5 rounded-xl bg-[#1A1A1E] border border-white/8">
            <Calendar className="w-4 h-4" />
          </div>
          <div className="p-2.5 rounded-xl bg-[#1A1A1E] border border-white/8">
            <Users className="w-4 h-4" />
          </div>
          <div className="p-2.5 rounded-xl bg-[#1A1A1E] border border-white/8">
            <Workflow className="w-4 h-4" />
          </div>
          <div className="p-2.5 rounded-xl bg-[#1A1A1E] border border-white/8">
            <Sparkles className="w-4 h-4 text-[#F97316]" />
          </div>
          <div className="p-2.5 rounded-xl bg-[#1A1A1E] border border-white/8">
            <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="p-2.5 rounded-xl bg-[#1A1A1E] border border-white/8">
            <Download className="w-4 h-4" />
          </div>
        </div>
      </div>
    </div>
  );
}
