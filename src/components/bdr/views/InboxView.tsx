'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Send,
  ExternalLink,
  Mail,
  MessageCircle,
  Inbox as InboxIcon,
  AlertCircle,
} from 'lucide-react';
import { BDRTab } from '../BDRTypes';
import {
  enviarRespostaInboxAction,
  InboxConversationThread,
  InboxMessageItem,
} from '@/actions/dashboard';

interface InboxViewProps {
  onNavigateTab: (tab: BDRTab) => void;
  selectedLeadNome?: string;
  initialThreads?: InboxConversationThread[];
}

export default function InboxView({
  onNavigateTab,
  selectedLeadNome,
  initialThreads = [],
}: InboxViewProps) {
  const [threads, setThreads] = useState<InboxConversationThread[]>(initialThreads);
  const [activeId, setActiveId] = useState<string>(() => {
    if (selectedLeadNome) {
      const found = initialThreads.find(
        (t) =>
          t.escolaNome.toLowerCase().includes(selectedLeadNome.toLowerCase()) ||
          t.decisorNome.toLowerCase().includes(selectedLeadNome.toLowerCase())
      );
      if (found) return found.id;
    }
    return initialThreads[0]?.id || '';
  });
  const [search, setSearch] = useState('');
  const [resposta, setResposta] = useState('');
  const [canalEnvio, setCanalEnvio] = useState<'email' | 'whatsapp'>('email');
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);

  const filteredConversas = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (c) =>
        c.escolaNome.toLowerCase().includes(q) ||
        c.decisorNome.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        c.preview.toLowerCase().includes(q)
    );
  }, [threads, search]);

  const currentConversa =
    threads.find((c) => c.id === activeId) || filteredConversas[0] || null;

  const handleSelectThread = (thread: InboxConversationThread) => {
    setActiveId(thread.id);
    setErroEnvio(null);
    if (thread.canal === 'whatsapp' && thread.telefone) {
      setCanalEnvio('whatsapp');
    } else if (thread.email) {
      setCanalEnvio('email');
    } else if (thread.telefone) {
      setCanalEnvio('whatsapp');
    }
  };

  const handleEnviarResposta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentConversa || !resposta.trim() || enviando) return;

    setEnviando(true);
    setErroEnvio(null);

    const texto = resposta.trim();
    const canal =
      canalEnvio === 'whatsapp' && currentConversa.telefone
        ? 'whatsapp'
        : currentConversa.email
          ? 'email'
          : 'whatsapp';

    const res = await enviarRespostaInboxAction({
      escolaId: currentConversa.escolaId,
      contatoId: currentConversa.contatoId,
      canal,
      emailDestino: currentConversa.email,
      telefoneDestino: currentConversa.telefone,
      assunto: currentConversa.assuntoUltimo,
      texto,
      respostaId: currentConversa.respostaId,
      provedorThreadId: currentConversa.provedorThreadId,
      provedorMessageId: currentConversa.provedorMessageId,
    });

    setEnviando(false);

    if (!res.success) {
      setErroEnvio(res.error || 'Falha ao enviar resposta.');
      return;
    }

    const novaMensagem: InboxMessageItem = {
      id: `local-${Date.now()}`,
      direction: 'outbound',
      channel: canal,
      subject: currentConversa.assuntoUltimo,
      body: texto,
      createdAt: new Date().toISOString(),
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === currentConversa.id
          ? {
              ...t,
              naoLida: false,
              preview: texto.slice(0, 90),
              tempo: 'agora',
              mensagens: [...t.mensagens, novaMensagem],
            }
          : t
      )
    );
    setResposta('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono tracking-widest uppercase text-[#52525B]">
            CONVERSAS E RESPOSTAS REAIS (E-MAIL + WHATSAPP)
          </div>
          <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight mt-0.5">
            Inbox
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Histórico real de mensagens enviadas e respostas recebidas das escolas no Supabase.
          </p>
        </div>
      </div>

      {threads.length === 0 ? (
        <div className="bg-[#141417] border border-white/8 rounded-2xl p-12 text-center space-y-3">
          <InboxIcon className="w-8 h-8 text-zinc-500 mx-auto" />
          <h2 className="text-sm font-medium text-[#FAFAFA]">Nenhuma conversa registrada ainda</h2>
          <p className="text-xs text-[#9CA3AF] max-w-md mx-auto">
            Quando você disparar e-mails ou mensagens de WhatsApp para escolas reais (ou receber
            respostas via Brevo/Evolution), toda a thread aparecerá aqui automaticamente.
          </p>
          <button
            type="button"
            onClick={() => onNavigateTab('leads')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition cursor-pointer"
          >
            <span>Ir para Escolas &amp; Pipeline</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="bg-[#141417] border border-white/8 rounded-2xl overflow-hidden flex flex-col md:flex-row min-h-[580px]">
          {/* COLUNA ESQUERDA */}
          <div className="w-full md:w-[340px] border-b md:border-b-0 md:border-r border-white/8 flex flex-col bg-[#0E0E11]/80 shrink-0">
            <div className="p-3.5 border-b border-white/8">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar escola ou decisor..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs pl-8 pr-3 py-1.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition placeholder:text-[#52525B]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/6 p-2 space-y-1">
              {filteredConversas.map((c) => {
                const isSelected = currentConversa?.id === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => handleSelectThread(c)}
                    className={`p-3 rounded-xl transition cursor-pointer text-left ${
                      isSelected
                        ? 'bg-[#1A1A1E] border border-white/12 shadow-xs'
                        : 'hover:bg-white/4 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#FAFAFA] truncate">
                        {c.escolaNome}
                      </span>
                      <span className="text-[10px] font-mono text-[#52525B] shrink-0">
                        {c.tempo}
                      </span>
                    </div>

                    <span className="text-[11px] text-[#9CA3AF] block truncate mt-0.5">
                      {c.decisorNome} · {c.decisorCargo}
                    </span>

                    <p className="text-[11px] text-[#52525B] line-clamp-1 mt-1">
                      {c.preview || 'Sem prévia'}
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

          {/* COLUNA DIREITA */}
          {currentConversa && (
            <div className="flex-1 flex flex-col justify-between bg-[#141417]">
              <div className="p-4 md:p-5 border-b border-white/8 flex items-center justify-between gap-3 bg-[#141417]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#1A1A1E] border border-white/10 text-white flex items-center justify-center font-bold text-xs shrink-0">
                    {currentConversa.escolaNome
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-semibold text-[#FAFAFA] block truncate">
                      {currentConversa.escolaNome}
                    </span>
                    <span className="text-[11px] text-[#9CA3AF] block truncate">
                      {currentConversa.decisorNome} ({currentConversa.decisorCargo})
                      {currentConversa.email ? ` · ${currentConversa.email}` : ''}
                      {currentConversa.telefone ? ` · ${currentConversa.telefone}` : ''}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTab('leads')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-medium text-[#FAFAFA] border border-white/8 transition cursor-pointer shrink-0"
                >
                  <span>Pipeline</span>
                  <ExternalLink className="w-3 h-3 text-[#9CA3AF]" />
                </button>
              </div>

              <div className="flex-1 p-5 md:p-6 overflow-y-auto space-y-4">
                {currentConversa.mensagens.map((msg) => {
                  const isOutbound = msg.direction === 'outbound';
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-lg rounded-2xl p-4 space-y-1.5 ${
                          isOutbound
                            ? 'bg-white text-black rounded-tr-sm'
                            : 'bg-[#1A1A1E] border border-white/8 text-[#FAFAFA] rounded-tl-sm'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-4 text-[10px] font-mono ${
                            isOutbound ? 'text-black/60' : 'text-[#71717A]'
                          }`}
                        >
                          <span>
                            {msg.channel === 'whatsapp' ? 'WhatsApp' : 'E-mail'} ·{' '}
                            {isOutbound ? 'Enviado por você' : currentConversa.decisorNome}
                          </span>
                          <span>
                            {new Date(msg.createdAt).toLocaleString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        {msg.subject && (
                          <div
                            className={`text-xs font-semibold ${
                              isOutbound ? 'text-black' : 'text-[#FAFAFA]'
                            }`}
                          >
                            {msg.subject}
                          </div>
                        )}
                        <p className="text-xs leading-relaxed whitespace-pre-wrap">{msg.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 border-t border-white/8 bg-[#0E0E11]/40">
                <form onSubmit={handleEnviarResposta} className="space-y-3">
                  {erroEnvio && (
                    <div className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{erroEnvio}</span>
                    </div>
                  )}

                  <textarea
                    rows={3}
                    value={resposta}
                    onChange={(e) => setResposta(e.target.value)}
                    placeholder="Escreva uma resposta real (será enviada pelo canal selecionado)..."
                    className="w-full bg-[#1A1A1E] text-[#FAFAFA] text-xs p-3.5 rounded-xl border border-white/8 focus:outline-none focus:border-white/20 transition resize-none placeholder:text-[#52525B]"
                  />

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {currentConversa.email && (
                        <button
                          type="button"
                          onClick={() => setCanalEnvio('email')}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] border transition cursor-pointer ${
                            canalEnvio === 'email'
                              ? 'bg-white text-black border-white font-medium'
                              : 'bg-[#1A1A1E] text-zinc-400 border-white/8'
                          }`}
                        >
                          <Mail className="w-3 h-3" />
                          <span>E-mail</span>
                        </button>
                      )}
                      {currentConversa.telefone && (
                        <button
                          type="button"
                          onClick={() => setCanalEnvio('whatsapp')}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] border transition cursor-pointer ${
                            canalEnvio === 'whatsapp'
                              ? 'bg-emerald-500 text-black border-emerald-400 font-medium'
                              : 'bg-[#1A1A1E] text-zinc-400 border-white/8'
                          }`}
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={!resposta.trim() || enviando}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-40"
                    >
                      <Send className="w-3 h-3 stroke-[2.5]" />
                      <span>{enviando ? 'Enviando...' : 'Enviar resposta'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
