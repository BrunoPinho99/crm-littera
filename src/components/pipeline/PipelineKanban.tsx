'use client';

import React, { useState } from 'react';
import {
  Check,
  CheckCheck,
  Mail,
  MessageCircle,
  Play,
  MapPin,
  Users,
  GripVertical,
  ChevronDown,
  ChevronUp,
  Ban,
  AtSign,
  Copy,
} from 'lucide-react';
import {
  buildInstagramProfileUrl,
  extrairHandleInstagramLimpo,
  gerarMensagemDmInstagram,
} from '@/lib/instagram';
import { SchoolStatus, SchoolWithRelations } from '@/types/prospeccao';
import {
  PIPELINE_COLUMNS,
  formatSegmentLabel,
  getPrimaryDecisionMaker,
  getSchoolChannelSummary,
  formatRelativeTime,
  getContactTrackingBadgeMeta,
  buildWhatsAppHref,
} from './pipeline-utils';

interface PipelineKanbanProps {
  schools: SchoolWithRelations[];
  selectedIds: string[];
  onToggleSelect: (schoolId: string) => void;
  onStartProspecting: (school: SchoolWithRelations) => void;
  onMarkContacted: (school: SchoolWithRelations) => void;
  onDiscardSchool: (school: SchoolWithRelations) => void;
  onMoveStage: (schoolId: string, targetStatus: SchoolStatus) => void;
  onSelectSchool: (school: SchoolWithRelations) => void;
  onCopyContact: (value: string, label: string) => void;
}

