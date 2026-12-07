'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useChat } from '@ai-sdk/react';
import {
  DefaultChatTransport,
  isToolUIPart,
  getToolName,
  lastAssistantMessageIsCompleteWithApprovalResponses,
} from 'ai';
import {
  Bot,
  Send,
  Square,
  Sparkles,
  Loader2,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Trash2,
  Wrench,
  User,
} from 'lucide-react';

const QUICK_PROMPTS = [
  'Quais as 10 melhores escolas prontas para abordagem?',
  'Me mostra o que está pendente na fila',
  'Liste escolas em Brasília/DF com score acima de 70',
  'Revise o próximo envio pendente focando em economia de tempo na correção',
];

const TOOL_LABELS: Record<string, string> = {
  buscar_melhores_leads: 'Consultando melhores leads no Supabase',
  listar_fila_pendente: 'Listando fila de envios pendentes',
  aprovar_ou_pausar_envio: 'Aprovar envio ou pausar sequência',
  reescrever_mensagem_lead: 'Reescrever mensagem na fila',
};

export default function AgenteChat() {
  const [input, setInput] = useState('');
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

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, status]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    sendMessage({ text: trimmed });
    setInput('');
  };

  const handleQuickPrompt = (prompt: string) => {
    if (isLoading) return;
    sendMessage({ text: prompt });
  };

  return (
    <section className="rounded-2xl bg-[#111113] border border-zinc-800/80 flex flex-col overflow-hidden h-[620px]">
      {/* Cabeçalho do Chat */}
      <div className="px-5 py-3.5 border-b border-zinc-800/80 bg-[#0B0B0C] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#F97316]/15 border border-[#F97316]/30 text-[#F97316] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold text-[#FAFAFA] truncate">
                Agente SDR Conversacional
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                gemini-2.5-flash
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 truncate">
              Conectado ao Supabase · Busca leads, gerencia fila e reescreve abordagens
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] text-zinc-400 hover:text-white hover:bg-zinc-900 border border-zinc-800/80 transition cursor-pointer disabled:opacity-40"
            title="Limpar conversa"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Nova conversa</span>
          </button>
        )}
      </div>

      {/* Área de Mensagens */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#09090B]"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-[#111113] border border-zinc-800/80 flex items-center justify-center text-[#F97316]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#FAFAFA]">
                Como posso ajudar na prospecção do Littera hoje?
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Consulto escolas e decisores no Supabase, mostro a fila pendente, reescrevo mensagens focadas em ganho pedagógico e peço sua confirmação antes de qualquer disparo ou pausa.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleQuickPrompt(prompt)}
                  className="text-left p-3 rounded-xl bg-[#111113] hover:bg-zinc-900 border border-zinc-800/80 hover:border-zinc-700 text-xs text-zinc-300 hover:text-white transition cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => {
            const isUser = message.role === 'user';

            return (
              <div
                key={message.id}
                className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-lg bg-[#F97316]/15 border border-[#F97316]/30 text-[#F97316] flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] space-y-2 ${
                    isUser ? 'items-end' : 'items-start'
                  }`}
                >
                  {message.parts.map((part, index) => {
                    if (part.type === 'text') {
                      if (!part.text.trim()) return null;
                      return (
                        <div
                          key={`${message.id}-text-${index}`}
                          className={`rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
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
                      const needsConfirmation = part.state === 'approval-requested';
                      const isDone = part.state === 'output-available';
                      const isDenied = part.state === 'output-denied';
                      const isError = part.state === 'output-error';
                      const inputObj = (part.input || {}) as Record<string, unknown>;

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
                              <span className="font-medium truncate">{label}</span>
                            </div>

                            <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                              {isRunning
                                ? 'Executando...'
                                : needsConfirmation
                                ? 'Aguardando confirmação'
                                : isDone
                                ? 'Concluído'
                                : isDenied
                                ? 'Cancelado'
                                : isError
                                ? 'Erro'
                                : 'Processado'}
                            </span>
                          </div>

                          {/* Card de Confirmação Explícita para Ações Críticas */}
                          {needsConfirmation && 'approval' in part && part.approval && (
                            <div className="space-y-2.5 pt-1 border-t border-amber-500/20">
                              <div className="text-[11px] text-amber-200/90 space-y-1">
                                {Boolean(inputObj.escola_nome) && (
                                  <div>
                                    <span className="text-amber-400/80">Escola:</span>{' '}
                                    <strong>{String(inputObj.escola_nome)}</strong>
                                  </div>
                                )}
                                {Boolean(inputObj.acao) && (
                                  <div>
                                    <span className="text-amber-400/80">Ação:</span>{' '}
                                    <code className="font-mono">
                                      {inputObj.acao === 'aprovar_envio'
                                        ? 'Aprovar item para disparo'
                                        : 'Pausar sequência do lead'}
                                    </code>
                                  </div>
                                )}
                                {Boolean(inputObj.novo_assunto) && (
                                  <div>
                                    <span className="text-amber-400/80">Novo assunto:</span>{' '}
                                    <strong>{String(inputObj.novo_assunto)}</strong>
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
                                      reason: 'Cancelado pelo operador no chat.',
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

                {isUser && (
                  <div className="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            <strong>Erro ao conversar com o agente:</strong> {error.message}
          </div>
        )}
      </div>

      {/* Formulário de Envio */}
      <form
        onSubmit={handleSubmit}
        className="p-3.5 border-t border-zinc-800/80 bg-[#0B0B0C] flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Peça para buscar leads, listar a fila, aprovar envios ou reescrever uma mensagem..."
          disabled={isLoading}
          className="flex-1 bg-[#111113] text-xs text-[#FAFAFA] placeholder:text-zinc-500 px-3.5 py-2.5 rounded-xl border border-zinc-800/80 focus:outline-hidden focus:border-zinc-600 transition disabled:opacity-50"
        />

        {isLoading ? (
          <button
            type="button"
            onClick={() => stop()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Parar</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold transition cursor-pointer disabled:opacity-40 shrink-0 active:scale-95"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Enviar</span>
          </button>
        )}
      </form>
    </section>
  );
}
