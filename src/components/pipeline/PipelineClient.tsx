'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Kanban,
  List,
  Play,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CheckCheck,
  X,
  Mail,
  MessageCircle,
  Copy,
  Check,
  ExternalLink,
  Users,
  Ban,
  RotateCcw,
  AtSign,
} from 'lucide-react';
import {
  buildInstagramProfileUrl,
  extrairHandleInstagramLimpo,
  gerarMensagemDmInstagram,
} from '@/lib/instagram';
import { SchoolSegment, SchoolStatus, SchoolWithRelations } from '@/types/prospeccao';
import { PipelineCadenceOption, updatePipelineSchoolStageAction } from '@/actions/pipeline';
import PipelineKanban from './PipelineKanban';
import PipelineList from './PipelineList';
import {
  PIPELINE_COLUMNS,
  formatSegmentLabel,
  getStatusMeta,
  isSchoolAlreadyContacted,
  buildWhatsAppHref,
} from './pipeline-utils';

interface PipelineClientProps {
  initialSchools: SchoolWithRelations[];
  initialCadences?: PipelineCadenceOption[];
  initialPendingStockCount?: number;
  initialSource: 'supabase' | 'mock';
}

type ContactStatusFilter = 'ativas' | 'nao_contatadas' | 'ja_contatadas' | 'descartadas';

