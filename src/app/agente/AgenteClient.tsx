'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useChat } from '@ai-sdk/react';
import {
  DefaultChatTransport,
  isToolUIPart,
  getToolName,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  type UIMessage,
} from 'ai';
import {
  Send,
  Square,
  Loader2,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Wrench,
  Plus,
  Search,
  History,
  Trash2,
  Activity,
  X,
  Play,
  RefreshCw,
  Calendar,
  DollarSign,
  Database,
  Clock,
  AlertCircle,
  AlertTriangle,
  Bot,
  Sparkles,
  ListChecks,
  SlidersHorizontal,
  Mail,
  MessageCircle,
} from 'lucide-react';
import { AgenteExecucao, LoteDiario } from '@/types/database';
import {
  getHistoricoExecucoesAction,
  getLoteHojeAction,
  getLastAgentExecution,
} from '@/actions/leads';
import RodarAgenteModal from '@/components/RodarAgenteModal';
import MascotAgent from '@/components/MascotAgent';

interface AgenteClientProps {
  initialHistorico: AgenteExecucao[];
  initialLoteHoje: LoteDiario | null;
  initialUltimaExecucao: AgenteExecucao | null;
}

interface SavedConversation {
  id: string;
  title: string;
  updatedAt: string;
  messages: UIMessage[];
}

const CHATS_STORAGE_KEY = 'bdr_flow_agente_conversations_v1';

const SUGGESTION_CARDS = [
  {
    title: 'Melhores oportunidades ICP',
    description:
      'Veja as escolas particulares e cursinhos com maior score e decisores prontos para abordagem.',
    prompt: 'Quais as 10 melhores escolas prontas para abordagem?',
    icon: Sparkles,
  },
  {
    title: 'Revisar fila de envio',
    description:
      'Acompanhe os próximos envios aguardando aprovação ou agendados na cadência comercial.',
    prompt: 'Me mostra o que está pendente na fila de envios.',
    icon: ListChecks,
  },
  {
    title: 'Pausar ou ajustar abordagens',
    description:
      'Reescreva mensagens pendentes focando em economia de tempo na correção e ganho pedagógico.',
    prompt:
      'Liste o próximo envio pendente na fila e sugira uma reescrita mais direta focando em economia de tempo e ganho pedagógico.',
    icon: SlidersHorizontal,
  },
];

const TOOL_LABELS: Record<string, string> = {
  buscar_melhores_leads: 'Consultando escolas no Supabase...',
  listar_fila_pendente: 'Verificando fila de envios...',
  aprovar_ou_pausar_envio: 'Aprovar envio ou pausar sequência',
  reescrever_mensagem_lead: 'Reescrever mensagem na fila',
};

