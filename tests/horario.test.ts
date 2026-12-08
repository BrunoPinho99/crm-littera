import { describe, it, expect } from 'vitest';
import { getStatusHorariosAgente, isExecucaoAtivaAgora } from '@/lib/agente/horario';

describe('Horários de trabalho do Agente SDR (America/Sao_Paulo)', () => {
  it('marca turno da manhã como trabalhando às 09:30 BRT em dia útil', () => {
    const dt = new Date('2026-12-08T09:30:00-03:00');
    const st = getStatusHorariosAgente(dt, false);
    expect(st.janelaManhaAtiva).toBe(true);
    expect(st.janelaTardeAtiva).toBe(false);
    expect(st.trabalhandoAgora).toBe(true);
  });

  it('marca como inativo no intervalo de almoço (12:30 BRT) sem robô rodando', () => {
    const dt = new Date('2026-12-08T12:30:00-03:00');
    const st = getStatusHorariosAgente(dt, false);
    expect(st.janelaManhaAtiva).toBe(false);
    expect(st.janelaTardeAtiva).toBe(false);
    expect(st.trabalhandoAgora).toBe(false);
    expect(st.resumoLabel).toContain('almoço');
  });

  it('marca turno da tarde como trabalhando às 15:00 BRT em dia útil', () => {
    const dt = new Date('2026-12-08T15:00:00-03:00');
    const st = getStatusHorariosAgente(dt, false);
    expect(st.janelaTardeAtiva).toBe(true);
    expect(st.trabalhandoAgora).toBe(true);
  });

  it('marca como inativo no fim de semana, mas ativo se robô estiver rodando', () => {
    const sabado = new Date('2026-12-12T10:00:00-03:00');
    expect(getStatusHorariosAgente(sabado, false).trabalhandoAgora).toBe(false);
    const comRobo = getStatusHorariosAgente(sabado, true);
    expect(comRobo.roboRodandoAgora).toBe(true);
    expect(comRobo.trabalhandoAgora).toBe(true);
  });

  it('ignora execuções presas como rodando há mais de 90 minutos', () => {
    const agora = new Date('2026-12-08T12:00:00-03:00');
    expect(
      isExecucaoAtivaAgora(
        { status: 'rodando', iniciado_em: '2026-12-08T11:30:00-03:00' },
        agora
      )
    ).toBe(true);
    expect(
      isExecucaoAtivaAgora(
        { status: 'rodando', iniciado_em: '2026-12-08T09:00:00-03:00' },
        agora
      )
    ).toBe(false);
  });
});
