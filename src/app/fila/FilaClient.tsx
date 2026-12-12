'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Inbox,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Edit2,
  Play,
  CheckCheck,
  Clock,
  Building2,
  User,
  Mail,
  MessageCircle,
  AtSign,
  Copy,
  ExternalLink,
  Loader2,
  X,
  RefreshCw,
} from 'lucide-react';
import {
  getFilaEnviosAction,
  aprovarItemFilaAction,
  aprovarTodosFilaAction,
  descartarItemFilaAction,
  executarMotorAction,
  concluirEnvioInstagramAction,
  StatusCaixaEnvioFila,
} from '@/actions/sequencias';
import { FilaEnvio } from '@/types/database';
import { gerarMensagemDmInstagram } from '@/lib/instagram';

type FilaItemCompleto = FilaEnvio & {
  escolaNome: string;
  contatoNome: string | null;
  contatoCargo: string | null;
  passoOrdem: number;
};

interface FilaClientProps {
  initialItens: FilaItemCompleto[];
  initialCaixaStatus?: StatusCaixaEnvioFila;
}

export default function FilaClient({ initialItens, initialCaixaStatus }: FilaClientProps) {
  const [itens, setItens] = useState<FilaItemCompleto[]>(initialItens);
  const [statusFiltro, setStatusFiltro] = useState<string>('aguardando_aprovacao');
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [isApprovingAll, setIsApprovingAll] = useState(false);
  const [isMotorRunning, setIsMotorRunning] = useState(false);
  const [instagramConfirmandoId, setInstagramConfirmandoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'aviso'; texto: string } | null>(null);

  const [itemEditando, setItemEditando] = useState<FilaItemCompleto | null>(null);
  const [editPara, setEditPara] = useState('');
  const [editAssunto, setEditAssunto] = useState('');
  const [editCorpoTexto, setEditCorpoTexto] = useState('');

  const mostrarFeedback = (texto: string, tipo: 'ok' | 'aviso' = 'ok') => {
    setFeedback({ tipo, texto });
    setTimeout(() => setFeedback(null), tipo === 'aviso' ? 6000 : 3500);
  };

  const buildInstagramProfileUrl = (para: string) => {
    const clean = para.trim();
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      return clean;
    }
    const handle = clean
      .replace(/^@/, '')
      .replace(/^instagram\.com\//i, '')
      .replace(/\/.*$/, '');
    return `https://instagram.com/${handle}`;
  };

  const gerarDmInstagram = (item: FilaItemCompleto) => {
    if (item.corpo_texto && item.corpo_texto.trim().length > 0) {
      return item.corpo_texto.trim();
    }
    return gerarMensagemDmInstagram({
      nomeEscola: item.escolaNome,
      decisorNome: item.contatoNome || null,
    });
  };

  const carregarItens = async (filtro: string) => {
    setLoading(true);
    setStatusFiltro(filtro);
    try {
      const data = await getFilaEnviosAction(filtro);
      setItens(data);
    } catch (err) {
      console.error('Erro ao carregar fila de envios:', err);
      mostrarFeedback('Não foi possível atualizar a fila de envios.', 'aviso');
    } finally {
      setLoading(false);
    }
  };

  const handleAbrirEdicao = (item: FilaItemCompleto) => {
    setItemEditando(item);
    setEditPara(item.para);
    setEditAssunto(item.assunto);
    setEditCorpoTexto(item.canal === 'instagram' ? gerarDmInstagram(item) : item.corpo_texto);
  };

  const handleSalvarEAprovar = async () => {
    if (!itemEditando || actionLoadingId) return;
    setActionLoadingId(itemEditando.id);
    try {
      const res = await aprovarItemFilaAction(itemEditando.id, {
        para: editPara.trim(),
        assunto: editAssunto.trim(),
        corpo_texto: editCorpoTexto.trim(),
      });
      if (res.success) {
        setItemEditando(null);
        await carregarItens(statusFiltro);
        mostrarFeedback('Mensagem salva e aprovada para disparo.');
      } else {
        mostrarFeedback(`Erro ao aprovar: ${res.error}`, 'aviso');
      }
    } catch (err) {
      console.error(err);
      mostrarFeedback('Erro interno ao aprovar envio.', 'aviso');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAprovarDireto = async (id: string, dispararAgora = false) => {
    if (actionLoadingId) return;
    setActionLoadingId(id);
    try {
      const res = await aprovarItemFilaAction(id);
      if (!res.success) {
        mostrarFeedback(`Erro ao aprovar: ${res.error}`, 'aviso');
        return;
      }

      if (dispararAgora) {
        const resMotor = await executarMotorAction(true);
        await carregarItens(statusFiltro);
        const aviso = resMotor.erros.length > 0 ? ` (${resMotor.erros[0]})` : '';
        mostrarFeedback(
          `Ciclo executado: ${resMotor.enviosRealizados} envio(s) realizado(s).${aviso}`,
          resMotor.erros.length > 0 ? 'aviso' : 'ok'
        );
      } else {
        await carregarItens(statusFiltro);
        mostrarFeedback('Envio aprovado. Clique em "Executar 1 ciclo agora" para disparar imediatamente.');
      }
    } catch (err) {
      console.error(err);
      mostrarFeedback('Erro ao aprovar item.', 'aviso');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDescartar = async (id: string) => {
    if (
      actionLoadingId ||
      !confirm('Descartar esta mensagem? Ela não será enviada e o lead avançará para o próximo toque.')
    ) {
      return;
    }
    setActionLoadingId(id);
    try {
      const res = await descartarItemFilaAction(id);
      if (res.success) {
        await carregarItens(statusFiltro);
        mostrarFeedback('Mensagem descartada.');
      } else {
        mostrarFeedback(`Erro ao descartar: ${res.error}`, 'aviso');
      }
    } catch (err) {
      console.error(err);
      mostrarFeedback('Erro ao descartar item.', 'aviso');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAprovarTodos = async () => {
    const pendentes = itens.filter((i) => i.status === 'aguardando_aprovacao');
    if (pendentes.length === 0 || isApprovingAll) return;

    if (!confirm(`Aprovar todos os ${pendentes.length} itens pendentes para disparo comercial?`)) {
      return;
    }

    setIsApprovingAll(true);
    try {
      const res = await aprovarTodosFilaAction();
      if (res.success) {
        await carregarItens(statusFiltro);
        mostrarFeedback(`${res.total} item(ns) aprovado(s). Clique em "Executar 1 ciclo agora" para disparar já.`);
      } else {
        mostrarFeedback(`Erro ao aprovar todos: ${res.error}`, 'aviso');
      }
    } catch (err) {
      console.error(err);
      mostrarFeedback('Erro ao aprovar todos os itens.', 'aviso');
    } finally {
      setIsApprovingAll(false);
    }
  };

  const handleExecutarMotorAgora = async () => {
    if (isMotorRunning) return;
    setIsMotorRunning(true);
    try {
      const res = await executarMotorAction(true);
      await carregarItens(statusFiltro);
      if (res.success) {
        const aviso = res.erros.length > 0 ? ` (${res.erros[0]})` : '';
        mostrarFeedback(
          `Ciclo executado: ${res.inscricoesProcessadas} inscrição(ões) processada(s) · ${res.enviosRealizados} envio(s).${aviso}`,
          res.erros.length > 0 ? 'aviso' : 'ok'
        );
      } else {
        mostrarFeedback(
          `Falha ao executar 1 ciclo${res.erros?.[0] ? `: ${res.erros[0]}` : '.'}`,
          'aviso'
        );
      }
    } catch (err) {
      console.error(err);
      mostrarFeedback('Erro ao rodar motor de sequências.', 'aviso');
    } finally {
      setIsMotorRunning(false);
    }
  };

  const handleCopiarDmEAbrirInstagram = async (item: FilaItemCompleto) => {
    const dmTexto = gerarDmInstagram(item);
    try {
      await navigator.clipboard.writeText(dmTexto);
    } catch {
      // Ignora caso o navegador restrinja clipboard fora de foco
    }
    const url = buildInstagramProfileUrl(item.para);
    window.open(url, '_blank', 'noopener,noreferrer');
    setInstagramConfirmandoId(item.id);
    mostrarFeedback('DM copiada! Confirme abaixo após enviar no Instagram.');
  };

  const handleConfirmarInstagramEnviado = async (item: FilaItemCompleto) => {
    if (actionLoadingId) return;
    setActionLoadingId(item.id);
    try {
      const dmTexto = gerarDmInstagram(item);
      const res = await concluirEnvioInstagramAction(item.id, dmTexto);
      if (res.success) {
        setInstagramConfirmandoId(null);
        await carregarItens(statusFiltro);
        mostrarFeedback('DM do Instagram concluída e sequência avançada.');
      } else {
        mostrarFeedback(`Erro ao concluir passo do Instagram: ${res.error}`, 'aviso');
      }
    } catch (err) {
      console.error(err);
      mostrarFeedback('Erro ao marcar DM do Instagram como concluída.', 'aviso');
    } finally {
      setActionLoadingId(null);
    }
  };

  const abas = [
    { id: 'aguardando_aprovacao', label: 'Aguardando aprovação' },
    { id: 'aprovado', label: 'Aprovados' },
    { id: 'enviado', label: 'Enviados' },
    { id: 'descartado', label: 'Descartados' },
    { id: 'erro', label: 'Com erro' },
    { id: 'todos', label: 'Todos' },
  ];

  const formatStatusBadge = (item: FilaItemCompleto): { label: string; sub?: string; cls: string } => {
    const delivery = (item.delivery_status || '').trim().toLowerCase();
    const det = (item.delivery_detalhes || {}) as Record<string, unknown>;
    const aberturas = typeof det.aberturas === 'number' ? det.aberturas : 0;

    if (item.status === 'erro' || delivery === 'erro') {
      return {
        label: 'Erro',
        cls: 'bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/25',
      };
    }

    if (
      delivery === 'bounce_permanente' ||
      delivery === 'bounce_temporario' ||
      delivery === 'email_invalido' ||
      delivery === 'bloqueado' ||
      delivery === 'spam'
    ) {
      const subMap: Record<string, string> = {
        bounce_permanente: 'Hard bounce',
        bounce_temporario: 'Soft bounce',
        email_invalido: 'E-mail inválido',
        bloqueado: 'Bloqueado',
        spam: 'Spam',
      };
      return {
        label: 'Bounce',
        sub: subMap[delivery],
        cls: 'bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/25',
      };
    }

    if (delivery === 'aberto' || delivery === 'clicado') {
      const sufixo =
        delivery === 'clicado'
          ? 'Clicado'
          : aberturas > 1
            ? `${aberturas}x`
            : undefined;
      return {
        label: 'Aberto',
        sub: sufixo,
        cls: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      };
    }

    if (delivery === 'entregue') {
      return {
        label: 'Entregue',
        cls: 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30',
      };
    }

    switch (item.status) {
      case 'enviado':
        return {
          label: item.canal === 'email' ? 'Enviado ao Brevo' : 'Enviado',
          cls: 'bg-[#F97316]/12 text-[#F97316] border-[#F97316]/30',
        };
      case 'aguardando_aprovacao':
        return {
          label: 'Agendado',
          sub: 'Aguardando aprovação',
          cls: 'bg-[#F97316]/15 text-[#F97316] border-[#F97316]/30',
        };
      case 'aprovado':
        return {
          label: 'Agendado',
          sub: 'Pronto p/ envio',
          cls: 'bg-white/10 text-[#FAFAFA] border-white/15',
        };
      case 'descartado':
        return {
          label: 'Descartado',
          cls: 'bg-[#1A1A1E] text-[#71717A] border-white/8',
        };
      default:
        return {
          label: item.status,
          cls: 'bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/25',
        };
    }
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-[1560px] w-full mx-auto space-y-6">
      {/* Toast Preto e Laranja */}
      {feedback && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#141417] text-[#FAFAFA] text-xs font-medium shadow-2xl border max-w-[92vw] ${
            feedback.tipo === 'aviso' ? 'border-[#F97316]/50' : 'border-emerald-500/40'
          }`}
        >
          {feedback.tipo === 'aviso' ? (
            <AlertCircle className="w-4 h-4 text-[#F97316] shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
          )}
          <span>{feedback.texto}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg text-zinc-400 hover:text-white transition cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight">
            Fila de Envios &amp; Aprovação
          </h1>
          <p className="text-xs text-[#9CA3AF]">
            Revise, edite e aprove cada mensagem (E-mail, WhatsApp ou Instagram DM) antes do disparo comercial.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => carregarItens(statusFiltro)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#141417] hover:bg-white/10 text-[#9CA3AF] hover:text-[#FAFAFA] border border-white/8 transition cursor-pointer disabled:opacity-50"
            title="Recarregar status da fila e confirmações do webhook Brevo"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#F97316]' : ''}`} />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            onClick={handleExecutarMotorAgora}
            disabled={isMotorRunning}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#1A1A1E] hover:bg-white/10 text-[#FAFAFA] border border-white/8 transition cursor-pointer disabled:opacity-50"
            title="Processa inscrições pendentes e dispara itens já aprovados"
          >
            {isMotorRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F97316]" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current text-[#F97316]" />
            )}
            <span>{isMotorRunning ? 'Executando ciclo...' : 'Executar 1 ciclo agora'}</span>
          </button>

          {statusFiltro === 'aguardando_aprovacao' && itens.length > 0 && (
            <button
              type="button"
              onClick={handleAprovarTodos}
              disabled={isApprovingAll}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-black shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {isApprovingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCheck className="w-3.5 h-3.5" />
              )}
              <span>{isApprovingAll ? 'Aprovando...' : 'Aprovar todos'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Alerta de Caixa Inativa */}
      {initialCaixaStatus && !initialCaixaStatus.temCaixaAtiva && (
        <div className="p-4 rounded-2xl border border-[#EF4444]/35 bg-[#EF4444]/10 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-[#FAFAFA]">
                {initialCaixaStatus.totalCaixas === 0
                  ? 'Nenhuma caixa de envio cadastrada no sistema.'
                  : `Envios de e-mail bloqueados — caixa ${initialCaixaStatus.caixaInativaEmail || ''} desativada`}
              </p>
              <p className="text-[#9CA3AF]">
                {initialCaixaStatus.motivoDesativacao ||
                  'Configure ou reative uma caixa de envio via Brevo API para liberar os disparos.'}
              </p>
            </div>
          </div>
          <Link
            href="/configuracoes/email"
            className="shrink-0 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold bg-[#EF4444] hover:bg-[#DC2626] text-white transition"
          >
            <span>Configurar e Reativar Caixa</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      )}

      {/* Abas de Filtro */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-white/8">
        {abas.map((aba) => {
          const ativa = statusFiltro === aba.id;
          return (
            <button
              key={aba.id}
              type="button"
              onClick={() => carregarItens(aba.id)}
              className={`pb-2.5 px-3.5 text-xs font-medium whitespace-nowrap border-b-2 transition cursor-pointer ${
                ativa
                  ? 'border-[#F97316] text-[#FAFAFA] font-semibold'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#FAFAFA]'
              }`}
            >
              <span>{aba.label}</span>
              {ativa && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-[#F97316]/15 text-[#F97316] border border-[#F97316]/25">
                  {itens.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Listagem */}
      {loading ? (
        <div className="p-16 text-center text-[#9CA3AF] text-xs flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 text-[#F97316] animate-spin" />
          <span>Atualizando fila de envios...</span>
        </div>
      ) : itens.length === 0 ? (
        <div className="p-14 text-center bg-[#141417] border border-dashed border-white/10 rounded-2xl space-y-3">
          <div className="w-11 h-11 mx-auto rounded-2xl bg-[#1A1A1E] border border-white/8 text-[#9CA3AF] flex items-center justify-center">
            <Inbox className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-[#FAFAFA]">
              Nenhum envio nesta aba
            </h3>
            <p className="text-xs text-[#9CA3AF] max-w-md mx-auto">
              Selecione escolas com e-mail, WhatsApp ou Instagram em Escolas &amp; Pipeline para iniciar uma cadência e gerar os primeiros toques aqui.
            </p>
          </div>
          <Link
            href="/pipeline"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-black transition"
          >
            <span>Ir para Escolas &amp; Pipeline</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {itens.map((item) => {
            const statusMeta = formatStatusBadge(item);
            return (
              <div
                key={item.id}
                className="p-5 rounded-2xl bg-[#141417] border border-white/8 hover:border-white/15 space-y-4 transition"
              >
                {/* Header do Card */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-[#FAFAFA] flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-[#F97316]" />
                        {item.escolaNome}
                      </span>

                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-[#1A1A1E] text-[#9CA3AF] border border-white/8">
                        Toque {item.passoOrdem}
                      </span>

                      {item.canal === 'whatsapp' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25">
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp
                        </span>
                      ) : item.canal === 'instagram' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-[#F97316]/15 text-[#F97316] border border-[#F97316]/30">
                          <AtSign className="w-3 h-3" />
                          Instagram DM
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-white/5 text-[#FAFAFA] border border-white/10">
                          <Mail className="w-3 h-3 text-[#9CA3AF]" />
                          E-mail
                        </span>
                      )}

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${statusMeta.cls}`}
                      >
                        <span>{statusMeta.label}</span>
                        {statusMeta.sub && (
                          <span className="opacity-75">· {statusMeta.sub}</span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-[#9CA3AF] flex-wrap">
                      <span className="flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-[#52525B]" />
                        {item.contatoNome || 'Contato da Escola'}
                        {item.contatoCargo ? ` (${item.contatoCargo})` : ''}
                      </span>
                      <span className="text-[#52525B]">·</span>
                      <span className="flex items-center gap-1 font-mono text-[11px] text-[#FAFAFA]">
                        {item.para}
                      </span>
                      <span className="text-[#52525B]">·</span>
                      <span className="flex items-center gap-1 font-mono tabular-nums text-[11px]">
                        <Clock className="w-3.5 h-3.5 text-[#52525B]" />
                        {new Date(item.enviado_em || item.agendado_para).toLocaleString('pt-BR', {
                          timeZone: 'America/Sao_Paulo',
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        BRT
                      </span>
                      {item.provider_message_id && (
                        <>
                          <span className="text-[#52525B]">·</span>
                          <span
                            className="px-2 py-0.5 rounded-md bg-[#0E0E11] border border-white/8 font-mono text-[10px] text-[#9CA3AF] truncate max-w-[260px]"
                            title={`Message-ID: ${item.provider_message_id}`}
                          >
                            ID: {item.provider_message_id}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Ações */}
                  {(() => {
                    const isInstagramAtivo =
                      item.canal === 'instagram' &&
                      (item.status === 'aguardando_aprovacao' || item.status === 'aprovado');
                    const isAutomaticoEditavel =
                      item.canal !== 'instagram' &&
                      (item.status === 'aguardando_aprovacao' ||
                        item.status === 'aprovado' ||
                        item.status === 'erro');

                    if (!isInstagramAtivo && !isAutomaticoEditavel) {
                      return null;
                    }

                    return (
                      <div className="flex items-center gap-2 self-end sm:self-center flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleAbrirEdicao(item)}
                          disabled={actionLoadingId === item.id}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium bg-[#1A1A1E] hover:bg-white/10 text-[#FAFAFA] border border-white/8 transition cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-[#9CA3AF]" />
                          <span>Editar</span>
                        </button>

                        {isInstagramAtivo && (
                          <button
                            type="button"
                            onClick={() => handleCopiarDmEAbrirInstagram(item)}
                            disabled={actionLoadingId === item.id}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-black transition cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar DM e Abrir Instagram</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}

                        {item.canal !== 'instagram' && item.status === 'aguardando_aprovacao' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAprovarDireto(item.id)}
                              disabled={actionLoadingId === item.id}
                              className="flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-neutral-200 text-black transition cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Aprovar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAprovarDireto(item.id, true)}
                              disabled={actionLoadingId === item.id || isMotorRunning}
                              className="flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-black transition cursor-pointer disabled:opacity-50"
                              title="Aprovar e disparar imediatamente"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Aprovar e enviar</span>
                            </button>
                          </>
                        )}

                        {item.canal !== 'instagram' && item.status === 'aprovado' && (
                          <button
                            type="button"
                            onClick={handleExecutarMotorAgora}
                            disabled={isMotorRunning}
                            className="flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-black transition cursor-pointer disabled:opacity-50"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Enviar agora</span>
                          </button>
                        )}

                        {item.canal !== 'instagram' && item.status === 'erro' && (
                          <button
                            type="button"
                            onClick={() => handleAprovarDireto(item.id, true)}
                            disabled={actionLoadingId === item.id || isMotorRunning}
                            className="flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-black transition cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Tentar novamente</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDescartar(item.id)}
                          disabled={actionLoadingId === item.id}
                          className="p-2 rounded-full text-[#9CA3AF] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition cursor-pointer"
                          title="Descartar este envio"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })()}
                </div>

                {/* Confirmação Instagram */}
                {instagramConfirmandoId === item.id && (
                  <div className="p-3.5 rounded-xl bg-[#F97316]/10 border border-[#F97316]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <span className="text-[#FAFAFA] font-medium">
                      DM copiada para a área de transferência e perfil aberto! Já enviou no Instagram?
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInstagramConfirmandoId(null)}
                        className="px-3 py-1.5 rounded-full text-xs font-medium text-[#9CA3AF] hover:text-white bg-[#1A1A1E] border border-white/8 cursor-pointer"
                      >
                        Ainda não
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmarInstagramEnviado(item)}
                        disabled={actionLoadingId === item.id}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-black cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Marcar como concluído</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Prévia do Conteúdo */}
                <div className="p-4 rounded-xl bg-[#0E0E11] border border-white/6 space-y-2">
                  {item.canal !== 'whatsapp' && item.canal !== 'instagram' && (
                    <div className="text-xs">
                      <span className="text-[#52525B] text-[10px] font-medium uppercase tracking-wider block">
                        Assunto
                      </span>
                      <span className="font-semibold text-[#FAFAFA]">{item.assunto}</span>
                    </div>
                  )}
                  <div className="text-xs">
                    <span className="text-[#52525B] text-[10px] font-medium uppercase tracking-wider block mb-1">
                      {item.canal === 'whatsapp'
                        ? 'Mensagem WhatsApp'
                        : item.canal === 'instagram'
                          ? 'DM do Instagram'
                          : 'Corpo'}
                    </span>
                    <p className="text-[#9CA3AF] whitespace-pre-line leading-relaxed text-xs">
                      {item.canal === 'instagram' ? gerarDmInstagram(item) : item.corpo_texto}
                    </p>
                  </div>
                </div>

                {item.erro && (
                  <div className="flex items-start gap-2 text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-xl px-3.5 py-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#EF4444]/80 block">
                        Motivo da trava / erro
                      </span>
                      <span className="break-words block text-[#FAFAFA]/90">{item.erro}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Edição */}
      {itemEditando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="bg-[#141417] border border-white/10 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-white/8 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#FAFAFA]">
                  {itemEditando.canal === 'whatsapp'
                    ? 'Revisar e personalizar WhatsApp'
                    : itemEditando.canal === 'instagram'
                      ? 'Revisar DM do Instagram'
                      : 'Revisar e personalizar E-mail'}
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  {itemEditando.escolaNome} · Toque {itemEditando.passoOrdem}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItemEditando(null)}
                className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-[#1A1A1E] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs flex-1">
              <div>
                <label className="font-medium text-[#9CA3AF] block mb-1.5">
                  {itemEditando.canal === 'whatsapp'
                    ? 'Destinatário (WhatsApp · DDI+DDD+Número)'
                    : itemEditando.canal === 'instagram'
                      ? 'Perfil do Instagram (@handle)'
                      : 'Destinatário (E-mail)'}
                </label>
                <input
                  type={itemEditando.canal === 'email' ? 'email' : 'text'}
                  value={editPara}
                  onChange={(e) => setEditPara(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-white/8 bg-[#1A1A1E] text-[#FAFAFA] focus:outline-hidden focus:border-[#F97316]/60 font-mono text-xs"
                />
              </div>

              {itemEditando.canal === 'email' && (
                <div>
                  <label className="font-medium text-[#9CA3AF] block mb-1.5">
                    Assunto do E-mail
                  </label>
                  <input
                    type="text"
                    value={editAssunto}
                    onChange={(e) => setEditAssunto(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-white/8 bg-[#1A1A1E] text-[#FAFAFA] focus:outline-hidden focus:border-[#F97316]/60 text-xs"
                  />
                </div>
              )}

              <div>
                <label className="font-medium text-[#9CA3AF] block mb-1.5">
                  {itemEditando.canal === 'whatsapp'
                    ? 'Mensagem de WhatsApp'
                    : itemEditando.canal === 'instagram'
                      ? 'Texto da DM'
                      : 'Corpo da Mensagem'}
                </label>
                <textarea
                  rows={10}
                  value={editCorpoTexto}
                  onChange={(e) => setEditCorpoTexto(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-white/8 bg-[#1A1A1E] text-[#FAFAFA] focus:outline-hidden focus:border-[#F97316]/60 leading-relaxed text-xs resize-y"
                />
              </div>
            </div>

            <div className="p-4 border-t border-white/8 bg-[#0E0E11]/60 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setItemEditando(null)}
                className="px-4 py-1.5 rounded-full text-xs font-medium text-[#9CA3AF] hover:text-white bg-[#1A1A1E] border border-white/8 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarEAprovar}
                disabled={actionLoadingId === itemEditando.id}
                className="flex items-center gap-1.5 px-5 py-1.5 rounded-full text-xs font-semibold bg-[#F97316] hover:bg-[#EA580C] text-black shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Salvar e aprovar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