function formatSaoPaulo(dateString?: string | null): string {
  if (!dateString) return '-';
  try {
    const d = new Date(dateString);
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return dateString;
  }
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function extractFirstUserTitle(msgs: UIMessage[]): string {
  const firstUser = msgs.find((m) => m.role === 'user');
  if (!firstUser) return 'Nova conversa';
  const textPart = firstUser.parts.find((p) => p.type === 'text');
  const raw = textPart && 'text' in textPart ? textPart.text.trim() : '';
  if (!raw) return 'Nova conversa';
  return raw.length > 42 ? `${raw.slice(0, 42)}...` : raw;
}

export default function AgenteClient({
  initialHistorico,
  initialLoteHoje,
  initialUltimaExecucao,
}: AgenteClientProps) {
  // Estado dos logs e métricas do Robô Diário (acesso via Drawer secundário)
  const [historico, setHistorico] = useState<AgenteExecucao[]>(initialHistorico);
  const [loteHoje, setLoteHoje] = useState<LoteDiario | null>(initialLoteHoje);
  const [ultimaExecucao, setUltimaExecucao] = useState<AgenteExecucao | null>(
    initialUltimaExecucao
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLogsDrawerOpen, setIsLogsDrawerOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Estado do Chat Conversacional e Histórico de Conversas
  const [input, setInput] = useState('');
  const [isHistoryOpen, setIsHistoryOpen] = useState(true);
  const [historySearch, setHistorySearch] = useState('');
  const [conversations, setConversations] = useState<SavedConversation[]>([]);
  const nextConvCounter = useRef(1);
  const [activeConvId, setActiveConvId] = useState<string>('conv-initial');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const {
    messages,
    sendMessage,
    status,
    error,
    stop,
    setMessages,
    addToolApprovalResponse,
  } = useChat({
    transport: new DefaultChatTransport({ api: '/api/agente/chat' }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });

  const isLoading = status === 'submitted' || status === 'streaming';
  const hasMessages = messages.length > 0;

  // Carrega histórico salvo do localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CHATS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedConversation[];
        if (Array.isArray(parsed)) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setConversations(parsed);
        }
      }
    } catch {
      // Ignora erro de storage
    }
  }, []);

  // Persiste conversa ativa no histórico quando houver mensagens
  useEffect(() => {
    if (messages.length === 0) return;
    const title = extractFirstUserTitle(messages);
    const updatedAt = new Date().toISOString();

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === activeConvId);
      const next = exists
        ? prev.map((c) =>
            c.id === activeConvId ? { ...c, title, updatedAt, messages } : c
          )
        : [{ id: activeConvId, title, updatedAt, messages }, ...prev].slice(0, 25);

      try {
        window.localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignora cota excedida
      }
      return next;
    });
  }, [messages, activeConvId]);

  // Auto-scroll suave no feed
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, status]);

  const atualizarDados = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [novoHist, novoLote, novaExec] = await Promise.all([
        getHistoricoExecucoesAction(50),
        getLoteHojeAction(),
        getLastAgentExecution(),
      ]);
      setHistorico(novoHist);
      setLoteHoje(novoLote);
      setUltimaExecucao(novaExec);
    } catch (err) {
      console.error('Erro ao atualizar dados do agente:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Polling automático a cada 15 segundos enquanto houver execução 'rodando'
  useEffect(() => {
    const isRodando =
      historico.some((h) => h.status === 'rodando') ||
      ultimaExecucao?.status === 'rodando';
    let interval: NodeJS.Timeout | null = null;
    if (isRodando) {
      interval = setInterval(() => {
        atualizarDados();
      }, 15000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [historico, ultimaExecucao, atualizarDados]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    sendMessage({ text: trimmed });
    setInput('');
  };

  const handleQuickPrompt = (prompt: string) => {
    if (isLoading) return;
    sendMessage({ text: prompt });
  };

  const handleNewChat = () => {
    if (isLoading) stop();
    nextConvCounter.current += 1;
    setActiveConvId(`conv-${nextConvCounter.current}`);
    setMessages([]);
    setInput('');
  };

  const handleSelectConversation = (conv: SavedConversation) => {
    if (isLoading) stop();
    setActiveConvId(conv.id);
    setMessages(conv.messages);
  };

  const handleDeleteConversation = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      try {
        window.localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignora
      }
      return next;
    });
    if (id === activeConvId) {
      handleNewChat();
    }
  };

  const filteredConversations = conversations.filter((c) =>
    c.title.toLowerCase().includes(historySearch.trim().toLowerCase())
  );

  const diasRestantes = ultimaExecucao?.detalhes?.dias_restantes;
  const isBaseAcabando = typeof diasRestantes === 'number' && diasRestantes < 5;
  const isRoboRodando = ultimaExecucao?.status === 'rodando';

  return (
    <div className="h-[calc(100vh-56px)] w-full flex bg-[#09090B] text-[#FAFAFA] overflow-hidden relative">
      {/* COLUNA ESQUERDA: HISTÓRICO DE CONVERSAS */}
      {isHistoryOpen && (
        <aside className="hidden md:flex w-64 shrink-0 flex-col bg-[#0B0B0C] border-r border-zinc-800/80">
          <div className="p-3 space-y-2.5 border-b border-zinc-800/80">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-semibold transition cursor-pointer active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Nova conversa</span>
            </button>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Buscar conversas..."
                className="w-full bg-[#111113] text-xs text-zinc-200 placeholder:text-zinc-500 pl-8 pr-2.5 py-1.5 rounded-lg border border-zinc-800/80 focus:outline-hidden focus:border-zinc-700"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-widest text-zinc-500">
              Histórico
            </div>
            {filteredConversations.length === 0 ? (
              <div className="px-2.5 py-6 text-center text-[11px] text-zinc-500">
                Suas conversas com o Agente SDR aparecerão aqui.
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isActive = conv.id === activeConvId;
                return (
                  <div
                    key={conv.id}
                    onClick={() => handleSelectConversation(conv)}
                    className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition ${
                      isActive
                        ? 'bg-[#18181B] text-[#FAFAFA] font-medium border border-zinc-800'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#111113] border border-transparent'
                    }`}
                  >
                    <span className="truncate">{conv.title}</span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteConversation(e, conv.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-500 hover:text-red-400 transition cursor-pointer shrink-0"
                      title="Excluir conversa"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* ÁREA PRINCIPAL DO ASSISTENTE */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.06),_transparent_55%)]">
        {/* Top Bar Interna Discreta */}
        <div className="h-14 px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsHistoryOpen((prev) => !prev)}
              className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#111113] hover:bg-zinc-900 border border-zinc-800/80 text-zinc-400 hover:text-white transition cursor-pointer"
              title="Mostrar/ocultar histórico de conversas"
            >
              <History className="w-4 h-4" />
            </button>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111113] border border-zinc-800/80 text-xs font-medium text-zinc-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Agente SDR</span>
              <span className="text-[10px] font-mono text-zinc-500">
                gemini-2.5-flash
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasMessages && (
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111113] hover:bg-zinc-900 border border-zinc-800/80 text-xs text-zinc-300 hover:text-white transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Nova conversa</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsLogsDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111113] hover:bg-zinc-900 border border-zinc-800/80 text-xs text-zinc-300 hover:text-white transition cursor-pointer"
            >
              <Activity
                className={`w-3.5 h-3.5 ${
                  isRoboRodando
                    ? 'text-emerald-400 animate-pulse'
                    : isBaseAcabando
                    ? 'text-amber-400'
                    : 'text-zinc-400'
                }`}
              />
              <span>Robô Diário &amp; Logs</span>
              {loteHoje && (
                <span className="px-1.5 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400">
                  {loteHoje.quantidade}/20
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ESTADO INICIAL (VAZIO) vs CONVERSA ATIVA */}
        {!hasMessages ? (
          <div className="flex-1 overflow-y-auto px-4 py-8 flex flex-col items-center justify-center">
            <div className="w-full max-w-3xl mx-auto flex flex-col items-center text-center space-y-7">
              {/* Mascote Centralizado */}
              <div className="w-16 h-16 rounded-full bg-[#111113] border border-zinc-800/80 shadow-[0_0_50px_rgba(249,115,22,0.14)] flex items-center justify-center">
                <MascotAgent
                  mode={isLoading ? 'working' : 'idle'}
                  className="scale-125"
                />
              </div>

              {/* Saudação */}
              <div className="space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAFAFA]">
                  {getGreeting()}, Bruno.
                </h1>
                <p className="text-lg sm:text-2xl font-medium tracking-tight text-zinc-400">
                  Como posso ajudar na prospecção hoje?
                </p>
              </div>

              {/* Caixa de Texto Principal Ampla */}
              <form
                onSubmit={handleSubmit}
                className="w-full rounded-2xl bg-[#111113] border border-zinc-800/80 focus-within:border-zinc-600 transition shadow-2xl p-3.5 text-left space-y-3"
              >
                <textarea
                  rows={3}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder="Peça para buscar escolas no Supabase, revisar a fila de envios ou reescrever abordagens..."
                  className="w-full bg-transparent text-sm text-[#FAFAFA] placeholder:text-zinc-500 focus:outline-hidden resize-none leading-relaxed"
                />

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/60">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickPrompt(
                          'Quais as 10 melhores escolas prontas para abordagem?'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#09090B] hover:bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white transition cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-[#F97316]" />
                      <span>Melhores leads</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickPrompt('Me mostra o que está pendente na fila')
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#09090B] hover:bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white transition cursor-pointer"
                    >
                      <ListChecks className="w-3 h-3 text-emerald-400" />
                      <span>Fila pendente</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={!input.trim() || isLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold transition cursor-pointer disabled:opacity-35 active:scale-95"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Enviar</span>
                  </button>
                </div>
              </form>

              {/* 3 Cards de Sugestão Rápida */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full text-left">
                {SUGGESTION_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.title}
                      type="button"
                      onClick={() => handleQuickPrompt(card.prompt)}
                      className="group p-4 rounded-2xl bg-[#111113] hover:bg-[#161619] border border-zinc-800/80 hover:border-zinc-700 transition text-left space-y-2 cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#FAFAFA] group-hover:text-white">
                          {card.title}
                        </span>
                        <Icon className="w-3.5 h-3.5 text-zinc-500 group-hover:text-[#F97316] transition" />
                      </div>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        {card.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* FEED DE CONVERSA ATIVA */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6">
              <div className="max-w-3xl mx-auto space-y-5">
                {messages.map((message, msgIdx) => {
                  const isUser = message.role === 'user';
                  const isLastAssistant =
                    !isUser && msgIdx === messages.length - 1;

                  return (
                    <div
                      key={message.id}
                      className={`flex gap-3 ${
                        isUser ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {!isUser && (
                        <div className="w-8 h-8 rounded-full bg-[#111113] border border-zinc-800/80 flex items-center justify-center shrink-0 mt-0.5">
                          <MascotAgent
                            mode={isLoading && isLastAssistant ? 'working' : 'idle'}
                            className="scale-75"
                          />
                        </div>
                      )}

                      <div className="max-w-[85%] space-y-2.5">
                        {message.parts.map((part, index) => {
                          if (part.type === 'text') {
                            if (!part.text.trim()) return null;
                            return (
                              <div
                                key={`${message.id}-text-${index}`}
                                className={`rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                                  isUser
                                    ? 'bg-white text-black font-medium'
                                    : 'bg-[#111113] border border-zinc-800/80 text-zinc-200'
                                }`}
                              >
                                {part.text}
                              </div>
                            );
                          }

                          if (isToolUIPart(part)) {
                            const toolName = getToolName(part);
                            const label = TOOL_LABELS[toolName] || toolName;
                            const isRunning =
                              part.state === 'input-streaming' ||
                              part.state === 'input-available';
                            const needsConfirmation =
                              part.state === 'approval-requested';
                            const isDone = part.state === 'output-available';
                            const isDenied = part.state === 'output-denied';
                            const isError = part.state === 'output-error';
                            const inputObj = (part.input || {}) as Record<
                              string,
                              unknown
                            >;
                            const outputObj = (
                              isDone && 'output' in part ? part.output : null
                            ) as Record<string, unknown> | null;
                            const returnedLeads =
                              toolName === 'buscar_melhores_leads' &&
                              Array.isArray(outputObj?.leads)
                                ? (outputObj.leads as Array<
                                    Record<string, unknown>
                                  >)
                                : null;

                            return (
                              <div
                                key={`${message.id}-tool-${index}`}
                                className={`rounded-xl p-3 border text-xs space-y-2.5 ${
                                  needsConfirmation
                                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-100'
                                    : 'bg-[#111113] border-zinc-800/80 text-zinc-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2 min-w-0">
                                    {isRunning ? (
                                      <Loader2 className="w-3.5 h-3.5 text-[#F97316] animate-spin shrink-0" />
                                    ) : needsConfirmation ? (
                                      <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                    ) : isDone ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    ) : isDenied || isError ? (
                                      <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                                    ) : (
                                      <Wrench className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                    )}
                                    <span className="font-medium truncate">
                                      {label}
                                    </span>
                                  </div>

                                  <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                                    {isRunning
                                      ? 'Executando...'
                                      : needsConfirmation
                                      ? 'Confirmar ação'
                                      : isDone
                                      ? 'Concluído'
                                      : isDenied
                                      ? 'Cancelado'
                                      : isError
                                      ? 'Erro'
                                      : 'OK'}
                                  </span>
                                </div>

                                {/* Mini-tabela limpa para leads retornados */}
                                {returnedLeads && returnedLeads.length > 0 && (
                                  <div className="overflow-x-auto rounded-lg border border-zinc-800/80 bg-[#09090B]">
                                    <table className="w-full text-left text-[11px] border-collapse">
                                      <thead>
                                        <tr className="border-b border-zinc-800/80 text-[10px] font-mono uppercase text-zinc-500">
                                          <th className="py-2 px-2.5">Escola</th>
                                          <th className="py-2 px-2">Score</th>
                                          <th className="py-2 px-2.5">Decisor</th>
                                          <th className="py-2 px-2.5">Canais</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-zinc-800/60">
                                        {returnedLeads.slice(0, 6).map((lead, idx) => (
                                          <tr key={String(lead.escola_id || idx)}>
                                            <td className="py-2 px-2.5 font-medium text-zinc-100">
                                              <div>{String(lead.nome_escola || '-')}</div>
                                              <div className="text-[10px] text-zinc-500">
                                                {String(lead.cidade || '')}/{String(lead.uf || '')}
                                              </div>
                                            </td>
                                            <td className="py-2 px-2 font-mono text-emerald-400">
                                              {String(lead.score ?? 0)}
                                            </td>
                                            <td className="py-2 px-2.5 text-zinc-300">
                                              <div>{String(lead.decisor_nome || '-')}</div>
                                              <div className="text-[10px] text-zinc-500">
                                                {String(lead.decisor_cargo || '')}
                                              </div>
                                            </td>
                                            <td className="py-2 px-2.5">
                                              <div className="flex items-center gap-1.5">
                                                <Mail
                                                  className={`w-3.5 h-3.5 ${
                                                    lead.email
                                                      ? 'text-zinc-200'
                                                      : 'text-zinc-700'
                                                  }`}
                                                />
                                                <MessageCircle
                                                  className={`w-3.5 h-3.5 ${
                                                    lead.telefone_whatsapp
                                                      ? 'text-emerald-400'
                                                      : 'text-zinc-700'
                                                  }`}
                                                />
                                              </div>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}

                                {/* Confirmação explícita para ações críticas */}
                                {needsConfirmation &&
                                  'approval' in part &&
                                  part.approval && (
                                    <div className="space-y-2.5 pt-1 border-t border-amber-500/20">
                                      <div className="text-[11px] text-amber-200/90 space-y-1">
                                        {Boolean(inputObj.escola_nome) && (
                                          <div>
                                            <span className="text-amber-400/80">
                                              Escola:
                                            </span>{' '}
                                            <strong>
                                              {String(inputObj.escola_nome)}
                                            </strong>
                                          </div>
                                        )}
                                        {Boolean(inputObj.acao) && (
                                          <div>
                                            <span className="text-amber-400/80">
                                              Ação:
                                            </span>{' '}
                                            <code className="font-mono">
                                              {inputObj.acao === 'aprovar_envio'
                                                ? 'Aprovar item para disparo'
                                                : 'Pausar sequência do lead'}
                                            </code>
                                          </div>
                                        )}
                                        {Boolean(inputObj.novo_assunto) && (
                                          <div>
                                            <span className="text-amber-400/80">
                                              Novo assunto:
                                            </span>{' '}
                                            <strong>
                                              {String(inputObj.novo_assunto)}
                                            </strong>
                                          </div>
                                        )}
                                        {Boolean(inputObj.novo_corpo_texto) && (
                                          <div className="p-2 rounded-lg bg-[#09090B] border border-zinc-800 text-[11px] text-zinc-200 whitespace-pre-wrap max-h-36 overflow-y-auto">
                                            {String(inputObj.novo_corpo_texto)}
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            addToolApprovalResponse({
                                              id: part.approval.id,
                                              approved: true,
                                            })
                                          }
                                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black text-[11px] font-semibold transition cursor-pointer active:scale-95"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          <span>Confirmar e executar</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            addToolApprovalResponse({
                                              id: part.approval.id,
                                              approved: false,
                                              reason:
                                                'Cancelado pelo operador no chat.',
                                            })
                                          }
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 text-[11px] font-medium transition cursor-pointer"
                                        >
                                          <XCircle className="w-3.5 h-3.5" />
                                          <span>Cancelar</span>
                                        </button>
                                      </div>
                                    </div>
                                  )}
                              </div>
                            );
                          }

                          return null;
                        })}
                      </div>
                    </div>
                  );
                })}

                {error && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                    <strong>Erro:</strong> {error.message}
                  </div>
                )}
              </div>
            </div>

            {/* INPUT FIXO NA BASE DURANTE A CONVERSA */}
            <div className="px-4 pb-4 pt-2 shrink-0 bg-gradient-to-t from-[#09090B] via-[#09090B] to-transparent">
              <form
                onSubmit={handleSubmit}
                className="max-w-3xl mx-auto rounded-2xl bg-[#111113] border border-zinc-800/80 focus-within:border-zinc-600 p-2.5 flex items-end gap-2 shadow-xl"
              >
                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder="Responder ao Agente SDR..."
                  disabled={isLoading}
                  className="flex-1 bg-transparent text-xs sm:text-sm text-[#FAFAFA] placeholder:text-zinc-500 px-2 py-1.5 focus:outline-hidden resize-none max-h-32"
                />

                {isLoading ? (
                  <button
                    type="button"
                    onClick={() => stop()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Parar</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold transition cursor-pointer disabled:opacity-35 shrink-0 active:scale-95"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Enviar</span>
                  </button>
                )}
              </form>
            </div>
          </>
        )}
      </div>

      {/* DRAWER SECUNDÁRIO: ROBÔ DIÁRIO, MÉTRICAS & LOGS */}
      {isLogsDrawerOpen && (
        <div
          onClick={() => setIsLogsDrawerOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl h-full bg-[#0B0B0C] border-l border-zinc-800/80 flex flex-col shadow-2xl"
          >
            <div className="p-5 border-b border-zinc-800/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#F97316]/15 border border-[#F97316]/30 text-[#F97316] flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#FAFAFA]">
                    Robô Diário &amp; Histórico de Execuções
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Métricas operacionais, autonomia da base e disparo manual
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => atualizarDados()}
                  disabled={isRefreshing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111113] border border-zinc-800 text-xs text-zinc-300 hover:text-white cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                  />
                  <span>Atualizar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Rodar agora</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsLogsDrawerOpen(false)}
                  className="p-1.5 rounded-lg bg-[#111113] border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              {isBaseAcabando && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 flex items-start gap-2.5 text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong>Atenção:</strong> base atual rende cerca de{' '}
                    <strong>{diasRestantes} dias</strong>.
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#111113] border border-zinc-800/80 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Lote Hoje</span>
                    <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                  </div>
                  <div className="text-lg font-bold font-mono text-[#FAFAFA]">
                    {loteHoje ? `${loteHoje.quantidade}/20` : '0/20'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#111113] border border-zinc-800/80 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Status</span>
                    <Bot className="w-3.5 h-3.5 text-zinc-500" />
                  </div>
                  <div className="text-sm font-semibold text-[#FAFAFA]">
                    {ultimaExecucao?.status === 'rodando'
                      ? 'Rodando'
                      : ultimaExecucao?.status === 'sucesso'
                      ? 'Pronto'
                      : ultimaExecucao?.status === 'erro'
                      ? 'Falha'
                      : 'Inativo'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#111113] border border-zinc-800/80 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Último Custo</span>
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="text-lg font-bold font-mono text-[#FAFAFA]">
                    ${Number(ultimaExecucao?.custo_total_usd || 0).toFixed(3)}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#111113] border border-zinc-800/80 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Autonomia</span>
                    <Database className="w-3.5 h-3.5 text-sky-400" />
                  </div>
                  <div className="text-lg font-bold font-mono text-[#FAFAFA]">
                    {typeof diasRestantes === 'number' ? `~${diasRestantes}d` : '-'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#111113] border border-zinc-800/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-zinc-500" />
                    Histórico ({historico.length})
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800/80 text-[10px] font-mono uppercase text-zinc-500">
                        <th className="py-2.5 px-4">Início</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-center">Leads</th>
                        <th className="py-2.5 px-4 text-right">Custo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60">
                      {historico.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="py-8 text-center text-zinc-500"
                          >
                            Nenhuma execução registrada.
                          </td>
                        </tr>
                      ) : (
                        historico.map((exec) => (
                          <tr key={exec.id} className="hover:bg-zinc-900/50">
                            <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-300">
                              {formatSaoPaulo(exec.iniciado_em)}
                            </td>
                            <td className="py-2.5 px-3">
                              {exec.status === 'sucesso' ? (
                                <span className="inline-flex items-center gap-1 text-emerald-400 text-[11px]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Sucesso
                                </span>
                              ) : exec.status === 'erro' ? (
                                <span className="inline-flex items-center gap-1 text-red-400 text-[11px]">
                                  <AlertCircle className="w-3 h-3" />
                                  Erro
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-sky-400 text-[11px]">
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  Rodando
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono text-zinc-200">
                              {exec.leads_inseridos}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-zinc-400">
                              ${Number(exec.custo_total_usd || 0).toFixed(4)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <RodarAgenteModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          setIsModalOpen(false);
          atualizarDados();
        }}
      />
    </div>
  );
}