export default function PipelineClient({
  initialSchools,
  initialCadences = [],
  initialPendingStockCount = 0,
  initialSource,
}: PipelineClientProps) {
  const cadences = useMemo(
    () =>
      initialCadences.length > 0
        ? initialCadences
        : [{ id: 'padrao', name: 'Sequência Padrão Littera' }],
    [initialCadences]
  );
  const [schools, setSchools] = useState<SchoolWithRelations[]>(initialSchools);
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'todos' | SchoolSegment>('todos');
  const [contactFilter, setContactFilter] = useState<ContactStatusFilter>('ativas');
  const [highFitOnly, setHighFitOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedCadenceId, setSelectedCadenceId] = useState<string>(cadences[0].id);
  const [activeSchoolId, setActiveSchoolId] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastErro, setToastErro] = useState(false);
  const [toastHref, setToastHref] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const showToast = (message: string, erro = false, href: string | null = null) => {
    setToast(message);
    setToastErro(erro);
    setToastHref(href);
    setTimeout(() => setToast(null), erro ? 7000 : href ? 5000 : 2800);
  };

  const counts = useMemo(() => {
    const active = schools.filter((s) => s.status !== 'descartada');
    const neverContacted = active.filter((s) => s.status === 'minerada');
    const alreadyContacted = active.filter((s) => isSchoolAlreadyContacted(s.status));
    const discarded = schools.filter((s) => s.status === 'descartada');
    return {
      active: active.length,
      neverContacted: neverContacted.length,
      alreadyContacted: alreadyContacted.length,
      discarded: discarded.length,
    };
  }, [schools]);

  const filteredSchools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schools.filter((school) => {
      if (contactFilter === 'ativas' && school.status === 'descartada') return false;
      if (contactFilter === 'nao_contatadas' && school.status !== 'minerada') return false;
      if (contactFilter === 'ja_contatadas' && !isSchoolAlreadyContacted(school.status)) {
        return false;
      }
      if (contactFilter === 'descartadas' && school.status !== 'descartada') return false;

      if (segmentFilter !== 'todos' && school.segment !== segmentFilter) return false;
      if (highFitOnly && school.fit_score <= 80) return false;
      if (!q) return true;

      const matchSchool =
        school.name.toLowerCase().includes(q) ||
        school.city.toLowerCase().includes(q) ||
        school.state.toLowerCase().includes(q);
      const matchDecisionMakers = school.decision_makers.some(
        (dm) =>
          dm.full_name.toLowerCase().includes(q) ||
          dm.role.toLowerCase().includes(q) ||
          (dm.email || '').toLowerCase().includes(q)
      );
      return matchSchool || matchDecisionMakers;
    });
  }, [schools, searchQuery, segmentFilter, contactFilter, highFitOnly]);

  const activeSchool = useMemo(
    () => schools.find((s) => s.id === activeSchoolId) || null,
    [schools, activeSchoolId]
  );

  const selectedMineradaIds = useMemo(
    () =>
      selectedIds.filter((id) => {
        const s = schools.find((item) => item.id === id);
        return s?.status === 'minerada';
      }),
    [selectedIds, schools]
  );

  const handleToggleSelect = (schoolId: string) => {
    setSelectedIds((prev) =>
      prev.includes(schoolId) ? prev.filter((id) => id !== schoolId) : [...prev, schoolId]
    );
  };

  const handleToggleSelectAllMineradas = () => {
    const mineradaIds = filteredSchools
      .filter((s) => s.status === 'minerada')
      .map((s) => s.id);
    const allSelected =
      mineradaIds.length > 0 && mineradaIds.every((id) => selectedIds.includes(id));

    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !mineradaIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...mineradaIds])));
    }
  };

  const handleStartProspectingForIds = async (requestedIds: string[]) => {
    if (requestedIds.length === 0 || isStarting) return;
    setIsStarting(true);
    try {
      const cadence = cadences.find((c) => c.id === selectedCadenceId) || cadences[0];
      showToast(
        requestedIds.length === 1 ? 'Iniciando sequência…' : `Iniciando sequência para ${requestedIds.length} escolas…`
      );

      // Primeiro inscreve de verdade; só depois atualiza a tela com o que deu certo
      const resultado = await updatePipelineSchoolStageAction({
        schoolIds: requestedIds,
        newStatus: 'na_cadencia',
        oldStatus: 'minerada',
        cadenceId: cadence.id,
        stepLabel: 'Na fila do 1º toque',
      });
      const falhas = new Set(resultado.failedIds || []);
      const ids = requestedIds.filter((id) => !falhas.has(id));
      const nowIso = new Date().toISOString();

      setSchools((prev) =>
        prev.map((school) => {
          if (!ids.includes(school.id)) return school;
          const primary =
            school.decision_makers.find((d) => d.is_primary) || school.decision_makers[0];
          const firstMsg = primary
            ? [
                {
                  id: `msg-${Date.now()}-${school.id}`,
                  school_id: school.id,
                  decision_maker_id: primary.id,
                  channel: (primary.email ? 'email' : 'whatsapp') as 'email' | 'whatsapp',
                  direction: 'outbound' as const,
                  sender_type: 'agent' as const,
                  subject: primary.email
                    ? `Correção de redações ENEM na ${school.name}`
                    : null,
                  body: `Escola inscrita na cadência "${cadence.name}" para ${primary.full_name}.`,
                  delivery_status: 'sent' as const,
                  opened_count: 0,
                  created_at: nowIso,
                },
              ]
            : [];

          return {
            ...school,
            status: 'na_cadencia',
            cadence_id: cadence.id,
            current_step_label: 'Na fila do 1º toque',
            last_activity_at: nowIso,
            messages: [...school.messages, ...firstMsg],
          };
        })
      );

      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));

      if (falhas.size === 0) {
        showToast(
          ids.length === 1
            ? `Sequência iniciada (${cadence.name}). Revise o 1º toque na Fila.`
            : `Sequência iniciada para ${ids.length} escolas. Os toques estão na Fila.`,
          false,
          '/fila'
        );
      } else {
        const motivo = resultado.errors?.[0] || resultado.error || 'motivo desconhecido';
        showToast(
          `${ids.length} iniciada(s), ${falhas.size} não iniciada(s): ${motivo}`,
          true
        );
      }
    } finally {
      setIsStarting(false);
    }
  };

  const handleMarkContactedForIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    const nowIso = new Date().toISOString();

    setSchools((prev) =>
      prev.map((school) =>
        ids.includes(school.id)
          ? {
              ...school,
              status: 'contato_enviado',
              current_step_label: 'Contato manual já enviado',
              last_activity_at: nowIso,
            }
          : school
      )
    );

    setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    showToast(
      ids.length === 1
        ? 'Marcada como "Contato Manual" — não será repetida!'
        : `${ids.length} escolas marcadas como "Contato Manual".`
    );

    await updatePipelineSchoolStageAction({
      schoolIds: ids,
      newStatus: 'contato_enviado',
      stepLabel: 'Contato manual enviado',
    });
  };

  const handleMoveStage = async (schoolId: string, targetStatus: SchoolStatus) => {
    const existing = schools.find((s) => s.id === schoolId);
    if (!existing || existing.status === targetStatus) return;

    const nowIso = new Date().toISOString();
    const stepLabels: Record<SchoolStatus, string> = {
      minerada: 'Nunca contatada',
      na_cadencia: 'Em cadência ativa',
      contato_enviado: 'Contato manual enviado',
      respondeu: 'Em negociação com decisor',
      reuniao_agendada: 'Reunião confirmada',
      descartada: 'Disse Não · Removida da fila',
    };

    setSchools((prev) =>
      prev.map((s) =>
        s.id === schoolId
          ? {
              ...s,
              status: targetStatus,
              current_step_label: stepLabels[targetStatus],
              last_activity_at: nowIso,
            }
          : s
      )
    );

    setSelectedIds((prev) => prev.filter((id) => id !== schoolId));

    if (targetStatus === 'contato_enviado') {
      showToast(`${existing.name} movida para Contato Manual.`);
    } else if (targetStatus === 'descartada') {
      showToast(`${existing.name} marcada como "Disse Não" e removida da fila.`);
    } else if (targetStatus === 'minerada' && existing.status === 'descartada') {
      showToast(`${existing.name} reativada para Mineradas.`);
    }

    const resultado = await updatePipelineSchoolStageAction({
      schoolIds: [schoolId],
      newStatus: targetStatus,
      oldStatus: existing.status,
      stepLabel: stepLabels[targetStatus],
    });

    if (!resultado.success) {
      // Desfaz a mudança otimista: o banco não aceitou
      setSchools((prev) => prev.map((s) => (s.id === schoolId ? existing : s)));
      showToast(
        `Não foi possível mover ${existing.name}: ${resultado.errors?.[0] || resultado.error || 'erro desconhecido'}`,
        true
      );
    }
  };

  const handleCopy = (value: string, label: string) => {
    navigator.clipboard.writeText(value);
    setCopiedField(value);
    showToast(`${label} copiado!`);
    setTimeout(() => setCopiedField(null), 1800);
  };

  return (
    <div className="p-4 md:p-6 max-w-[1640px] w-full mx-auto space-y-5 relative">
      {/* Toast no padrão Preto e Laranja */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#141417] text-[#FAFAFA] text-xs font-medium shadow-2xl max-w-[92vw] border ${
            toastErro ? 'border-[#F97316]/50' : 'border-emerald-500/40'
          }`}
        >
          {toastErro ? (
            <AlertCircle className="w-4 h-4 text-[#F97316] shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
          )}
          <span className="leading-snug">{toast}</span>
          {toastHref && (
            <Link
              href={toastHref}
              className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F97316] hover:bg-[#EA580C] text-black text-[11px] font-semibold whitespace-nowrap transition"
            >
              <span>Abrir Fila</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded-lg text-zinc-400 hover:text-white transition cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* BARRA SUPERIOR DE CONTROLE */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono tracking-widest uppercase text-zinc-500">
                OPERAÇÃO OUTBOUND · LITTERA
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                  initialSource === 'supabase'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                }`}
              >
                {initialSource === 'supabase' ? 'Supabase ativo' : 'Base operacional'}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
              <h1 className="text-[20px] font-semibold text-[#FAFAFA] tracking-tight">
                Escolas &amp; Pipeline
              </h1>
              <span className="text-xs font-mono text-zinc-400">
                {counts.active} entregues · {counts.alreadyContacted} já contatadas · {initialPendingStockCount} no estoque do agente
              </span>
            </div>
          </div>

          {/* Seletor de Visualização + Ações em Lote */}
          <div className="flex flex-wrap items-center gap-2.5">
            {selectedMineradaIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleMarkContactedForIds(selectedMineradaIds)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/35 text-xs font-medium transition cursor-pointer active:scale-95"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>
                    Contato manual ({selectedMineradaIds.length})
                  </span>
                </button>

                <select
                  aria-label="Selecionar cadência para disparo"
                  value={selectedCadenceId}
                  onChange={(e) => setSelectedCadenceId(e.target.value)}
                  className="bg-[#111113] text-zinc-200 text-xs px-3 py-1.5 rounded-full border border-zinc-800/80 focus:outline-hidden cursor-pointer"
                >
                  {cadences.map((cad) => (
                    <option key={cad.id} value={cad.id} className="bg-[#111113]">
                      {cad.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => handleStartProspectingForIds(selectedMineradaIds)}
                  disabled={isStarting}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#F97316] hover:bg-[#EA580C] text-black text-xs font-semibold shadow-sm transition cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isStarting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>
                    {isStarting
                      ? 'Iniciando...'
                      : `Iniciar Prospecção (${selectedMineradaIds.length})`}
                  </span>
                </button>
              </div>
            )}

            {/* Segmented Control Kanban | Lista */}
            <div className="inline-flex items-center p-1 rounded-full bg-[#111113] border border-zinc-800/80">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                  viewMode === 'kanban'
                    ? 'bg-white text-black font-semibold shadow-xs'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                <span>Kanban</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white text-black font-semibold shadow-xs'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Lista</span>
              </button>
            </div>
          </div>
        </div>

        {/* Barra de Busca + Filtros (incluindo Filtro de Já Contatadas) */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 bg-[#0B0B0C] border border-zinc-800/80 rounded-2xl p-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar escola, cidade, decisor ou cargo..."
              className="w-full bg-[#111113] text-xs text-[#FAFAFA] placeholder:text-zinc-500 pl-8 pr-3 py-2 rounded-xl border border-zinc-800/80 focus:outline-hidden focus:border-zinc-600 transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filtro de Rastreio de Contatos (Não repetir!) */}
            <div className="inline-flex items-center gap-1 bg-[#111113] p-1 rounded-xl border border-zinc-800/80">
              <button
                type="button"
                onClick={() => setContactFilter('ativas')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                  contactFilter === 'ativas'
                    ? 'bg-white text-black font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Ativas ({counts.active})
              </button>
              <button
                type="button"
                onClick={() => setContactFilter('nao_contatadas')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                  contactFilter === 'nao_contatadas'
                    ? 'bg-white text-black font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Nunca contatadas ({counts.neverContacted})
              </button>
              <button
                type="button"
                onClick={() => setContactFilter('ja_contatadas')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                  contactFilter === 'ja_contatadas'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35 font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Já contatadas ({counts.alreadyContacted})
              </button>
              <button
                type="button"
                onClick={() => {
                  setContactFilter('descartadas');
                  setViewMode('list');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                  contactFilter === 'descartadas'
                    ? 'bg-red-500/20 text-red-300 border border-red-500/35 font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Disse Não ({counts.discarded})
              </button>
            </div>

            {/* Filtro por Segmento */}
            <div className="inline-flex items-center gap-1 bg-[#111113] p-1 rounded-xl border border-zinc-800/80">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'ensino_medio', label: 'Ensino Médio' },
                  { id: 'cursinho', label: 'Cursinho' },
                ] as const
              ).map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setSegmentFilter(seg.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                    segmentFilter === seg.id
                      ? 'bg-white text-black font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            {/* Filtro Fit Score > 80 */}
            <button
              type="button"
              onClick={() => setHighFitOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-medium border transition cursor-pointer whitespace-nowrap ${
                highFitOnly
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                  : 'bg-[#111113] text-zinc-400 border-zinc-800/80 hover:text-white'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Fit Score &gt; 80</span>
            </button>
          </div>
        </div>
      </div>

      {/* CONTEÚDO PRINCIPAL: KANBAN OU LISTA */}
      {viewMode === 'kanban' && contactFilter !== 'descartadas' ? (
        <PipelineKanban
          schools={filteredSchools}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onStartProspecting={(school) => handleStartProspectingForIds([school.id])}
          onMarkContacted={(school) => handleMarkContactedForIds([school.id])}
          onDiscardSchool={(school) => handleMoveStage(school.id, 'descartada')}
          onMoveStage={handleMoveStage}
          onSelectSchool={(school) => setActiveSchoolId(school.id)}
          onCopyContact={handleCopy}
        />
      ) : (
        <PipelineList
          schools={filteredSchools}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onToggleSelectAllMineradas={handleToggleSelectAllMineradas}
          onStartProspecting={(school) => handleStartProspectingForIds([school.id])}
          onMarkContacted={(school) => handleMarkContactedForIds([school.id])}
          onDiscardSchool={(school) => handleMoveStage(school.id, 'descartada')}
          onReactivateSchool={(school) => handleMoveStage(school.id, 'minerada')}
          onMoveStage={handleMoveStage}
          onSelectSchool={(school) => setActiveSchoolId(school.id)}
          onCopyContact={handleCopy}
        />
      )}

      {/* PAINEL RÁPIDO DE DECISORES VINCULADOS + MUDANÇA DE STATUS */}
      {activeSchool && (
        <div
          onClick={() => setActiveSchoolId(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl h-full bg-[#0B0B0C] border-l border-zinc-800/80 flex flex-col shadow-2xl"
          >
            <div className="p-5 border-b border-zinc-800/80 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    aria-label="Alterar estágio da escola"
                    value={activeSchool.status}
                    onChange={(e) =>
                      handleMoveStage(activeSchool.id, e.target.value as SchoolStatus)
                    }
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border bg-[#09090B] focus:outline-hidden cursor-pointer ${
                      getStatusMeta(activeSchool.status).badgeStyle
                    }`}
                  >
                    {PIPELINE_COLUMNS.map((col) => (
                      <option key={col.id} value={col.id} className="bg-[#111113] text-white">
                        {col.title}
                      </option>
                    ))}
                    <option value="descartada" className="bg-[#111113] text-red-400">
                      Disse Não / Descartada
                    </option>
                  </select>

                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-zinc-900 border border-zinc-800 text-zinc-300">
                    {activeSchool.fit_score} pts
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    {formatSegmentLabel(activeSchool.segment)}
                  </span>
                </div>
                <h2 className="text-base font-semibold text-[#FAFAFA] mt-2">
                  {activeSchool.name}
                </h2>
                <div className="flex items-center flex-wrap gap-3 text-xs text-zinc-400 mt-1">
                  <span>
                    {activeSchool.city}/{activeSchool.state} ·{' '}
                    {activeSchool.estimated_students} alunos
                  </span>
                  {activeSchool.website && (
                    <a
                      href={
                        activeSchool.website.startsWith('http')
                          ? activeSchool.website
                          : `https://${activeSchool.website}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-zinc-300 hover:text-white underline underline-offset-2"
                    >
                      <span>Site</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {(() => {
                    const igUrl = buildInstagramProfileUrl(activeSchool.instagram);
                    const igHandle = extrairHandleInstagramLimpo(activeSchool.instagram);
                    if (!igUrl) return null;
                    const primaryDm =
                      activeSchool.decision_makers.find((dm) => dm.is_primary) ||
                      activeSchool.decision_makers[0] ||
                      null;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          const dm = gerarMensagemDmInstagram({
                            nomeEscola: activeSchool.name,
                            cidade: activeSchool.city,
                            decisorNome: primaryDm?.full_name || null,
                            cargoDecisor: primaryDm?.role || null,
                            gancho: activeSchool.pain_point_summary || null,
                          });
                          handleCopy(dm, `DM do Instagram (${igHandle ? `@${igHandle}` : 'perfil'})`);
                          if (typeof window !== 'undefined') {
                            window.open(igUrl, '_blank', 'noopener,noreferrer');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F97316]/15 hover:bg-[#F97316]/25 text-[#F97316] border border-[#F97316]/35 text-[11px] font-semibold cursor-pointer"
                      >
                        <AtSign className="w-3 h-3" />
                        <span>Copiar DM e abrir Instagram</span>
                      </button>
                    );
                  })()}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveSchoolId(null)}
                className="p-1.5 rounded-lg bg-[#111113] border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Fechar painel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              <div className="p-3.5 rounded-xl bg-[#111113] border border-zinc-800/80 space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Resumo de Inteligência do Agente
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {activeSchool.pain_point_summary}
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#FAFAFA] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#F97316]" />
                    <span>
                      Decisores Vinculados ({activeSchool.decision_makers.length})
                    </span>
                  </h3>
                </div>

                {activeSchool.decision_makers.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#111113] border border-zinc-800/80 text-xs text-zinc-500">
                    Nenhum decisor vinculado a esta escola.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeSchool.decision_makers.map((dm) => (
                      <div
                        key={dm.id}
                        className="p-3.5 rounded-xl bg-[#111113] border border-zinc-800/80 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-[#FAFAFA]">
                                {dm.full_name}
                              </span>
                              {dm.is_primary && (
                                <span className="px-1.5 py-0.5 rounded bg-white text-black text-[9px] font-mono font-semibold uppercase">
                                  Principal
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-zinc-400 block mt-0.5">
                              {dm.role}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#09090B] border border-zinc-800/80">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Mail className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              <span className="truncate text-zinc-300">
                                {dm.email || 'Sem e-mail'}
                              </span>
                            </div>
                            {dm.email && (
                              <button
                                type="button"
                                onClick={() => handleCopy(dm.email!, 'E-mail')}
                                className="text-zinc-500 hover:text-white cursor-pointer shrink-0"
                                title="Copiar e-mail"
                              >
                                {copiedField === dm.email ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#09090B] border border-zinc-800/80">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <MessageCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              {dm.whatsapp ? (
                                <a
                                  href={buildWhatsAppHref(dm.whatsapp)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="truncate text-emerald-300 hover:underline"
                                >
                                  {dm.whatsapp}
                                </a>
                              ) : (
                                <span className="truncate text-zinc-500">
                                  Sem WhatsApp
                                </span>
                              )}
                            </div>
                            {dm.whatsapp && (
                              <button
                                type="button"
                                onClick={() => handleCopy(dm.whatsapp!, 'WhatsApp')}
                                className="text-zinc-500 hover:text-white cursor-pointer shrink-0"
                                title="Copiar WhatsApp"
                              >
                                {copiedField === dm.whatsapp ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-zinc-800/80 bg-[#0B0B0C] flex flex-wrap items-center justify-between gap-2">
              {activeSchool.status === 'descartada' ? (
                <button
                  type="button"
                  onClick={() => {
                    handleMoveStage(activeSchool.id, 'minerada');
                    setActiveSchoolId(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold cursor-pointer ml-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reativar Escola</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      handleMoveStage(activeSchool.id, 'descartada');
                      setActiveSchoolId(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 text-xs font-medium cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Disse Não</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {activeSchool.status !== 'contato_enviado' && (
                      <button
                        type="button"
                        onClick={() => {
                          handleMarkContactedForIds([activeSchool.id]);
                          setActiveSchoolId(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/35 text-xs font-medium cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Contato manual</span>
                      </button>
                    )}

                    {activeSchool.status === 'minerada' && (
                      <button
                        type="button"
                        onClick={() => {
                          handleStartProspectingForIds([activeSchool.id]);
                          setActiveSchoolId(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Iniciar Prospecção</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
