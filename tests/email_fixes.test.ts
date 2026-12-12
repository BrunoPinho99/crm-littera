import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { normalizarBrevoApiKey, enviarEmailViaBrevo } from '@/lib/envio/brevo';
import { renderizarPasso, condensarGanchoParaLimite } from '@/lib/sequencias/render';
import { executarMotorSequencias } from '@/lib/sequencias/motor';
import * as janelasModule from '@/lib/sequencias/janelas';
import * as adminSupabase from '@/lib/supabase/admin';

vi.mock('@/lib/supabase/admin');
vi.mock('@/actions/sequencias', () => ({
  carregarFeriadosSet: vi.fn().mockResolvedValue(new Set()),
}));
vi.mock('@/lib/sequencias/janelas', async (importOriginal) => {
  const actual = await importOriginal<typeof janelasModule>();
  return {
    ...actual,
    estaNaJanelaDeEnvio: vi.fn().mockReturnValue(true),
  };
});

describe('Correções de envio de e-mail (Brevo, Render Toque 1 e Motor)', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it('normaliza BREVO_API_KEY removendo espaços, quebras de linha e aspas acidentais', async () => {
    expect(normalizarBrevoApiKey('  "xkeysib-abc123\n"  ')).toBe('xkeysib-abc123');
    expect(normalizarBrevoApiKey("'xkeysib-xyz'")).toBe('xkeysib-xyz');

    process.env.BREVO_API_KEY = '  "xkeysib-clean-key\n" ';
    const fetchSpy = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ messageId: '<msg-clean@smtp-relay.mailin.fr>' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    );
    global.fetch = fetchSpy as unknown as typeof fetch;

    const res = await enviarEmailViaBrevo({
      remetente: { name: 'Bruno', email: 'bruno@grupolittera.com.br' },
      destinatario: { email: 'coord@escola.com.br' },
      assunto: 'Teste',
      conteudoHtml: '<p>Oi</p>',
      conteudoTexto: 'Oi',
      unsubscribeUrl: 'https://crm-littera.vercel.app/descadastro?t=123',
    });

    expect(res.sucesso).toBe(true);
    const [, init] = fetchSpy.mock.calls[0];
    expect((init as RequestInit).headers).toEqual(
      expect.objectContaining({ 'api-key': 'xkeysib-clean-key' })
    );
  });

  it('condensa gancho longo para impedir pausa indevida no Toque 1 acima de 90 palavras', async () => {
    const ganchoLongo =
      'Vi que o currículo do Ensino Médio no colégio conta com o Módulo de Aprendizagem Personalizada (MAP), desenvolvido para valorizar a trajetória individual e potencializar o aprendizado dos estudantes.';

    const condensado = condensarGanchoParaLimite(ganchoLongo, 18);
    expect(condensado.split(/\s+/).length).toBeLessThanOrEqual(18);
    expect(condensado).toContain('Módulo de Aprendizagem Personalizada (MAP)');

    const templateBanco =
      'Olá, {{primeiro_nome}}.\n\n{{gancho}}\n\nCriamos a Littera para apoiar escolas e cursinhos de {{cidade}} no volume de correções de redação, entregando devolutivas completas nas 5 competências oficiais do INEP sem sobrecarregar seus professores.\n\nAssim os alunos treinam toda semana, os custos operacionais caem e o desempenho em redação evolui rápido.\n\nTeria 15 minutos esta semana para conversarmos sobre o Ensino Médio e vestibulares da {{escola}}?\n\n{{link_agenda}}\n\n{{remetente}}';

    const r = await renderizarPasso({
      assuntoTemplate: 'redações no padrão ENEM · {{escola}}',
      corpoTemplate: templateBanco,
      ordemPasso: 1,
      usarIa: false,
      variaveis: {
        primeiro_nome: null,
        escola: 'C de Ens do SESI DF - Sobradinho',
        cidade: 'Brasília',
        gancho: ganchoLongo,
        link_agenda: 'https://cal.com/littera/conversa-30min',
        remetente: 'Bruno - Littera — Fundador, Littera (littera.app.br)',
      },
    });

    expect(r.sucesso).toBe(true);
    expect(r.totalPalavras).toBeLessThanOrEqual(90);
  });

  it('não duplica item na fila quando já existe um item com status erro para o mesmo passo', async () => {
    vi.mocked(janelasModule.estaNaJanelaDeEnvio).mockReturnValue(true);

    const filaInsertMock = vi.fn().mockResolvedValue({ error: null });
    const filaInMock = vi.fn().mockReturnValue({
      limit: vi.fn().mockResolvedValue({
        data: [{ id: 'fila-erro-1', status: 'erro' }],
        error: null,
      }),
    });

    const mockSupabase = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'escolas') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'esc-1', nome: 'Colégio Teste', status_funil: 'em_sequencia' },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'contatos') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'cont-1', email: 'coord@teste.com.br', email_status: 'valido', descadastrado: false },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'sequencias') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'seq-1', modo_aprovacao: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'descadastros' || table === 'interacoes') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                eq: vi.fn().mockReturnValue({
                  limit: vi.fn().mockReturnValue({
                    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'sequencia_passos') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                gt: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      limit: vi.fn().mockResolvedValue({
                        data: [{ id: 'passo-1', ordem: 1, canal: 'email', tipo: 'email_novo', ativo: true }],
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'fila_envios') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  in: filaInMock,
                }),
              }),
            }),
            insert: filaInsertMock,
          };
        }
        return {};
      }),
      rpc: vi.fn().mockImplementation((fn: string) => {
        if (fn === 'obter_inscricoes_para_processar') {
          return Promise.resolve({
            data: [{ id: 'insc-1', escola_id: 'esc-1', contato_id: 'cont-1', sequencia_id: 'seq-1', passo_atual: 0, status: 'ativa' }],
            error: null,
          });
        }
        return Promise.resolve({ data: [], error: null });
      }),
    };
    (adminSupabase as unknown as { supabaseAdmin: typeof mockSupabase }).supabaseAdmin = mockSupabase;

    const res = await executarMotorSequencias({ forcarJanela: true });
    expect(res.executou).toBe(true);
    expect(filaInMock).toHaveBeenCalledWith('status', ['aguardando_aprovacao', 'aprovado', 'erro']);
    expect(filaInsertMock).not.toHaveBeenCalled();
  });
});
