import { extrairComponentesSP } from '@/lib/sequencias/janelas';

export interface JanelaTrabalhoStatus {
  id: 'robo_diario' | 'janela_manha' | 'janela_tarde';
  titulo: string;
  horario: string;
  dias: string;
  descricao: string;
  ativa: boolean;
}

export interface AgentScheduleStatus {
  horaAtualSP: string;
  diaSemanaLabel: string;
  ehDiaUtil: boolean;
  roboRodandoAgora: boolean;
  janelaManhaAtiva: boolean;
  janelaTardeAtiva: boolean;
  emHorarioComercial: boolean;
  trabalhandoAgora: boolean;
  resumoLabel: string;
  proximoTurnoLabel: string;
  janelas: JanelaTrabalhoStatus[];
}

const DIAS_SEMANA_PT: Record<number, string> = {
  0: 'Domingo',
  1: 'Segunda-feira',
  2: 'Terça-feira',
  3: 'Quarta-feira',
  4: 'Quinta-feira',
  5: 'Sexta-feira',
  6: 'Sábado',
};

/**
 * Considera uma execução ativa apenas se status === 'rodando' e iniciada nos últimos 90 min,
 * evitando que execuções antigas interrompidas deixem o status travado como ativo.
 */
export function isExecucaoAtivaAgora(
  exec: { status?: string | null; iniciado_em?: string | null } | null | undefined,
  agora: Date = new Date()
): boolean {
  if (!exec || exec.status !== 'rodando') return false;
  if (!exec.iniciado_em) return true;
  const startedAt = new Date(exec.iniciado_em).getTime();
  if (Number.isNaN(startedAt)) return false;
  const diffMinutes = (agora.getTime() - startedAt) / 60000;
  return diffMinutes >= 0 && diffMinutes <= 90;
}

/**
 * Calcula o status em tempo real dos horários de trabalho do Agente SDR e dos disparos comerciais
 * usando o fuso oficial America/Sao_Paulo.
 */
export function getStatusHorariosAgente(
  agora: Date = new Date(),
  roboRodandoAgora: boolean = false
): AgentScheduleStatus {
  const { diaSemana, hora, minuto } = extrairComponentesSP(agora);
  const horaAtualSP = `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;
  const diaSemanaLabel = DIAS_SEMANA_PT[diaSemana] || '';
  const ehDiaUtil = diaSemana >= 1 && diaSemana <= 5;
  const minutosDoDia = hora * 60 + minuto;

  const janelaManhaAtiva = ehDiaUtil && minutosDoDia >= 8 * 60 && minutosDoDia <= 11 * 60 + 30;
  const janelaTardeAtiva = ehDiaUtil && minutosDoDia >= 14 * 60 && minutosDoDia <= 17 * 60;
  const emHorarioComercial = janelaManhaAtiva || janelaTardeAtiva;
  const trabalhandoAgora = roboRodandoAgora || emHorarioComercial;

  let resumoLabel = 'Inativo fora do expediente';
  let proximoTurnoLabel = 'Próxima ação às 06:30 (Robô) · 08:00 (Envios)';

  if (roboRodandoAgora) {
    resumoLabel = 'Robô SDR executando agora';
    proximoTurnoLabel = emHorarioComercial
      ? 'Janela de envios também aberta agora'
      : 'Coleta e qualificação em andamento';
  } else if (janelaManhaAtiva) {
    resumoLabel = 'Trabalhando · Turno da manhã';
    proximoTurnoLabel = 'Disparos ativos até 11:30 BRT';
  } else if (janelaTardeAtiva) {
    resumoLabel = 'Trabalhando · Turno da tarde';
    proximoTurnoLabel = 'Disparos ativos até 17:00 BRT';
  } else if (ehDiaUtil && minutosDoDia > 11 * 60 + 30 && minutosDoDia < 14 * 60) {
    resumoLabel = 'Inativo · Intervalo de almoço';
    proximoTurnoLabel = 'Retoma automaticamente às 14:00 BRT';
  } else if (ehDiaUtil && minutosDoDia < 6 * 60 + 30) {
    resumoLabel = 'Inativo · Aguardando início';
    proximoTurnoLabel = 'Robô às 06:30 · Disparos às 08:00 BRT';
  } else if (ehDiaUtil && minutosDoDia < 8 * 60) {
    resumoLabel = 'Inativo · Aguardando janela comercial';
    proximoTurnoLabel = 'Disparos abrem às 08:00 BRT';
  } else if (!ehDiaUtil) {
    resumoLabel = 'Inativo · Fim de semana';
    proximoTurnoLabel = 'Disparos retornam na segunda às 08:00 BRT';
  }

  return {
    horaAtualSP,
    diaSemanaLabel,
    ehDiaUtil,
    roboRodandoAgora,
    janelaManhaAtiva,
    janelaTardeAtiva,
    emHorarioComercial,
    trabalhandoAgora,
    resumoLabel,
    proximoTurnoLabel,
    janelas: [
      {
        id: 'robo_diario',
        titulo: 'Agente SDR Diário',
        horario: '06:30',
        dias: 'Todos os dias',
        descricao: 'Mineração, sites, decisores e entrega do lote diário',
        ativa: roboRodandoAgora,
      },
      {
        id: 'janela_manha',
        titulo: 'Disparos · Manhã',
        horario: '08:00 – 11:30',
        dias: 'Seg a Sex',
        descricao: 'Envio de e-mails e WhatsApp dentro do horário comercial',
        ativa: janelaManhaAtiva,
      },
      {
        id: 'janela_tarde',
        titulo: 'Disparos · Tarde',
        horario: '14:00 – 17:00',
        dias: 'Seg a Sex',
        descricao: 'Retomada dos disparos após almoço (exceto feriados)',
        ativa: janelaTardeAtiva,
      },
    ],
  };
}