export default function PipelineKanban({
  schools,
  selectedIds,
  onToggleSelect,
  onStartProspecting,
  onMarkContacted,
  onDiscardSchool,
  onMoveStage,
  onSelectSchool,
  onCopyContact,
}: PipelineKanbanProps) {
  const [draggedSchoolId, setDraggedSchoolId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<SchoolStatus | null>(null);
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});

  const toggleExpandDecisionMakers = (e: React.MouseEvent, schoolId: string) => {
    e.stopPropagation();
    setExpandedCardIds((prev) => ({ ...prev, [schoolId]: !prev[schoolId] }));
  };

  return (
    <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory lg:snap-none">
      {PIPELINE_COLUMNS.map((col) => {
        const columnSchools = schools.filter((s) => s.status === col.id);
        const isDropTarget = dragOverColumn === col.id;

        return (
          <section
            key={col.id}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragOverColumn !== col.id) setDragOverColumn(col.id);
            }}
            onDragLeave={() => {
              if (dragOverColumn === col.id) setDragOverColumn(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const droppedId = e.dataTransfer.getData('text/plain') || draggedSchoolId;
              setDragOverColumn(null);
              setDraggedSchoolId(null);
              if (droppedId) {
                onMoveStage(droppedId, col.id);
              }
            }}
            className={`w-[360px] min-w-[360px] shrink-0 rounded-2xl bg-[#0B0B0C] border transition-colors flex flex-col max-h-[calc(100vh-245px)] snap-start ${
              isDropTarget ? 'border-white/40 bg-[#111113]' : col.columnAccent
            }`}
          >
            {/* Cabeçalho da Coluna */}
            <div className="px-4 py-3.5 border-b border-zinc-800/80 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${col.dotColor}`} />
                <div className="min-w-0">
                  <h2 className="text-xs font-semibold text-[#FAFAFA] truncate">
                    {col.title}
                  </h2>
                  <p className="text-[11px] text-zinc-500 truncate">{col.subtitle}</p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold border shrink-0 ${col.badgeStyle}`}
              >
                {columnSchools.length}
              </span>
            </div>

            {/* Lista de Cards */}
            <div className="p-3 space-y-3 overflow-y-auto flex-1">
              {columnSchools.length === 0 ? (
                <div className="h-36 rounded-xl border border-dashed border-zinc-800/80 flex flex-col items-center justify-center text-center px-4">
                  <span className="text-xs font-medium text-zinc-500">
                    Nenhuma escola nesta etapa
                  </span>
                  <span className="text-[11px] text-zinc-600 mt-1">
                    Arraste um card ou altere o status para mover para cá
                  </span>
                </div>
              ) : (
                columnSchools.map((school) => {
                  const isMinerada = school.status === 'minerada';
                  const isRespondeu = school.status === 'respondeu';
                  const isContatoEnviado = school.status === 'contato_enviado';
                  const trackingBadge = getContactTrackingBadgeMeta(school.status);
                  const isSelected = selectedIds.includes(school.id);
                  const primaryDm = getPrimaryDecisionMaker(school);
                  const otherDms = (school.decision_makers || []).filter(
                    (d) => d.id !== primaryDm?.id
                  );
                  const channels = getSchoolChannelSummary(school);
                  const isExpanded = Boolean(expandedCardIds[school.id]);

                  return (
                    <article
                      key={school.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedSchoolId(school.id);
                        e.dataTransfer.setData('text/plain', school.id);
                      }}
                      onDragEnd={() => {
                        setDraggedSchoolId(null);
                        setDragOverColumn(null);
                      }}
                      onClick={() => onSelectSchool(school)}
                      className={`group rounded-xl p-4 bg-[#111113] border transition-all cursor-pointer space-y-3 ${
                        isSelected
                          ? 'border-white ring-1 ring-white/20'
                          : isRespondeu
                          ? 'border-emerald-500/40 hover:border-emerald-500/70'
                          : isContatoEnviado
                          ? 'border-sky-500/30 hover:border-sky-500/60'
                          : 'border-zinc-800/80 hover:border-zinc-700'
                      } ${draggedSchoolId === school.id ? 'opacity-50' : ''}`}
                    >
                      {/* Cabeçalho do Card */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {isMinerada ? (
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isSelected}
                              aria-label={`Selecionar ${school.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleSelect(school.id);
                              }}
                              className={`mt-0.5 w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition cursor-pointer ${
                                isSelected
                                  ? 'bg-white border-white text-black'
                                  : 'bg-[#09090B] border-zinc-700 hover:border-zinc-400 text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </button>
                          ) : (
                            <GripVertical className="w-3.5 h-3.5 text-zinc-600 mt-1 shrink-0 opacity-60 group-hover:opacity-100" />
                          )}

                          <div className="min-w-0">
                            <h3 className="text-[13px] font-semibold text-[#FAFAFA] leading-snug line-clamp-2">
                              {school.name}
                            </h3>
                            <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-400 mt-1">
                              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                <MapPin className="w-3 h-3 text-zinc-500 shrink-0" />
                                <span>
                                  {school.city}/{school.state}
                                </span>
                              </span>
                              <span className="text-zinc-600">·</span>
                              <span className="text-zinc-500 whitespace-nowrap">
                                {formatSegmentLabel(school.segment)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border whitespace-nowrap shrink-0 ${
                            school.fit_score >= 85
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : school.fit_score >= 70
                              ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                              : 'bg-zinc-800/80 text-zinc-300 border-zinc-700/80'
                          }`}
                        >
                          {school.fit_score} pts
                        </span>
                      </div>

                      {/* Faixa de Rastreio: Em Sequência vs Contato Manual vs Não Contatada */}
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-medium whitespace-nowrap ${trackingBadge.className}`}
                        >
                          {trackingBadge.kind === 'sequence' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#F97316] animate-pulse shrink-0" />
                          )}
                          {trackingBadge.kind !== 'sequence' &&
                            trackingBadge.kind !== 'uncontacted' && (
                              <CheckCheck className="w-3 h-3 shrink-0" />
                            )}
                          <span>{trackingBadge.label}</span>
                        </span>

                        <span className="font-mono text-zinc-500 whitespace-nowrap">
                          {formatRelativeTime(school.last_activity_at)}
                        </span>
                      </div>

                      {/* Bloco de Decisores Vinculados */}
                      <div className="p-2.5 rounded-xl bg-[#09090B] border border-zinc-800/80 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 inline-flex items-center gap-1 whitespace-nowrap">
                            <Users className="w-3 h-3 shrink-0" />
                            <span>Decisores ({school.decision_makers.length})</span>
                          </span>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${
                                channels.hasEmail
                                  ? 'bg-zinc-800/90 text-zinc-200 border border-zinc-700/80'
                                  : 'bg-zinc-900 text-zinc-600 border border-zinc-800/60'
                              }`}
                            >
                              {channels.hasEmail && (
                                <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                              )}
                              <span>E-mail</span>
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${
                                channels.hasWhatsapp
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
                                  : 'bg-zinc-900 text-zinc-600 border border-zinc-800/60'
                              }`}
                            >
                              {channels.hasWhatsapp && (
                                <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                              )}
                              <span>WhatsApp</span>
                            </span>
                          </div>
                        </div>

                        {primaryDm ? (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-[#FAFAFA] truncate">
                                  {primaryDm.full_name}
                                </div>
                                <div className="text-[11px] text-zinc-400 truncate">
                                  {primaryDm.role}
                                </div>
                              </div>

                              <div
                                className="flex items-center gap-1 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {primaryDm.email ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onCopyContact(primaryDm.email!, 'E-mail')
                                    }
                                    title={`Copiar e-mail: ${primaryDm.email}`}
                                    className="w-7 h-7 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-200 transition cursor-pointer"
                                  >
                                    <Mail className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <span
                                    title="Sem e-mail"
                                    className="w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-900 flex items-center justify-center text-zinc-700"
                                  >
                                    <Mail className="w-3.5 h-3.5" />
                                  </span>
                                )}

                                {primaryDm.whatsapp ? (
                                  <a
                                    href={buildWhatsAppHref(primaryDm.whatsapp)}
                                    target="_blank"
                                    rel="noreferrer"
                                    title={`Abrir WhatsApp: ${primaryDm.whatsapp}`}
                                    className="w-7 h-7 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 flex items-center justify-center text-emerald-400 transition"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                  </a>
                                ) : (
                                  <span
                                    title="Sem WhatsApp"
                                    className="w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-900 flex items-center justify-center text-zinc-700"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                  </span>
                                )}
                              </div>
                            </div>

                            {otherDms.length > 0 && (
                              <>
                                {isExpanded && (
                                  <div className="pt-2 border-t border-zinc-800/70 space-y-2">
                                    {otherDms.map((dm) => (
                                      <div
                                        key={dm.id}
                                        className="flex items-center justify-between gap-2"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-[11px] font-medium text-zinc-200 truncate">
                                            {dm.full_name}
                                          </div>
                                          <div className="text-[10px] text-zinc-500 truncate">
                                            {dm.role}
                                          </div>
                                        </div>

                                        <div
                                          className="flex items-center gap-1 shrink-0"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          {dm.email ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onCopyContact(dm.email!, 'E-mail')
                                              }
                                              title={`Copiar e-mail: ${dm.email}`}
                                              className="w-6 h-6 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-300 transition cursor-pointer"
                                            >
                                              <Mail className="w-3 h-3" />
                                            </button>
                                          ) : (
                                            <span className="w-6 h-6 rounded-md bg-zinc-950 border border-zinc-900 flex items-center justify-center text-zinc-700">
                                              <Mail className="w-3 h-3" />
                                            </span>
                                          )}

                                          {dm.whatsapp ? (
                                            <a
                                              href={buildWhatsAppHref(dm.whatsapp)}
                                              target="_blank"
                                              rel="noreferrer"
                                              title={`Abrir WhatsApp: ${dm.whatsapp}`}
                                              className="w-6 h-6 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 flex items-center justify-center text-emerald-400 transition"
                                            >
                                              <MessageCircle className="w-3 h-3" />
                                            </a>
                                          ) : (
                                            <span className="w-6 h-6 rounded-md bg-zinc-950 border border-zinc-900 flex items-center justify-center text-zinc-700">
                                              <MessageCircle className="w-3 h-3" />
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={(e) => toggleExpandDecisionMakers(e, school.id)}
                                  className="w-full flex items-center justify-between pt-1 text-[11px] font-medium text-zinc-400 hover:text-white transition cursor-pointer"
                                >
                                  <span>
                                    {isExpanded
                                      ? 'Ocultar decisores adicionais'
                                      : `+${otherDms.length} decisor${
                                          otherDms.length > 1 ? 'es' : ''
                                        } vinculado${otherDms.length > 1 ? 's' : ''}`}
                                  </span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="text-[11px] text-zinc-500">
                            Nenhum decisor vinculado ainda
                          </div>
                        )}

                        {(() => {
                          const igUrl = buildInstagramProfileUrl(school.instagram);
                          const igHandle = extrairHandleInstagramLimpo(school.instagram);
                          if (!igUrl) return null;
                          return (
                            <div
                              className="pt-2 border-t border-zinc-800/70 flex items-center justify-between gap-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="text-[11px] text-pink-300 inline-flex items-center gap-1 truncate">
                                <AtSign className="w-3 h-3 shrink-0" />
                                <span className="truncate">{igHandle ? `@${igHandle}` : 'Instagram'}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const dm = gerarMensagemDmInstagram({
                                    nomeEscola: school.name,
                                    cidade: school.city,
                                    decisorNome: primaryDm?.full_name || null,
                                    cargoDecisor: primaryDm?.role || null,
                                    gancho: school.pain_point_summary || null,
                                  });
                                  onCopyContact(dm, 'DM do Instagram');
                                  if (typeof window !== 'undefined') {
                                    window.open(igUrl, '_blank', 'noopener,noreferrer');
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F97316]/15 hover:bg-[#F97316]/25 text-[#F97316] border border-[#F97316]/35 text-[10px] font-semibold whitespace-nowrap transition cursor-pointer shrink-0"
                              >
                                <Copy className="w-3 h-3" />
                                <span>Copiar DM e abrir Instagram</span>
                              </button>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Rodapé de Ações Rápidas */}
                      <div
                        className="pt-2.5 border-t border-zinc-800/70 flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isMinerada ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onDiscardSchool(school)}
                              title="Marcar sem interesse e remover da lista ativa"
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition cursor-pointer shrink-0"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onMarkContacted(school)}
                                title="Marcar como Contato Manual para não repetir"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[11px] font-medium whitespace-nowrap transition cursor-pointer active:scale-95"
                              >
                                <CheckCheck className="w-3 h-3" />
                                <span>Contato manual</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onStartProspecting(school)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black text-[11px] font-semibold whitespace-nowrap transition cursor-pointer active:scale-95"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>Iniciar</span>
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <select
                                aria-label={`Mover estágio de ${school.name}`}
                                value={school.status}
                                onChange={(e) =>
                                  onMoveStage(school.id, e.target.value as SchoolStatus)
                                }
                                className="bg-[#09090B] text-zinc-300 text-[11px] px-2.5 py-1 rounded-lg border border-zinc-800/80 hover:border-zinc-700 focus:outline-hidden cursor-pointer max-w-[155px] truncate"
                              >
                                {PIPELINE_COLUMNS.map((opt) => (
                                  <option
                                    key={opt.id}
                                    value={opt.id}
                                    className="bg-[#111113]"
                                  >
                                    {opt.title}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {school.status === 'na_cadencia' && (
                                <button
                                  type="button"
                                  onClick={() => onMarkContacted(school)}
                                  title="Mover para Contato Manual"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[10px] font-medium whitespace-nowrap transition cursor-pointer"
                                >
                                  <CheckCheck className="w-3 h-3" />
                                  <span>Contato manual</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => onDiscardSchool(school)}
                                title="Disse Não · Remover da lista ativa"
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
