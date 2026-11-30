'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  Mail,
  Zap,
  Phone,
  MessageSquare,
  Clock,
  Sparkles,
  GitBranch,
  Plus,
  Play,
  CheckCircle2,
  Trash2,
  Maximize2,
  ZoomIn,
  ZoomOut,
  ExternalLink,
  ChevronRight,
  Sliders,
  Send,
  X,
} from 'lucide-react';
import { LinkedInIcon } from '../LinkedInIcon';

export interface FlowNode {
  id: string;
  tipo: 'gatilho' | 'email' | 'condicao' | 'whatsapp' | 'delay' | 'tarefa';
  titulo: string;
  subtitulo: string;
  texto?: string;
  botaoTexto?: string;
  botaoLink?: string;
  condicaoPergunta?: string;
  proximoPassoId?: string;
  proximoPassoSimId?: string;
  proximoPassoNaoId?: string;
  x: number;
  y: number;
}

interface AutomationFlowBuilderProps {
  onBack: () => void;
  cadenciaNome?: string;
}

export default function AutomationFlowBuilder({
  onBack,
  cadenciaNome = 'Cadência comercial B2B',
}: AutomationFlowBuilderProps) {
  // Estado dos nós do fluxo
  const [nodes, setNodes] = useState<FlowNode[]>([
    {
      id: 'node-gatilho',
      tipo: 'gatilho',
      titulo: 'Quando lead qualificado',
      subtitulo: 'Lista: Mid-market BR',
      x: 40,
      y: 120,
      proximoPassoId: 'node-email-1',
    },
    {
      id: 'node-email-1',
      tipo: 'email',
      titulo: 'E-mail de introdução (IA)',
      subtitulo: 'Personalizado para o decisor',
      texto:
        'Oi {primeiro_nome}, notei o trabalho inovador da {escola}. Gostaria de compartilhar como ajudamos times a estruturarem processos comerciais previsíveis.',
      botaoTexto: 'Agendar demonstração',
      botaoLink: 'https://cal.com/littera/demo',
      x: 320,
      y: 100,
      proximoPassoId: 'node-condicao',
    },
    {
      id: 'node-condicao',
      tipo: 'condicao',
      titulo: 'Condição de engajamento',
      subtitulo: 'Aguardar até 2 dias úteis',
      condicaoPergunta: 'Respondeu ao e-mail?',
      x: 640,
      y: 110,
      proximoPassoSimId: 'node-whatsapp-sucesso',
      proximoPassoNaoId: 'node-followup-1',
    },
    {
      id: 'node-whatsapp-sucesso',
      tipo: 'whatsapp',
      titulo: 'Coletar WhatsApp / Agendar',
      subtitulo: 'Lead quente demonstrou interesse',
      texto:
        'Excelente {primeiro_nome}! Já recebi sua resposta e reservei um horário exclusivo para nosso time apresentar a solução.',
      botaoTexto: 'Abrir conversa no WhatsApp',
      x: 960,
      y: 40,
    },
    {
      id: 'node-followup-1',
      tipo: 'email',
      titulo: 'Follow-up automático (Dia 3)',
      subtitulo: 'Se não respondeu o 1º contato',
      texto:
        'Olá {primeiro_nome}, imagino que sua semana esteja corrida. Conseguiu dar uma olhada na proposta rápida que te enviei antes de ontem?',
      botaoTexto: 'Ver proposta resumida',
      x: 960,
      y: 260,
      proximoPassoId: 'node-ligacao',
    },
    {
      id: 'node-ligacao',
      tipo: 'tarefa',
      titulo: 'Ligação do SDR',
      subtitulo: 'Tarefa manual no CRM',
      texto:
        'Ligar para a secretaria ou celular do decisor para validar recebimento do material.',
      x: 1280,
      y: 260,
    },
  ]);

  const [selectedNodeId, setSelectedNodeId] = useState<string>('node-email-1');
  const [ativa, setAtiva] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [isAddStepModalOpen, setIsAddStepModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0];

  // Atualizar campo do nó selecionado
  const updateSelectedNode = (field: keyof FlowNode, value: string) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === selectedNodeId ? { ...n, [field]: value } : n))
    );
  };

  // Inserir tag de variável no texto
  const insertVariable = (varName: string) => {
    if (!selectedNode.texto) return;
    const novoTexto = `${selectedNode.texto} {${varName}}`;
    updateSelectedNode('texto', novoTexto);
  };

  // Adicionar novo passo
  const handleAddNode = (tipo: FlowNode['tipo']) => {
    const newId = `node-${Date.now()}`;
    const titles: Record<FlowNode['tipo'], { titulo: string; subtitulo: string; texto?: string }> = {
      email: {
        titulo: 'Novo e-mail com IA',
        subtitulo: 'Personalização automática',
        texto: 'Olá {primeiro_nome}, passando para compartilhar um insight relevante para a {escola}.',
      },
      whatsapp: {
        titulo: 'Mensagem WhatsApp',
        subtitulo: 'Contato direto no celular',
        texto: 'Oi {primeiro_nome}! Vi seu interesse e separei nosso material em PDF.',
      },
      condicao: {
        titulo: 'Nova condição',
        subtitulo: 'Filtro de engajamento',
        texto: 'Abriu o e-mail ou clicou no link?',
      },
      delay: {
        titulo: 'Aguardar tempo',
        subtitulo: 'Pausa de 2 dias úteis',
      },
      tarefa: {
        titulo: 'Tarefa SDR',
        subtitulo: 'Ação manual de prospecção',
        texto: 'Pesquisar notícias da instituição antes da abordagem.',
      },
      gatilho: {
        titulo: 'Novo gatilho',
        subtitulo: 'Critério de ativação',
      },
    };

    const config = titles[tipo];
    const newNode: FlowNode = {
      id: newId,
      tipo,
      titulo: config.titulo,
      subtitulo: config.subtitulo,
      texto: config.texto || '',
      x: (nodes[nodes.length - 1]?.x || 600) + 240,
      y: 180,
    };

    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newId);
    setIsAddStepModalOpen(false);
    setToast(`Passo "${config.titulo}" adicionado ao fluxo.`);
    setTimeout(() => setToast(null), 2000);
  };

  // Excluir nó
  const handleDeleteNode = (id: string) => {
    if (id === 'node-gatilho') {
      alert('O gatilho inicial não pode ser excluído.');
      return;
    }
    setNodes((prev) => prev.filter((n) => n.id !== id));
    setSelectedNodeId('node-gatilho');
    setToast('Passo removido do fluxo.');
    setTimeout(() => setToast(null), 2000);
  };

  const handlePublicar = () => {
    setToast('Cadência e fluxo de automação publicados com sucesso!');
    setTimeout(() => setToast(null), 2500);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-76px)] bg-[#0B0B0D] text-[#FAFAFA] rounded-2xl border border-white/8 overflow-hidden select-none">
      {/* TOAST DE FEEDBACK */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#141417] border border-white/16 text-xs text-[#FAFAFA] shadow-2xl animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          <span>{toast}</span>
        </div>
      )}

      {/* ÁREA PRINCIPAL: DIVISÃO ENTRE INSPECTOR ESQUERDO E CANVAS DIREITO */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {/* ========================================================= */}
        {/* COLUNA ESQUERDA: INSPECTOR DO NÓ SELECIONADO (~360px)   */}
        {/* ========================================================= */}
        <div className="w-full md:w-[360px] lg:w-[380px] bg-[#0E0E11] border-b md:border-b-0 md:border-r border-white/8 flex flex-col justify-between shrink-0 overflow-y-auto">
          {/* HEADER DO INSPECTOR */}
          <div className="p-4 border-b border-white/8 space-y-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-1.5 p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#FAFAFA] hover:bg-[#1A1A1E] transition cursor-pointer"
                title="Voltar para a lista de cadências"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="text-xs">Voltar</span>
              </button>

              <div className="flex items-center gap-1 text-[11px] font-mono text-[#52525B]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                <span>Rascunho salvo</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <div className="w-7 h-7 rounded-full bg-[#F97316]/20 text-[#F97316] flex items-center justify-center border border-[#F97316]/30">
                <Zap className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-xs font-bold text-[#FAFAFA] truncate">{cadenciaNome}</h2>
                <span className="text-[10px] text-[#9CA3AF] block font-mono">
                  Editor de fluxo visual BDR
                </span>
              </div>
            </div>
          </div>

          {/* CORPO DO INSPECTOR: CONFIGURAÇÕES DO PASSO ATIVO */}
          <div className="p-4 space-y-4 flex-1 overflow-y-auto">
            {/* BADGE DO TIPO DE NÓ */}
            <div className="flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                  selectedNode.tipo === 'gatilho'
                    ? 'bg-[#F97316]/15 text-[#F97316] border border-[#F97316]/30'
                    : selectedNode.tipo === 'condicao'
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                    : selectedNode.tipo === 'whatsapp'
                    ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                    : 'bg-[#60A5FA]/15 text-[#60A5FA] border border-[#60A5FA]/30'
                }`}
              >
                {selectedNode.tipo === 'gatilho' && <Zap className="w-3 h-3" />}
                {selectedNode.tipo === 'email' && <Mail className="w-3 h-3" />}
                {selectedNode.tipo === 'condicao' && <GitBranch className="w-3 h-3" />}
                {selectedNode.tipo === 'whatsapp' && <MessageSquare className="w-3 h-3" />}
                {selectedNode.tipo === 'tarefa' && <Phone className="w-3 h-3" />}
                <span>
                  {selectedNode.tipo === 'gatilho'
                    ? 'Gatilho de entrada'
                    : selectedNode.tipo === 'email'
                    ? 'Mensagem de E-mail'
                    : selectedNode.tipo === 'condicao'
                    ? 'Condição / Decisão'
                    : selectedNode.tipo === 'whatsapp'
                    ? 'Mensagem WhatsApp'
                    : 'Tarefa manual'}
                </span>
              </span>

              {selectedNode.tipo !== 'gatilho' && (
                <button
                  type="button"
                  onClick={() => handleDeleteNode(selectedNode.id)}
                  className="p-1 rounded-lg text-[#52525B] hover:text-[#EF4444] transition cursor-pointer"
                  title="Excluir este passo do fluxo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* TÍTULO DO PASSO */}
            <div>
              <label className="block text-[11px] font-mono text-[#52525B] uppercase mb-1">
                Nome do passo
              </label>
              <input
                type="text"
                value={selectedNode.titulo}
                onChange={(e) => updateSelectedNode('titulo', e.target.value)}
                className="w-full bg-[#141417] text-[#FAFAFA] text-xs px-3 py-2 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
              />
            </div>

            {/* CONTEÚDO ESPECÍFICO POR TIPO */}
            {selectedNode.tipo === 'condicao' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-mono text-[#52525B] uppercase mb-1">
                    Pergunta da condição
                  </label>
                  <input
                    type="text"
                    value={selectedNode.condicaoPergunta || ''}
                    onChange={(e) => updateSelectedNode('condicaoPergunta', e.target.value)}
                    className="w-full bg-[#141417] text-[#FAFAFA] text-xs px-3 py-2 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
                  />
                </div>

                <div className="p-3 rounded-xl bg-[#141417] border border-white/6 space-y-2 text-xs">
                  <span className="text-[#9CA3AF] text-[11px] block font-mono">Bifurcação de caminhos:</span>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#10B981] font-semibold">Caminho [SIM]</span>
                    <span className="text-[#52525B]">Coletar WhatsApp / Agendar</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#EF4444] font-semibold">Caminho [NÃO]</span>
                    <span className="text-[#52525B]">Follow-up automático (Dia 3)</span>
                  </div>
                </div>
              </div>
            ) : selectedNode.tipo === 'gatilho' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-mono text-[#52525B] uppercase mb-1">
                    Origem do lead
                  </label>
                  <input
                    type="text"
                    value={selectedNode.subtitulo}
                    onChange={(e) => updateSelectedNode('subtitulo', e.target.value)}
                    className="w-full bg-[#141417] text-[#FAFAFA] text-xs px-3 py-2 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
                  />
                </div>
                <div className="p-3 rounded-xl bg-[#F97316]/5 border border-[#F97316]/20 text-[11px] text-[#F97316]">
                  Quando uma nova instituição for adicionada a esta lista, ela entrará imediatamente na cadência.
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* TEXTO DA MENSAGEM */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-mono text-[#52525B] uppercase">
                      Texto da abordagem
                    </label>
                    <span className="text-[10px] text-[#10B981] flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5" />
                      IA Ativa
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={selectedNode.texto || ''}
                    onChange={(e) => updateSelectedNode('texto', e.target.value)}
                    className="w-full bg-[#141417] text-[#FAFAFA] text-xs p-3 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition leading-relaxed resize-none"
                  />

                  {/* VARIÁVEIS RÁPIDAS */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <button
                      type="button"
                      onClick={() => insertVariable('primeiro_nome')}
                      className="px-2 py-0.5 rounded-md bg-[#1A1A1E] hover:bg-white/10 text-[10px] font-mono text-[#9CA3AF] border border-white/6 cursor-pointer"
                    >
                      {'{primeiro_nome}'}
                    </button>
                    <button
                      type="button"
                      onClick={() => insertVariable('escola')}
                      className="px-2 py-0.5 rounded-md bg-[#1A1A1E] hover:bg-white/10 text-[10px] font-mono text-[#9CA3AF] border border-white/6 cursor-pointer"
                    >
                      {'{escola}'}
                    </button>
                    <button
                      type="button"
                      onClick={() => insertVariable('cargo')}
                      className="px-2 py-0.5 rounded-md bg-[#1A1A1E] hover:bg-white/10 text-[10px] font-mono text-[#9CA3AF] border border-white/6 cursor-pointer"
                    >
                      {'{cargo}'}
                    </button>
                  </div>
                </div>

                {/* BOTÕES / CTAs DA MENSAGEM */}
                <div className="space-y-2 pt-2 border-t border-white/6">
                  <label className="text-[11px] font-mono text-[#52525B] uppercase block">
                    Botão de ação (CTA)
                  </label>
                  <input
                    type="text"
                    placeholder="Texto do botão (ex: Agendar demonstração)"
                    value={selectedNode.botaoTexto || ''}
                    onChange={(e) => updateSelectedNode('botaoTexto', e.target.value)}
                    className="w-full bg-[#141417] text-[#FAFAFA] text-xs px-3 py-2 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition"
                  />
                  <input
                    type="text"
                    placeholder="Link ou URL da ação (https://...)"
                    value={selectedNode.botaoLink || ''}
                    onChange={(e) => updateSelectedNode('botaoLink', e.target.value)}
                    className="w-full bg-[#141417] text-[#FAFAFA] text-xs px-3 py-2 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition font-mono text-[11px]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* RODAPÉ DO INSPECTOR: TESTAR & PUBLICAR */}
          <div className="p-4 border-t border-white/8 bg-[#0E0E11] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setIsTestModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-medium text-[#FAFAFA] border border-white/8 transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[#9CA3AF] fill-current" />
              <span>Testar</span>
            </button>

            <button
              type="button"
              onClick={handlePublicar}
              className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95"
            >
              <span>Publicar</span>
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* COLUNA DIREITA: CANVAS VISUAL DO FLUXO INTERATIVO        */}
        {/* ========================================================= */}
        <div className="flex-1 flex flex-col relative bg-[#101012] bg-grid-dots overflow-hidden">
          {/* BARRA SUPERIOR DO CANVAS */}
          <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto bg-[#141417]/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/8 text-xs">
              <span className="text-[#9CA3AF] font-mono text-[11px]">Fluxo:</span>
              <span className="font-semibold text-[#FAFAFA]">{nodes.length} passos mapeados</span>
            </div>

            {/* SWITCH: ATIVA NO COMERCIAL */}
            <div className="flex items-center gap-2 pointer-events-auto bg-[#141417]/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/8">
              <span className="text-xs font-medium text-[#FAFAFA]">Ativa no comercial</span>
              <button
                type="button"
                onClick={() => setAtiva(!ativa)}
                className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer relative ${
                  ativa ? 'bg-[#10B981]' : 'bg-[#1A1A1E] border border-white/12'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    ativa ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* ÁREA DE DESENHO DO CANVAS COM LINHAS SVG E NÓS */}
          <div
            className="flex-1 w-full h-full overflow-auto relative p-8 md:p-16"
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: 'top left',
              transition: 'transform 0.15s ease-out',
            }}
          >
            {/* SVG CANVAS PARA AS LINHAS DE CONEXÃO (CURVAS BEZIER) */}
            <svg
              className="absolute inset-0 pointer-events-none"
              style={{ width: '2400px', height: '1200px' }}
            >
              <defs>
                <marker
                  id="arrow-default"
                  viewBox="0 0 10 10"
                  refX="6"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#52525B" />
                </marker>
                <marker
                  id="arrow-green"
                  viewBox="0 0 10 10"
                  refX="6"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#10B981" />
                </marker>
                <marker
                  id="arrow-orange"
                  viewBox="0 0 10 10"
                  refX="6"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#F97316" />
                </marker>
              </defs>

              {/* Conector 1: Gatilho -> E-mail 1 */}
              <path
                d="M 280,180 C 300,180 300,160 320,160"
                fill="none"
                stroke="#F97316"
                strokeWidth="2"
                strokeDasharray="4 4"
                markerEnd="url(#arrow-orange)"
              />

              {/* Conector 2: E-mail 1 -> Condição */}
              <path
                d="M 580,180 C 600,180 610,170 640,170"
                fill="none"
                stroke="#52525B"
                strokeWidth="2"
                markerEnd="url(#arrow-default)"
              />

              {/* Conector 3: Condição [SIM] -> WhatsApp Sucesso */}
              <path
                d="M 880,150 C 910,150 920,100 960,100"
                fill="none"
                stroke="#10B981"
                strokeWidth="2"
                markerEnd="url(#arrow-green)"
              />
              <text x="895" y="125" fill="#10B981" fontSize="10" fontFamily="monospace" fontWeight="bold">
                SIM
              </text>

              {/* Conector 4: Condição [NÃO] -> Follow-up 1 */}
              <path
                d="M 880,190 C 910,190 920,310 960,310"
                fill="none"
                stroke="#52525B"
                strokeWidth="2"
                markerEnd="url(#arrow-default)"
              />
              <text x="895" y="240" fill="#EF4444" fontSize="10" fontFamily="monospace" fontWeight="bold">
                NÃO
              </text>

              {/* Conector 5: Follow-up 1 -> Ligação SDR */}
              <path
                d="M 1220,310 C 1240,310 1250,310 1280,310"
                fill="none"
                stroke="#52525B"
                strokeWidth="2"
                markerEnd="url(#arrow-default)"
              />
            </svg>

            {/* RENDERIZAÇÃO DOS NÓS */}
            <div className="relative min-w-[1600px] min-h-[700px]">
              {nodes.map((node) => {
                const isSelected = node.id === selectedNodeId;

                return (
                  <div
                    key={node.id}
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{
                      position: 'absolute',
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                    }}
                    className={`w-[260px] rounded-2xl p-4 transition cursor-pointer shadow-xl ${
                      isSelected
                        ? 'bg-[#141417] border-2 border-white ring-2 ring-white/20'
                        : 'bg-[#141417]/95 border border-white/10 hover:border-white/20'
                    }`}
                  >
                    {/* CABEÇALHO DO NÓ */}
                    <div className="flex items-center justify-between pb-2 border-b border-white/6">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            node.tipo === 'gatilho'
                              ? 'bg-[#F97316]/20 text-[#F97316]'
                              : node.tipo === 'condicao'
                              ? 'bg-amber-500/20 text-amber-400'
                              : node.tipo === 'whatsapp'
                              ? 'bg-[#10B981]/20 text-[#10B981]'
                              : 'bg-white/10 text-white'
                          }`}
                        >
                          {node.tipo === 'gatilho' && <Zap className="w-3.5 h-3.5" />}
                          {node.tipo === 'email' && <Mail className="w-3.5 h-3.5" />}
                          {node.tipo === 'condicao' && <GitBranch className="w-3.5 h-3.5" />}
                          {node.tipo === 'whatsapp' && <MessageSquare className="w-3.5 h-3.5" />}
                          {node.tipo === 'tarefa' && <Phone className="w-3.5 h-3.5" />}
                        </div>
                        <span className="text-xs font-semibold text-[#FAFAFA] truncate">
                          {node.titulo}
                        </span>
                      </div>
                    </div>

                    {/* CORPO DO NÓ */}
                    <div className="py-2.5 space-y-2">
                      <span className="text-[11px] text-[#9CA3AF] block leading-snug">
                        {node.subtitulo}
                      </span>

                      {node.texto && (
                        <p className="text-[11px] text-[#FAFAFA] bg-[#0E0E11] p-2.5 rounded-xl border border-white/6 line-clamp-3 leading-relaxed">
                          {node.texto}
                        </p>
                      )}

                      {node.condicaoPergunta && (
                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300 font-medium text-center">
                          {node.condicaoPergunta}
                        </div>
                      )}

                      {node.botaoTexto && (
                        <div className="pt-1">
                          <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/12 text-[11px] font-semibold text-center text-[#FAFAFA] truncate">
                            {node.botaoTexto}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* PORTAS DE ENTRADA E SAÍDA (PONTOS DE CONEXÃO) */}
                    {node.tipo !== 'gatilho' && (
                      <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-2 border-[#141417]" />
                    )}
                    <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-2 border-[#141417]" />
                  </div>
                );
              })}
            </div>
          </div>

          {/* BARRA INFERIOR: CONTROLES DE ZOOM & BOTÃO ADICIONAR PASSO */}
          <div className="absolute bottom-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-none">
            {/* CONTROLES DE ZOOM */}
            <div className="flex items-center gap-1 pointer-events-auto bg-[#141417]/90 backdrop-blur-md px-2 py-1.5 rounded-full border border-white/8 text-xs">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(50, z - 10))}
                className="p-1 rounded-full text-[#9CA3AF] hover:text-white transition cursor-pointer"
                title="Diminuir zoom"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>

              <span className="font-mono text-[11px] px-2 text-[#FAFAFA]">{zoom}%</span>

              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(150, z + 10))}
                className="p-1 rounded-full text-[#9CA3AF] hover:text-white transition cursor-pointer"
                title="Aumentar zoom"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              <div className="h-3 w-px bg-white/12 mx-1" />

              <button
                type="button"
                onClick={() => setZoom(100)}
                className="p-1 rounded-full text-[#9CA3AF] hover:text-white transition cursor-pointer"
                title="Ajustar à tela"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* BOTÃO + ADICIONAR PASSO (EM FORMATO PILL BRANCO) */}
            <button
              type="button"
              onClick={() => setIsAddStepModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-xl transition cursor-pointer pointer-events-auto active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Adicionar passo</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MODAL: SELECIONAR NOVO PASSO                            */}
      {/* ========================================================= */}
      {isAddStepModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-[#141417] border border-white/12 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/8">
              <h3 className="text-sm font-semibold text-[#FAFAFA]">Adicionar novo passo ao fluxo</h3>
              <button
                type="button"
                onClick={() => setIsAddStepModalOpen(false)}
                className="p-1 rounded-lg text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleAddNode('email')}
                className="p-3 rounded-xl bg-[#1A1A1E] hover:bg-white/10 border border-white/8 text-left transition cursor-pointer space-y-1.5"
              >
                <div className="w-7 h-7 rounded-lg bg-[#60A5FA]/20 text-[#60A5FA] flex items-center justify-center">
                  <Mail className="w-4 h-4" />
                </div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">Enviar E-mail (IA)</span>
                <span className="text-[10px] text-[#9CA3AF] block">Abordagem personalizada</span>
              </button>

              <button
                type="button"
                onClick={() => handleAddNode('whatsapp')}
                className="p-3 rounded-xl bg-[#1A1A1E] hover:bg-white/10 border border-white/8 text-left transition cursor-pointer space-y-1.5"
              >
                <div className="w-7 h-7 rounded-lg bg-[#10B981]/20 text-[#10B981] flex items-center justify-center">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">WhatsApp</span>
                <span className="text-[10px] text-[#9CA3AF] block">Disparo direto no celular</span>
              </button>

              <button
                type="button"
                onClick={() => handleAddNode('condicao')}
                className="p-3 rounded-xl bg-[#1A1A1E] hover:bg-white/10 border border-white/8 text-left transition cursor-pointer space-y-1.5"
              >
                <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
                  <GitBranch className="w-4 h-4" />
                </div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">Condição (Se / Senão)</span>
                <span className="text-[10px] text-[#9CA3AF] block">Bifurcação por resposta</span>
              </button>

              <button
                type="button"
                onClick={() => handleAddNode('tarefa')}
                className="p-3 rounded-xl bg-[#1A1A1E] hover:bg-white/10 border border-white/8 text-left transition cursor-pointer space-y-1.5"
              >
                <div className="w-7 h-7 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center">
                  <Phone className="w-4 h-4" />
                </div>
                <span className="text-xs font-semibold text-[#FAFAFA] block">Ligação / Tarefa</span>
                <span className="text-[10px] text-[#9CA3AF] block">Ação manual do SDR</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: TESTAR FLUXO COM LEAD DE EXEMPLO                 */}
      {/* ========================================================= */}
      {isTestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg bg-[#141417] border border-white/12 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/8">
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-[#10B981] fill-current" />
                <h3 className="text-sm font-semibold text-[#FAFAFA]">Simulação de teste do fluxo</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTestModalOpen(false)}
                className="p-1 rounded-lg text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#0E0E11] border border-white/8 space-y-2">
                <span className="text-[11px] font-mono text-[#52525B] uppercase block">Lead simulado</span>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#FAFAFA]">Marina Freitas</span>
                  <span className="text-[#9CA3AF]">Head de Vendas · Cora</span>
                </div>
                <span className="text-[11px] font-mono text-[#60A5FA]">marina.freitas@cora.com.br</span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#1A1A1E] border border-white/8 space-y-2">
                <span className="text-[11px] font-mono text-[#52525B] uppercase block">Visualização do e-mail renderizado:</span>
                <p className="text-[#FAFAFA] leading-relaxed">
                  “Oi Marina, notei o trabalho inovador da Cora. Gostaria de compartilhar como ajudamos times a estruturarem processos comerciais previsíveis.”
                </p>
                <div className="pt-1">
                  <span className="inline-block px-3 py-1 rounded-lg bg-white text-black font-semibold text-[11px]">
                    Agendar demonstração →
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsTestModalOpen(false)}
                className="px-4 py-2 rounded-full text-xs font-medium text-[#9CA3AF] hover:text-white transition cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsTestModalOpen(false);
                  setToast('E-mail de teste enviado para seu e-mail administrativo!');
                  setTimeout(() => setToast(null), 2500);
                }}
                className="px-5 py-2 rounded-full bg-[#10B981] hover:bg-[#059669] text-black text-xs font-bold transition cursor-pointer"
              >
                Enviar e-mail de teste
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
