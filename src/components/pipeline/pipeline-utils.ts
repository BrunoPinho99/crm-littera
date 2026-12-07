import {
  DecisionMaker,
  SchoolSegment,
  SchoolStatus,
  SchoolWithRelations,
} from '@/types/prospeccao';

export const PIPELINE_COLUMNS: {
  id: SchoolStatus;
  title: string;
  subtitle: string;
  dotColor: string;
  badgeStyle: string;
  columnAccent: string;
}[] = [
  {
    id: 'minerada',
    title: 'Mineradas',
    subtitle: 'Nunca contatadas',
    dotColor: 'bg-zinc-400',
    badgeStyle: 'bg-zinc-800/80 text-zinc-300 border-zinc-700/80',
    columnAccent: 'border-zinc-800/80',
  },
  {
    id: 'na_cadencia',
    title: 'Em Sequência',
    subtitle: 'Cadência automática',
    dotColor: 'bg-[#F97316]',
    badgeStyle: 'bg-[#F97316]/15 text-[#F97316] border-[#F97316]/30',
    columnAccent: 'border-zinc-800/80',
  },
  {
    id: 'contato_enviado',
    title: 'Contato Manual',
    subtitle: 'Já contatadas · Sem automação',
    dotColor: 'bg-sky-400',
    badgeStyle: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    columnAccent: 'border-sky-500/25',
  },
  {
    id: 'respondeu',
    title: 'Respondeu',
    subtitle: 'Em negociação',
    dotColor: 'bg-emerald-500',
    badgeStyle: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    columnAccent: 'border-emerald-500/30',
  },
  {
    id: 'reuniao_agendada',
    title: 'Reunião Agendada',
    subtitle: 'Conversões confirmadas',
    dotColor: 'bg-violet-400',
    badgeStyle: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    columnAccent: 'border-zinc-800/80',
  },
];

export function isSchoolAlreadyContacted(status: SchoolStatus): boolean {
  return (
    status === 'na_cadencia' ||
    status === 'contato_enviado' ||
    status === 'respondeu' ||
    status === 'reuniao_agendada'
  );
}

export function getContactTrackingBadgeMeta(status: SchoolStatus): {
  label: string;
  className: string;
  kind: 'uncontacted' | 'sequence' | 'manual' | 'replied' | 'meeting' | 'discarded';
} {
  switch (status) {
    case 'na_cadencia':
      return {
        label: 'Em sequência automática',
        className: 'bg-[#F97316]/10 text-[#F97316] border-[#F97316]/25',
        kind: 'sequence',
      };
    case 'contato_enviado':
      return {
        label: 'Contato manual enviado',
        className: 'bg-sky-500/10 text-sky-300 border-sky-500/25',
        kind: 'manual',
      };
    case 'respondeu':
      return {
        label: 'Respondeu · Em negociação',
        className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
        kind: 'replied',
      };
    case 'reuniao_agendada':
      return {
        label: 'Reunião agendada',
        className: 'bg-violet-500/10 text-violet-300 border-violet-500/25',
        kind: 'meeting',
      };
    case 'descartada':
      return {
        label: 'Disse Não',
        className: 'bg-red-500/10 text-red-400 border-red-500/25',
        kind: 'discarded',
      };
    default:
      return {
        label: 'Não contatada',
        className: 'bg-zinc-900 text-zinc-400 border-zinc-800',
        kind: 'uncontacted',
      };
  }
}

export function formatSegmentLabel(segment: SchoolSegment): string {
  switch (segment) {
    case 'ensino_medio':
      return 'Ensino Médio';
    case 'cursinho':
      return 'Cursinho';
    case 'ambos':
      return 'EM + Cursinho';
  }
}

export function getStatusMeta(status: SchoolStatus) {
  const found = PIPELINE_COLUMNS.find((col) => col.id === status);
  if (found) return found;
  return {
    id: status,
    title: 'Disse Não / Descartada',
    subtitle: 'Fora do funil ativo',
    dotColor: 'bg-red-500',
    badgeStyle: 'bg-red-500/15 text-red-400 border-red-500/30',
    columnAccent: 'border-zinc-800/80',
  };
}

export function getPrimaryDecisionMaker(school: SchoolWithRelations): DecisionMaker | null {
  if (!school.decision_makers || school.decision_makers.length === 0) return null;
  return (
    school.decision_makers.find((dm) => dm.is_primary) || school.decision_makers[0]
  );
}

export function getSchoolChannelSummary(school: SchoolWithRelations): {
  hasEmail: boolean;
  emailVerified: boolean;
  hasWhatsapp: boolean;
  whatsappVerified: boolean;
} {
  const dms = school.decision_makers || [];
  return {
    hasEmail: dms.some((d) => Boolean(d.email)),
    emailVerified: dms.some((d) => d.email_verified),
    hasWhatsapp: dms.some((d) => Boolean(d.whatsapp)),
    whatsappVerified: dms.some((d) => d.whatsapp_verified),
  };
}

export function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'recente';

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `há ${diffMin}min`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours}h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'ontem';
  if (diffDays < 30) return `há ${diffDays}d`;

  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export function buildWhatsAppHref(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const withCountry = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${withCountry}`;
}
