'use client';

import React from 'react';
import {
  Check,
  CheckCheck,
  Mail,
  MessageCircle,
  Play,
  MessageSquare,
  GraduationCap,
  Ban,
  RotateCcw,
} from 'lucide-react';
import { SchoolStatus, SchoolWithRelations } from '@/types/prospeccao';
import {
  PIPELINE_COLUMNS,
  formatSegmentLabel,
  getStatusMeta,
  getSchoolChannelSummary,
  formatRelativeTime,
  getContactTrackingBadgeMeta,
  buildWhatsAppHref,
} from './pipeline-utils';

interface PipelineListProps {
  schools: SchoolWithRelations[];
  selectedIds: string[];
  onToggleSelect: (schoolId: string) => void;
  onToggleSelectAllMineradas: () => void;
  onStartProspecting: (school: SchoolWithRelations) => void;
  onMarkContacted: (school: SchoolWithRelations) => void;
  onDiscardSchool: (school: SchoolWithRelations) => void;
  onReactivateSchool: (school: SchoolWithRelations) => void;
  onMoveStage: (schoolId: string, targetStatus: SchoolStatus) => void;
  onSelectSchool: (school: SchoolWithRelations) => void;
  onCopyContact: (value: string, label: string) => void;
}

export default function PipelineList({
  schools,
  selectedIds,
  onToggleSelect,
  onToggleSelectAllMineradas,
  onStartProspecting,
  onMarkContacted,
  onDiscardSchool,
  onReactivateSchool,
  onMoveStage,
  onSelectSchool,
  onCopyContact,
}: PipelineListProps) {
  const mineradas = schools.filter((s) => s.status === 'minerada');
  const allMineradasSelected =
    mineradas.length > 0 && mineradas.every((s) => selectedIds.includes(s.id));

  return (
    <div className="rounded-2xl bg-[#111113] border border-zinc-800/80 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1120px]">
          <thead>
            <tr className="border-b border-zinc-800/80 bg-[#0B0B0C] text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              <th className="py-3 pl-4 pr-2 w-10">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={allMineradasSelected}
                  disabled={mineradas.length === 0}
                  onClick={onToggleSelectAllMineradas}
                  title="Selecionar todas as escolas não contatadas"
                  className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition cursor-pointer disabled:opacity-30 ${
                    allMineradasSelected
                      ? 'bg-white border-white text-black'
                      : 'bg-[#09090B] border-zinc-700 hover:border-zinc-400 text-transparent'
                  }`}
                >
                  <Check className="w-3 h-3 stroke-[3]" />
                </button>
              </th>
              <th className="py-3 px-3 font-medium">Escola &amp; Segmento</th>
              <th className="py-3 px-3 font-medium">Fit Score</th>
              <th className="py-3 px-3 font-medium">Decisores Vinculados</th>
              <th className="py-3 px-3 font-medium">Contato</th>
              <th className="py-3 px-3 font-medium">Status no Funil</th>
              <th className="py-3 px-3 font-medium">Última Atividade</th>
              <th className="py-3 pl-3 pr-4 font-medium text-right">Ações</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-zinc-800/70 text-xs">
            {schools.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-16 text-center text-zinc-500">
                  Nenhuma escola encontrada para os filtros selecionados.
                </td>
              </tr>
            ) : (
              schools.map((school) => {
                const isMinerada = school.status === 'minerada';
                const isDiscarded = school.status === 'descartada';
                const trackingBadge = getContactTrackingBadgeMeta(school.status);
                const isSelected = selectedIds.includes(school.id);
                const statusMeta = getStatusMeta(school.status);
                const channels = getSchoolChannelSummary(school);

                return (
                  <tr
                    key={school.id}
                    onClick={() => onSelectSchool(school)}
                    className={`transition cursor-pointer ${
                      isSelected
                        ? 'bg-white/[0.04]'
                        : school.status === 'respondeu'
                        ? 'bg-emerald-500/[0.03] hover:bg-emerald-500/[0.06]'
                        : school.status === 'contato_enviado'
                        ? 'bg-sky-500/[0.02] hover:bg-sky-500/[0.05]'
                        : 'hover:bg-zinc-900/60'
                    }`}
                  >
                    {/* Checkbox */}
                    <td
                      className="py-3.5 pl-4 pr-2 align-top"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isMinerada ? (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isSelected}
                          aria-label={`Selecionar ${school.name}`}
                          onClick={() => onToggleSelect(school.id)}
                          className={`mt-0.5 w-4 h-4 rounded-[5px] border flex items-center justify-center transition cursor-pointer ${
                            isSelected
                              ? 'bg-white border-white text-black'
                              : 'bg-[#09090B] border-zinc-700 hover:border-zinc-400 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </button>
                      ) : (
                        <span className="inline-block w-4" />
                      )}
                    </td>

                    {/* Escola & Segmento */}
                    <td className="py-3.5 px-3 align-top">
                      <div className="font-semibold text-[#FAFAFA] leading-snug">
                        {school.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400 mt-1">
                        <span>
                          {school.city}/{school.state}
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-300 whitespace-nowrap">
                          {formatSegmentLabel(school.segment)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500 font-mono whitespace-nowrap">
                          <GraduationCap className="w-3 h-3" />
                          {school.estimated_students} alunos
                        </span>
                      </div>
                    </td>

                    {/* Fit Score */}
                    <td className="py-3.5 px-3 align-top">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold border whitespace-nowrap ${
                          school.fit_score >= 85
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : school.fit_score >= 70
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                            : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                        }`}
                      >
                        {school.fit_score} pts
                      </span>
                    </td>

                    {/* Decisores Vinculados */}
                    <td className="py-3.5 px-3 align-top">
                      {school.decision_makers.length === 0 ? (
                        <span className="text-[11px] text-zinc-500">
                          Sem decisor vinculado
                        </span>
                      ) : (
                        <div className="space-y-1.5 max-w-[340px]">
                          {school.decision_makers.map((dm) => (
                            <div
                              key={dm.id}
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#09090B] border border-zinc-800/80"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] font-medium text-[#FAFAFA] truncate">
                                    {dm.full_name}
                                  </span>
                                  {dm.is_primary && (
                                    <span className="px-1.5 py-0.2 rounded bg-white/10 text-[9px] font-mono uppercase text-zinc-300 shrink-0">
                                      Principal
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-zinc-500 truncate">
                                  {dm.role}
                                  {dm.email ? ` · ${dm.email}` : ''}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {dm.email ? (
                                  <button
                                    type="button"
                                    onClick={() => onCopyContact(dm.email!, 'E-mail')}
                                    title={`Copiar e-mail: ${dm.email}`}
                                    className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-300 transition cursor-pointer"
                                  >
                                    <Mail className="w-3 h-3" />
                                  </button>
                                ) : (
                                  <span className="p-1 rounded text-zinc-700">
                                    <Mail className="w-3 h-3" />
                                  </span>
                                )}

                                {dm.whatsapp ? (
                                  <a
                                    href={buildWhatsAppHref(dm.whatsapp)}
                                    target="_blank"
                                    rel="noreferrer"
                                    title={`Abrir WhatsApp: ${dm.whatsapp}`}
                                    className="p-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 transition"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                  </a>
                                ) : (
                                  <span className="p-1 rounded text-zinc-700">
                                    <MessageCircle className="w-3 h-3" />
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Rastreio de Contato + Canais */}
                    <td className="py-3.5 px-3 align-top">
                      <div className="space-y-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-medium whitespace-nowrap ${trackingBadge.className}`}
                        >
                          {trackingBadge.kind === 'sequence' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#F97316] animate-pulse shrink-0" />
                          )}
                          {trackingBadge.kind !== 'sequence' &&
                            trackingBadge.kind !== 'uncontacted' &&
                            trackingBadge.kind !== 'discarded' && (
                              <CheckCheck className="w-3 h-3 shrink-0" />
                            )}
                          <span>{trackingBadge.label}</span>
                        </span>

                        <div className="flex items-center gap-2 text-[10px]">
                          <span
                            className={
                              channels.hasEmail ? 'text-zinc-300' : 'text-zinc-600'
                            }
                          >
                            {channels.hasEmail ? '✓ E-mail' : 'Sem e-mail'}
                          </span>
                          <span className="text-zinc-700">·</span>
                          <span
                            className={
                              channels.hasWhatsapp
                                ? 'text-emerald-400'
                                : 'text-zinc-600'
                            }
                          >
                            {channels.hasWhatsapp ? '✓ WhatsApp' : 'Sem WA'}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Status no Funil */}
                    <td
                      className="py-3.5 px-3 align-top"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isDiscarded ? (
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-medium border ${statusMeta.badgeStyle}`}
                        >
                          {statusMeta.title}
                        </span>
                      ) : (
                        <select
                          aria-label={`Status de ${school.name}`}
                          value={school.status}
                          onChange={(e) =>
                            onMoveStage(school.id, e.target.value as SchoolStatus)
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border bg-[#09090B] focus:outline-hidden cursor-pointer ${statusMeta.badgeStyle}`}
                        >
                          {PIPELINE_COLUMNS.map((opt) => (
                            <option
                              key={opt.id}
                              value={opt.id}
                              className="bg-[#111113] text-white"
                            >
                              {opt.title}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>

                    {/* Última Atividade */}
                    <td className="py-3.5 px-3 align-top">
                      <div className="text-[11px] text-zinc-300 max-w-[190px] truncate">
                        {school.current_step_label}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                        {formatRelativeTime(school.last_activity_at)}
                      </div>
                    </td>

                    {/* Ações */}
                    <td
                      className="py-3.5 pl-3 pr-4 align-top text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isDiscarded ? (
                        <button
                          type="button"
                          onClick={() => onReactivateSchool(school)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#09090B] hover:bg-zinc-800 text-zinc-200 border border-zinc-800 text-[11px] font-medium transition cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reativar</span>
                        </button>
                      ) : isMinerada ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onMarkContacted(school)}
                            title="Marcar como Contato Manual"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[11px] font-medium whitespace-nowrap transition cursor-pointer"
                          >
                            <CheckCheck className="w-3 h-3" />
                            <span>Contato manual</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onStartProspecting(school)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black text-[11px] font-semibold whitespace-nowrap transition cursor-pointer active:scale-95"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Iniciar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onDiscardSchool(school)}
                            title="Disse Não · Remover"
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {school.status === 'na_cadencia' && (
                            <button
                              type="button"
                              onClick={() => onMarkContacted(school)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[11px] font-medium whitespace-nowrap transition cursor-pointer"
                            >
                              <CheckCheck className="w-3 h-3" />
                              <span>Contato manual</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectSchool(school)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#09090B] hover:bg-zinc-800 text-zinc-200 text-[11px] font-medium border border-zinc-800/80 whitespace-nowrap transition cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3 text-zinc-400" />
                            <span>Decisores</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onDiscardSchool(school)}
                            title="Disse Não · Remover"
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
