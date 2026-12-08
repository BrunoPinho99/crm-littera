import { describe, it, expect } from 'vitest';
import { renderizarPasso, contarPalavrasDoCorpo } from '@/lib/sequencias/render';

// Modelo do toque 1 exatamente como o seed de 0010 gravou no banco (com "\n" literal)
const CORPO_TOQUE_1_SEED =
  'Olá, {{primeiro_nome}}.\\n\\n{{gancho}}\\n\\nCriamos a Littera para resolver um gargalo comum nas escolas de {{cidade}}: o tempo da equipe na correção manual de redações.\\n\\nNossa plataforma entrega devolutivas alinhadas às 5 competências do ENEM em segundos, permitindo que os alunos treinem toda semana sem sobrecarregar seus professores de redação.\\n\\nTeria 15 minutos nesta semana para conversarmos sobre a preparação do Ensino Médio da {{escola}}?\\n\\n{{link_agenda}}\\n\\n{{remetente}}';

const VARS = {
  escola: 'Colégio Exemplo Asa Sul Unidade Plano Piloto',
  cidade: 'Brasília',
  gancho: 'Vi que o colégio mantém um projeto semanal de redação para o 3º ano.',
  link_agenda: 'https://cal.com/littera/conversa-30min',
  remetente: 'Bruno Pinho — Fundador, Littera (littera.app.br)',
};

describe('renderizarPasso — correções', () => {
  it('converte "\\n" literal do banco em quebras de linha reais', async () => {
    const r = await renderizarPasso({
      assuntoTemplate: 'redações do ensino médio na {{escola}}',
      corpoTemplate: CORPO_TOQUE_1_SEED,
      ordemPasso: 1,
      variaveis: { ...VARS, primeiro_nome: 'Maria Souza' },
    });
    expect(r.sucesso).toBe(true);
    expect(r.corpoTexto).not.toContain('\\n');
    expect(r.corpoTexto.split('\n\n').length).toBeGreaterThan(4);
    expect(r.corpoHtml.match(/<p /g)?.length).toBeGreaterThan(4);
  });

  it('não reprova contato sem nome (e-mail institucional) por causa da saudação e assinatura', async () => {
    const r = await renderizarPasso({
      assuntoTemplate: 'redações do ensino médio na {{escola}}',
      corpoTemplate: CORPO_TOQUE_1_SEED,
      ordemPasso: 1,
      variaveis: { ...VARS, primeiro_nome: null },
    });
    expect(r.sucesso).toBe(true);
    expect(r.corpoTexto.startsWith(`Olá, equipe da ${VARS.escola}.`)).toBe(true);
  });

  it('contarPalavrasDoCorpo ignora saudação, links e assinatura', () => {
    const texto = 'Olá, Maria.\n\num dois três\n\nhttps://exemplo.com/agenda\n\nBruno Pinho — Fundador';
    expect(contarPalavrasDoCorpo(texto, 'Bruno Pinho — Fundador')).toBe(3);
  });
});
