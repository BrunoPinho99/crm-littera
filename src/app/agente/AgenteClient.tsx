'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Bot,
  Play,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  DollarSign,
  Calendar,
  Database,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { AgenteExecucao, LoteDiario } from '@/types/database';
import {
  getHistoricoExecucoesAction,
  getLoteHojeAction,
  getLastAgentExecution,
} from '@/actions/leads';
import { getAgentLiveStatusAction } from '@/actions/dashboard';
import { getStatusHorariosAgente, isExecucaoAtivaAgora } from '@/lib/agente/horario';
import RodarAgenteModal from '@/components/RodarAgenteModal';

interface AgenteClientProps {
  initialHistorico: AgenteExecucao[];
  initialLoteHoje: LoteDiario | null;
  initialUltimaExecucao: AgenteExecucao | null;
  initialAutonomiaDias: number;
  initialEscolasDisponiveis: number;
}

function formatSaoPaulo(dateString?: string | null): string {
  if (!dateString) return '—';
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

export default function AgenteClient({
  initialHistorico,
  initialLoteHoje,
  initialUltimaExecucao,
  initialAutonomiaDias,
  initialEscolasDisponiveis,
}: AgenteClientProps) {
  const [historico, setHistorico] = useState<AgenteExecucao[]>(initialHistorico);
  const [loteHoje, setLoteHoje] = useState<LoteDiario | null>(initialLoteHoje);
  const [ultimaExecucao, setUltimaExecucao] = useState<AgenteExecucao | null>(
    initialUltimaExecucao
  );
  const [autonomiaDias, setAutonomiaDias] = useState<number>(initialAutonomiaDias);
  const [escolasDisponiveis, setEscolasDisponiveis] = useState<number>(
    initialEscolasDisponiveis
  );
  const [agora, setAgora] = useState<Date>(() => new Date());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const atualizarDados = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [novoHist, novoLote, novaExec, live] = await Promise.all([
        getHistoricoExecucoesAction(50),
        getLoteHojeAction(),
        getLastAgentExecution(),
        getAgentLiveStatusAction(),
      ]);
      setHistorico(novoHist);
      setLoteHoje(novoLote);
      setUltimaExecucao(novaExec);
      setAutonomiaDias(live.autonomiaDias);
      setEscolasDisponiveis(live.escolasDisponiveis);
    } catch (err) {
      console.error('Erro ao atualizar dados do agente:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Atualiza relógio de Brasília a cada 30s para ligar/desligar indicadores em tempo real
  useEffect(() => {
    const timer = setInterval(() => setAgora(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const execucaoAtivaAgora = useMemo(
    () =>
      isExecucaoAtivaAgora(ultimaExecucao, agora) ||
      historico.some((h) => isExecucaoAtivaAgora(h, agora)),
    [historico, ultimaExecucao, agora]
  );

  // Polling automático a cada 15s enquanto houver execução ativa
  useEffect(() => {
    if (!execucaoAtivaAgora) return;
    const interval = setInterval(() => {
      atualizarDados();
    }, 15000);
    return () => clearInterval(interval);
  }, [execucaoAtivaAgora, atualizarDados]);

  const scheduleStatus = useMemo(
    () => getStatusHorariosAgente(agora, execucaoAtivaAgora),
    [agora, execucaoAtivaAgora]
  );

  const diasRestantes =
    typeof ultimaExecucao?.detalhes?.dias_restantes === 'number'
      ? ultimaExecucao.detalhes.dias_restantes
      : autonomiaDias;
  const isBaseAcabando = diasRestantes < 5;

  return (
    <div className="space-y-6">
      {/* CABEÇALHO NO PADRÃO BDR FLOW DESIGN SYSTEM */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight">
              Agente SDR Diário
            </h1>

            {/* Pílula fixa: Verde quando trabalhando, apagado quando inativo */}
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap transition-colors ${
                scheduleStatus.trabalhandoAgora
                  ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/25'
                  : 'bg-[#1A1A1E] text-[#9CA3AF] border-white/8'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  scheduleStatus.trabalhandoAgora
                    ? 'bg-[#10B981] animate-pulse'
                    : 'bg-[#52525B]'
                }`}
              />
              <span>
                {scheduleStatus.trabalhandoAgora ? 'Trabalhando agora' : 'Inativo agora'}
              </span>
            </span>
          </div>

          <p className="text-xs text-[#9CA3AF]">
            Qualificação diária de escolas reais, descoberta de decisores e janelas automáticas de disparo.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => atualizarDados()}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1A1A1E] hover:bg-white/10 text-xs font-medium text-[#FAFAFA] border border-white/8 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#9CA3AF] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-semibold shadow-xs transition cursor-pointer active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Rodar agente agora</span>
          </button>
        </div>
      </div>

      {/* ALERTA DE BASE ACABANDO */}
      {isBaseAcabando && (
        <div className="p-4 rounded-2xl bg-[#141417] border border-[#F97316]/30 flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#F97316]/10 border border-[#F97316]/25 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4 text-[#F97316]" />
          </div>
          <div className="space-y-1 text-xs">
            <h4 className="font-semibold text-[#FAFAFA]">Base de prospecção abaixo de 5 dias</h4>
            <p className="text-[#9CA3AF]">
              Restam <span className="font-mono tabular-nums text-[#FAFAFA]">{escolasDisponiveis}</span> escolas
              ainda não entregues (~<span className="font-mono tabular-nums text-[#FAFAFA]">{diasRestantes}</span> dias).
              Amplie as regiões em <code className="text-[#FAFAFA]">scripts/config/regioes.json</code> para importar mais colégios.
            </p>
          </div>
        </div>
      )}

      {/* PAINEL DE HORÁRIOS DE TRABALHO (VERDE = TRABALHANDO / APAGADO = INATIVO) */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-[#FAFAFA]">Horários de operação</h2>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5 truncate">
              {scheduleStatus.resumoLabel} · {scheduleStatus.proximoTurnoLabel}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1A1A1E] border border-white/8 text-[11px] text-[#9CA3AF] self-start sm:self-auto whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-[#9CA3AF]" />
            <span>{scheduleStatus.diaSemanaLabel}</span>
            <span className="font-mono tabular-nums text-[#FAFAFA]">
              {scheduleStatus.horaAtualSP} BRT
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {scheduleStatus.janelas.map((janela) => (
            <div
              key={janela.id}
              className={`rounded-xl p-4 border transition-colors ${
                janela.ativa
                  ? 'bg-[#10B981]/[0.06] border-[#10B981]/30'
                  : 'bg-[#1A1A1E]/70 border-white/8'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#FAFAFA]">{janela.titulo}</span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border whitespace-nowrap ${
                    janela.ativa
                      ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                      : 'bg-[#141417] text-[#52525B] border-white/6'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      janela.ativa ? 'bg-[#10B981] animate-pulse' : 'bg-[#52525B]'
                    }`}
                  />
                  <span>{janela.ativa ? 'Trabalhando' : 'Inativo'}</span>
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span
                  className={`text-lg font-semibold font-mono tabular-nums ${
                    janela.ativa ? 'text-[#10B981]' : 'text-[#FAFAFA]'
                  }`}
                >
                  {janela.horario}
                </span>
                <span className="text-[11px] text-[#9CA3AF]">{janela.dias}</span>
              </div>

              <p className="mt-1.5 text-[11px] text-[#9CA3AF] leading-relaxed">
                {janela.descricao}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* 4 CARTÕES DE MÉTRICAS REAIS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Lote de hoje</span>
            <Calendar className="w-4 h-4 text-[#52525B]" />
          </div>
          <div className="text-[24px] font-bold font-mono tabular-nums text-[#FAFAFA] tracking-tight">
            {loteHoje ? `${loteHoje.quantidade} de 20` : '0 de 20'}
          </div>
          <div className="text-[11px] text-[#9CA3AF]">
            {loteHoje?.motivo_incompleto ? (
              <span className="text-[#F97316]">Incompleto: {loteHoje.motivo_incompleto}</span>
            ) : loteHoje?.quantidade === 20 ? (
              <span className="text-[#10B981]">Meta diária entregue</span>
            ) : (
              <span>Nenhum lote entregue hoje</span>
            )}
          </div>
        </div>

        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Status do robô</span>
            <Bot className="w-4 h-4 text-[#52525B]" />
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                execucaoAtivaAgora ? 'bg-[#10B981] animate-pulse' : 'bg-[#52525B]'
              }`}
            />
            <span
              className={`text-[20px] font-semibold tracking-tight ${
                execucaoAtivaAgora ? 'text-[#10B981]' : 'text-[#FAFAFA]'
              }`}
            >
              {execucaoAtivaAgora
                ? 'Trabalhando'
                : ultimaExecucao?.status === 'erro'
                  ? 'Falha última'
                  : 'Inativo'}
            </span>
          </div>
          <p className="text-[11px] text-[#9CA3AF] truncate">
            {execucaoAtivaAgora
              ? `Fase: ${ultimaExecucao?.etapa_atual || 'Processando'}`
              : `Última: ${formatSaoPaulo(ultimaExecucao?.finalizado_em || ultimaExecucao?.iniciado_em)}`}
          </p>
        </div>

        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Custo última execução</span>
            <DollarSign className="w-4 h-4 text-[#52525B]" />
          </div>
          <div className="text-[24px] font-bold font-mono tabular-nums text-[#FAFAFA] tracking-tight">
            ${Number(ultimaExecucao?.custo_total_usd || 0).toFixed(4)}
          </div>
          <p className="text-[11px] text-[#9CA3AF]">
            Teto diário: <span className="font-mono tabular-nums text-[#FAFAFA]">$5.00 USD</span>
          </p>
        </div>

        <div className="bg-[#141417] border border-white/8 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Autonomia da base</span>
            <Database className="w-4 h-4 text-[#52525B]" />
          </div>
          <div className="text-[24px] font-bold font-mono tabular-nums text-[#FAFAFA] tracking-tight">
            ~{diasRestantes} dias
          </div>
          <p className="text-[11px] text-[#9CA3AF]">
            <span className="font-mono tabular-nums text-[#FAFAFA]">{escolasDisponiveis}</span>{' '}
            escolas disponíveis
          </p>
        </div>
      </div>

      {/* HISTÓRICO DE EXECUÇÕES */}
      <div className="bg-[#141417] border border-white/8 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-[#FAFAFA]">Histórico de execuções</h2>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5">
              Registro real das execuções do agente minerador e enriquecedor
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#9CA3AF]">
            {historico.length} execuções
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/8 text-[11px] font-medium text-[#9CA3AF] bg-[#0E0E11]/60">
                <th className="py-3 px-5 font-medium">Início e fim</th>
                <th className="py-3 px-4 font-medium">Gatilho</th>
                <th className="py-3 px-4 font-medium">Status e etapa</th>
                <th className="py-3 px-4 font-medium text-center">Leads</th>
                <th className="py-3 px-4 font-medium text-right">Custo</th>
                <th className="py-3 px-5 font-medium">Resumo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {historico.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-[#9CA3AF]">
                    Nenhuma execução do robô registrada ainda.
                  </td>
                </tr>
              ) : (
                historico.map((exec) => {
                  const isRodando = isExecucaoAtivaAgora(exec, agora);
                  const isSucesso = exec.status === 'sucesso';
                  const isErro = exec.status === 'erro' || (exec.status === 'rodando' && !isRodando);

                  return (
                    <tr key={exec.id} className="hover:bg-[#1A1A1E]/50 transition-colors">
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-xs text-[#FAFAFA]">
                          {formatSaoPaulo(exec.iniciado_em)}
                        </div>
                        <div className="font-mono tabular-nums text-[11px] text-[#52525B] mt-0.5">
                          {exec.finalizado_em ? formatSaoPaulo(exec.finalizado_em) : 'Em andamento'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#1A1A1E] text-[#9CA3AF] border border-white/8">
                          {exec.gatilho || 'manual'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isRodando && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Trabalhando
                            </span>
                          )}
                          {isSucesso && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
                              <CheckCircle2 className="w-3 h-3" />
                              Sucesso
                            </span>
                          )}
                          {isErro && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#EF4444]/10 text-[#EF4444] border border-[#EF4444]/20">
                              <AlertCircle className="w-3 h-3" />
                              {exec.status === 'rodando' ? 'Expirado' : 'Erro'}
                            </span>
                          )}
                        </div>
                        {exec.etapa_atual && (
                          <div className="text-[11px] text-[#52525B] mt-1 truncate max-w-[200px]">
                            {exec.etapa_atual}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-center whitespace-nowrap font-mono tabular-nums text-xs text-[#FAFAFA]">
                        {exec.leads_inseridos}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums text-xs text-[#9CA3AF]">
                        ${Number(exec.custo_total_usd || 0).toFixed(4)}
                      </td>

                      <td className="py-3.5 px-5 max-w-md">
                        <p
                          className="text-xs text-[#9CA3AF] truncate"
                          title={exec.mensagem || ''}
                        >
                          {exec.mensagem || '—'}
                        </p>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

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
