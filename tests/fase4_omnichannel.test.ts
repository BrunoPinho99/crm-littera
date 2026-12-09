import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import {
  renderizarPasso,
  contemTermoProibidoLead,
} from '@/lib/sequencias/render';
import { generateLeadEmailContent } from '@/lib/envio/conteudoLead';
import {
  generateWhatsAppMessage,
  verificarNumeroAtivoWhatsApp,
} from '@/lib/whatsapp';
import {
  extrairHandleInstagramLimpo,
  buildInstagramProfileUrl,
  gerarMensagemDmInstagram,
} from '@/lib/instagram';
import { executarMotorSequencias } from '@/lib/sequencias/motor';
import { processarMensagemRecebida } from '@/lib/email/leitor';
import { POST as evolutionWebhookPost } from '@/app/api/webhooks/evolution/route';
import * as janelasModule from '@/lib/sequencias/janelas';
import * as adminSupabase from '@/lib/supabase/admin';
import * as classificadorModule from '@/lib/email/classificador';
import * as notificadorModule from '@/lib/email/notificador';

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

describe('Fase 4 — Higiene de Copy (Regra Zero IA), Encaminhamento, Omnichannel e Pausa Imediata', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('nenhum template SQL da cadência 0021 ou gerador de copy contém IA, inteligência artificial ou algoritmo', async () => {
    const rootDir = process.cwd();
    const arquivosAuditados = [
      'supabase/migrations/0021_cadencia_omnichannel_segura.sql',
      'src/lib/envio/conteudoLead.ts',
      'src/lib/whatsapp.ts',
      'src/lib/instagram.ts',
      'src/lib/mock-schools.ts',
      'scripts/lib/personalizador.py',
    ];

    const regexProibida = new RegExp(
      `\\b(${['i\\.?a\\.?', 'intelig[eê]ncia\\s+artificial', 'algoritmo(s)?'].join('|')})\\b`,
      'i'
    );

    for (const relPath of arquivosAuditados) {
      const conteudo = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
      expect(conteudo, `Termo proibido encontrado em ${relPath}`).not.toMatch(regexProibida);
    }

    const emailLead = generateLeadEmailContent({
      nome_escola: 'Colégio Horizonte',
      nome_decisor: 'Gabriel Carvalho',
      cidade: 'Curitiba',
      uf: 'PR',
    });
    expect(contemTermoProibidoLead(emailLead.subject)).toBe(false);
    expect(contemTermoProibidoLead(emailLead.text)).toBe(false);
    expect(emailLead.text).toContain('5 competências');

    const waMsg = generateWhatsAppMessage({
      nome: 'Colégio Horizonte',
      nome_decisor: 'Gabriel Carvalho',
      cidade: 'Curitiba',
    });
    expect(contemTermoProibidoLead(waMsg)).toBe(false);
    expect(waMsg).toContain('5 competências');

    const dmMsg = gerarMensagemDmInstagram({
      nomeEscola: 'Cursinho Vetor',
      cidade: 'São Paulo',
      decisorNome: 'Marina Silva',
      gancho: 'Vimos o simulado aberto para o ENEM.',
    });
    expect(contemTermoProibidoLead(dmMsg)).toBe(false);
    expect(dmMsg).toContain('5 competências');
  });

  it('renderizarPasso rejeita template contendo termo proibido e pede encaminhamento para decisor nomeado em e-mail institucional', async () => {
    const bloqueado = await renderizarPasso({
      assuntoTemplate: 'Sobre {{escola}}',
      corpoTemplate: 'Olá, {{primeiro_nome}}.\n\nNossa inteligência artificial corrige redações.',
      variaveis: {
        primeiro_nome: 'Gabriel',
        escola: 'Colégio Alfa',
        cidade: 'São Paulo',
      },
      ordemPasso: 1,
    });
    expect(bloqueado.sucesso).toBe(false);
    expect(bloqueado.erro).toContain('regra editorial');

    const bloqueadoSigla = await renderizarPasso({
      assuntoTemplate: 'Redações com IA na {{escola}}',
      corpoTemplate: 'Olá, {{primeiro_nome}}.\n\nPodemos conversar 10 minutos sobre simulados?',
      variaveis: {
        primeiro_nome: 'Gabriel',
        escola: 'Colégio Alfa',
        cidade: 'São Paulo',
      },
      ordemPasso: 2,
    });
    expect(bloqueadoSigla.sucesso).toBe(false);

    const encaminhado = await renderizarPasso({
      assuntoTemplate: 'redações no padrão ENEM · {{escola}}',
      corpoTemplate:
        'Olá, {{primeiro_nome}}.\n\n{{gancho}}\n\nNossa plataforma corrige redações nas 5 competências do INEP sem sobrecarregar os professores.\n\nTeria 15 minutos esta semana?\n\n{{link_agenda}}\n\n{{remetente}}',
      variaveis: {
        primeiro_nome: null,
        decisor_encaminhamento: 'Gabriel Carvalho',
        cargo_decisor_encaminhamento: 'Diretor Pedagógico',
        escola: 'Colégio Horizonte',
        cidade: 'Belo Horizonte',
        gancho: 'Acompanhamos o projeto de simulados do 3º ano citado no site.',
        link_agenda: 'https://cal.com/littera/15min',
        remetente: 'Bruno Pinho — Fundador, Littera (littera.app.br)',
      },
      ordemPasso: 1,
    });

    expect(encaminhado.sucesso).toBe(true);
    expect(encaminhado.corpoTexto).toContain(
      'Poderiam encaminhar esta mensagem para Gabriel Carvalho (Diretor Pedagógico)?'
    );
  });

  it('verificarNumeroAtivoWhatsApp valida número na Evolution API antes de liberar disparo', async () => {
    process.env.EVOLUTION_API_URL = 'https://evo.littera.test';
    process.env.EVOLUTION_API_KEY = 'evo-key';
    process.env.EVOLUTION_INSTANCE_NAME = 'inst-1';

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([{ exists: false, number: '551133334444' }]), { status: 200 })
    );
    const inativo = await verificarNumeroAtivoWhatsApp('(11) 3333-4444');
    expect(inativo.ativo).toBe(false);
    expect(inativo.valido).toBe(false);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ exists: true, jid: '5511998765432@s.whatsapp.net', number: '5511998765432' }]),
        { status: 200 }
      )
    );
    const ativo = await verificarNumeroAtivoWhatsApp('(11) 99876-5432');
    expect(ativo.ativo).toBe(true);
    expect(ativo.valido).toBe(true);
    expect(ativo.numeroFormatado).toBe('5511998765432');
  });

  it('executarMotorSequencias respeita limite diário de WhatsApp (10/dia) e delay aleatório entre envios', async () => {
    vi.mocked(janelasModule.estaNaJanelaDeEnvio).mockReturnValue(true);
    process.env.EVOLUTION_API_URL = 'https://evo.littera.test';
    process.env.EVOLUTION_API_KEY = 'evo-key';
    process.env.EVOLUTION_INSTANCE_NAME = 'inst-1';

    const filaItens = [1, 2, 3].map((idx) => ({
      id: `fila-wa-${idx}`,
      inscricao_id: `insc-${idx}`,
      passo_id: 'passo-wa-2',
      contato_id: `cont-${idx}`,
      canal: 'whatsapp',
      para: `551199999000${idx}`,
      assunto: 'WhatsApp',
      corpo_html: '<p>Oi</p>',
      corpo_texto: `Olá! Mensagem ${idx} sobre o padrão ENEM.`,
      status: 'aprovado',
    }));

    const delaysAplicados: number[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(JSON.stringify({ key: { id: 'wa-msg-ok' } }), { status: 201 });
    });

    const mockSupabase = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'fila_envios') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  gte: vi.fn().mockResolvedValue({ count: 8, error: null }),
                }),
              }),
            }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          };
        }
        if (table === 'inscricoes') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: 'insc-1',
                    escola_id: 'esc-1',
                    sequencia_id: 'seq-1',
                    passo_atual: 1,
                    status: 'ativa',
                  },
                  error: null,
                }),
              }),
            }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          };
        }
        if (table === 'sequencia_passos') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'passo-wa-2', ordem: 2, tipo: 'whatsapp', canal: 'whatsapp' },
                  error: null,
                }),
                gt: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    order: vi.fn().mockReturnValue({
                      limit: vi.fn().mockResolvedValue({
                        data: [{ id: 'passo-3', ordem: 3, dias_apos_anterior: 3 }],
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        return {
          insert: vi.fn().mockResolvedValue({ data: null, error: null }),
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        };
      }),
      rpc: vi.fn().mockImplementation((fn: string) => {
        if (fn === 'obter_inscricoes_para_processar') {
          return Promise.resolve({ data: [], error: null });
        }
        if (fn === 'obter_fila_envios_aprovados_para_envio') {
          return Promise.resolve({ data: filaItens, error: null });
        }
        return Promise.resolve({ data: [], error: null });
      }),
    };
    (adminSupabase as any).supabaseAdmin = mockSupabase;

    const res = await executarMotorSequencias({
      forcarJanela: true,
      maxWhatsappDia: 10,
      whatsappDelayMinMs: 5000,
      whatsappDelayMaxMs: 9000,
      randomFn: () => 0.5,
      delayFn: async (ms: number) => {
        delaysAplicados.push(ms);
      },
      validarWhatsappAtivoFn: async (tel: string) => ({
        valido: true,
        ativo: true,
        numeroFormatado: tel,
      }),
    });

    // Como já havia 8 envios hoje e o teto é 10, apenas 2 disparam e o 3º fica retido
    expect(res.enviosRealizados).toBe(2);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(delaysAplicados.some((d) => d >= 5000 && d <= 9000)).toBe(true);
    expect(res.erros.some((e) => e.includes('Limite diário conservador de WhatsApp atingido'))).toBe(
      true
    );
  });

  it('resposta recebida via Gmail (leitor.ts) pausa imediatamente todas as inscrições e descarta fila pendente da escola', async () => {
    vi.spyOn(classificadorModule, 'classificarRespostaComClaude').mockResolvedValueOnce({
      classificacao: 'interessado',
      confianca: 0.96,
      justificativa: 'Diretor pediu horário na semana.',
      rascunho: null,
      indicadoNome: null,
      indicadoEmail: null,
      custoUsd: 0,
    } as any);
    vi.spyOn(notificadorModule, 'enviarAvisoNovaResposta').mockResolvedValueOnce(true);

    const updateInscricaoMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        in: vi.fn().mockReturnValue({
          select: vi.fn().mockResolvedValue({ data: [{ id: 'insc-a' }, { id: 'insc-b' }], error: null }),
        }),
      }),
    });
    const filaDiscardInMock = vi.fn().mockResolvedValue({ data: null, error: null });
    const filaUpdateMock = vi.fn().mockReturnValue({
      in: vi.fn().mockReturnValue({
        in: filaDiscardInMock,
      }),
    });
    const escolaUpdateMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ data: null, error: null }),
    });

    const mockSupabase = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'contatos') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                limit: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      id: 'cont-1',
                      escola_id: 'esc-1',
                      nome: 'Gabriel Carvalho',
                      email: 'gabriel@colegio.com.br',
                      escolas: { nome: 'Colégio Horizonte' },
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'interacoes') {
          const selectChain: any = {
            eq: vi.fn().mockImplementation(() => selectChain),
            gte: vi.fn().mockImplementation(() => selectChain),
            order: vi.fn().mockImplementation(() => selectChain),
            limit: vi.fn().mockImplementation(() => selectChain),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: 'int-prev', assunto: 'redações no padrão ENEM', caixa_envio_id: 'cx-1' },
              error: null,
            }),
          };
          selectChain.then = (resolve: (v: unknown) => void) =>
            resolve({ data: [{ assunto: 'redações', conteudo: 'Oi' }], error: null });
          return {
            select: vi.fn().mockReturnValue(selectChain),
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: { id: 'int-resp-1' }, error: null }),
              }),
            }),
          };
        }
        if (table === 'inscricoes') {
          const selectChain: any = {
            eq: vi.fn().mockImplementation(() => selectChain),
            order: vi.fn().mockImplementation(() => selectChain),
            limit: vi.fn().mockImplementation(() => selectChain),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: 'insc-a', caixa_envio_id: 'cx-1', status: 'ativa' },
              error: null,
            }),
          };
          return {
            select: vi.fn().mockReturnValue(selectChain),
            update: updateInscricaoMock,
          };
        }
        if (table === 'fila_envios') {
          return { update: filaUpdateMock };
        }
        if (table === 'escolas') {
          return { update: escolaUpdateMock };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          }),
          insert: vi.fn().mockResolvedValue({ data: null, error: null }),
        };
      }),
    };
    (adminSupabase as any).supabaseAdmin = mockSupabase;

    const msgRaw = {
      id: 'gmail-msg-100',
      threadId: 'th-100',
      labelIds: ['INBOX'],
      internalDate: '1700000000000',
      payload: {
        headers: [
          { name: 'From', value: 'Gabriel Carvalho <gabriel@colegio.com.br>' },
          { name: 'To', value: 'bruno@littera.app.br' },
          { name: 'Subject', value: 'Re: redações no padrão ENEM' },
        ],
        body: { data: Buffer.from('Tenho interesse sim, podemos falar quinta às 15h!').toString('base64url') },
      },
    };

    const res = await processarMensagemRecebida(msgRaw, {
      id: 'cx-1',
      email: 'bruno@littera.app.br',
      google_refresh_token: 'rt',
    } as any);

    expect(res.processada).toBe(true);
    expect(res.classificacao).toBe('interessado');
    expect(updateInscricaoMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'respondida', proximo_envio_em: null })
    );
    expect(filaUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'descartado' })
    );
    expect(filaDiscardInMock).toHaveBeenCalledWith('status', ['aguardando_aprovacao', 'aprovado']);
    expect(escolaUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ status_funil: 'respondido' })
    );
  });

  it('webhook da Evolution API pausa sequência e cancela passos futuros imediatamente quando lead responde no WhatsApp', async () => {
    process.env.EVOLUTION_API_KEY = 'secret-evo-webhook';
    delete process.env.ADMIN_WHATSAPP_NUMBER;

    const inscricaoUpdateMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        in: vi.fn().mockReturnValue({
          select: vi.fn().mockResolvedValue({ data: [{ id: 'insc-wa-1' }], error: null }),
        }),
      }),
    });
    const filaDiscardStatusMock = vi.fn().mockResolvedValue({ data: null, error: null });
    const filaUpdateMock = vi.fn().mockReturnValue({
      in: vi.fn().mockReturnValue({
        in: filaDiscardStatusMock,
      }),
    });
    const escolaUpdateMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ data: null, error: null }),
    });

    const mockSupabase = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'contatos') {
          return {
            select: vi.fn().mockReturnValue({
              ilike: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: 'cont-wa-1',
                      escola_id: 'esc-wa-1',
                      nome: 'Gabriel Carvalho',
                      cargo: 'Diretor',
                      telefone: '5511998765432',
                      escolas: {
                        id: 'esc-wa-1',
                        nome: 'Colégio Etapa',
                        cidade: 'São Paulo',
                        uf: 'SP',
                        status_funil: 'contato_enviado',
                      },
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'inscricoes') {
          return {
            update: inscricaoUpdateMock,
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [{ id: 'insc-wa-1' }], error: null }),
            }),
          };
        }
        if (table === 'fila_envios') {
          return { update: filaUpdateMock };
        }
        if (table === 'escolas') {
          return { update: escolaUpdateMock };
        }
        return {
          insert: vi.fn().mockResolvedValue({ data: null, error: null }),
        };
      }),
    };
    (adminSupabase as any).supabaseAdmin = mockSupabase;

    const req = new NextRequest('http://localhost:3000/api/webhooks/evolution', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: 'secret-evo-webhook',
      },
      body: JSON.stringify({
        event: 'messages.upsert',
        data: {
          key: {
            remoteJid: '5511998765432@s.whatsapp.net',
            fromMe: false,
            id: 'evo-inbound-1',
          },
          pushName: 'Gabriel',
          message: { conversation: 'Recebi seu e-mail, podemos conversar amanhã!' },
        },
      }),
    });

    const resp = await evolutionWebhookPost(req);
    const json = await resp.json();

    expect(resp.status).toBe(200);
    expect(json.handled).toBe('lead_reply');
    expect(json.sequencia_pausada).toBe(true);
    expect(escolaUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ status_funil: 'respondido' })
    );
    expect(inscricaoUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'respondida', proximo_envio_em: null })
    );
    expect(filaUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'descartado' })
    );
    expect(filaDiscardStatusMock).toHaveBeenCalledWith('status', ['aguardando_aprovacao', 'aprovado']);
  });

  it('Instagram Assistido extrai handle limpo, gera URL e cria DM personalizada sem mencionar IA', () => {
    expect(extrairHandleInstagramLimpo('https://www.instagram.com/colegio_sigma/?hl=pt-br')).toBe(
      'colegio_sigma'
    );
    expect(extrairHandleInstagramLimpo('https://instagram.com/p/ABC123/')).toBeNull();
    expect(buildInstagramProfileUrl('@colegio_sigma')).toBe(
      'https://instagram.com/colegio_sigma'
    );

    const dm = gerarMensagemDmInstagram({
      nomeEscola: 'Colégio Sigma',
      cidade: 'Brasília',
      decisorNome: 'Gabriel Carvalho',
      gancho: 'Vimos o simulado aberto do Ensino Médio.',
    });
    expect(dm).toContain('Oi, Gabriel!');
    expect(dm).toContain('5 competências');
    expect(contemTermoProibidoLead(dm)).toBe(false);
  });
});
