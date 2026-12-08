import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  construirPayloadBrevo,
  enviarEmailViaBrevo,
  resolverAuditBcc,
} from '@/lib/envio/brevo';
import { POST as brevoWebhookPost, resolverStatusEntrega } from '@/app/api/webhooks/brevo/route';
import * as adminSupabase from '@/lib/supabase/admin';

vi.mock('@/lib/supabase/admin', () => ({
  getAdminSupabase: vi.fn(),
  supabaseAdmin: {},
}));

describe('Fase 1: Rastreamento Brevo, Auditoria BCC e Webhook', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.BREVO_AUDIT_BCC;
    delete process.env.BREVO_WEBHOOK_SECRET;
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it('inclui BREVO_AUDIT_BCC no payload quando definido e diferente do destinatário', () => {
    process.env.BREVO_AUDIT_BCC = 'auditoria@grupolittera.com.br';

    const { payload, auditBcc } = construirPayloadBrevo({
      remetente: { name: 'Bruno', email: 'bruno@grupolittera.com.br' },
      destinatario: { name: 'Diretor', email: 'diretor@escola.com.br' },
      assunto: 'Teste',
      conteudoHtml: '<p>Olá</p>',
      conteudoTexto: 'Olá',
      unsubscribeUrl: 'https://crm-littera.vercel.app/descadastro?t=123',
    });

    expect(auditBcc).toBe('auditoria@grupolittera.com.br');
    expect(payload.bcc).toEqual([{ email: 'auditoria@grupolittera.com.br' }]);

    // Não duplica caso seja o mesmo endereço do destinatário
    expect(resolverAuditBcc('auditoria@grupolittera.com.br')).toBeNull();
  });

  it('salva messageId em fila_envios quando o Brevo retorna sucesso e registra erro HTTP no banco quando falha', async () => {
    const filaUpdates: Array<Record<string, unknown>> = [];
    const interacaoInserts: Array<Record<string, unknown>> = [];

    const mockClient = {
      from: vi.fn((table: string) => {
        if (table === 'fila_envios') {
          return {
            update: (payload: Record<string, unknown>) => {
              filaUpdates.push(payload);
              return { eq: vi.fn().mockResolvedValue({ data: null, error: null }) };
            },
          };
        }
        if (table === 'interacoes') {
          return {
            insert: (payload: Record<string, unknown>) => {
              interacaoInserts.push(payload);
              return Promise.resolve({ data: null, error: null });
            },
          };
        }
        return {};
      }),
    };

    vi.mocked(adminSupabase.getAdminSupabase).mockReturnValue(mockClient as unknown as ReturnType<typeof adminSupabase.getAdminSupabase>);

    // 1. Cenário de sucesso HTTP 201 com messageId
    global.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ messageId: '<msg-brevo-999@smtp-relay.mailin.fr>' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    ) as unknown as typeof fetch;

    const okRes = await enviarEmailViaBrevo(
      {
        remetente: { name: 'Bruno', email: 'bruno@grupolittera.com.br' },
        destinatario: { email: 'bruno@grupolittera.com.br' },
        assunto: 'Teste Brevo',
        conteudoHtml: '<p>Oi</p>',
        conteudoTexto: 'Oi',
        unsubscribeUrl: 'https://crm-littera.vercel.app/descadastro?t=abc',
        persistencia: { filaEnvioId: 'fila-1', escolaId: 'esc-1', contatoId: 'cont-1' },
      },
      'xkeysib-test-key'
    );

    expect(okRes.provedorMessageId).toBe('<msg-brevo-999@smtp-relay.mailin.fr>');
    expect(filaUpdates[0]).toEqual(
      expect.objectContaining({
        status: 'enviado',
        provider_message_id: '<msg-brevo-999@smtp-relay.mailin.fr>',
        delivery_status: 'enviado_brevo',
        erro: null,
      })
    );

    // 2. Cenário de erro HTTP 400 do Brevo
    global.fetch = vi.fn().mockResolvedValueOnce(
      new Response('{"code":"invalid_parameter","message":"sender domain invalid"}', {
        status: 400,
        statusText: 'Bad Request',
      })
    ) as unknown as typeof fetch;

    await expect(
      enviarEmailViaBrevo(
        {
          remetente: { name: 'Bruno', email: 'bruno@grupolittera.com.br' },
          destinatario: { email: 'bruno@grupolittera.com.br' },
          assunto: 'Teste Erro Brevo',
          conteudoHtml: '<p>Oi</p>',
          conteudoTexto: 'Oi',
          unsubscribeUrl: 'https://crm-littera.vercel.app/descadastro?t=abc',
          persistencia: { filaEnvioId: 'fila-2', escolaId: 'esc-1', contatoId: 'cont-1' },
        },
        'xkeysib-test-key'
      )
    ).rejects.toThrow(/Falha no envio via Brevo API \(400\)/);

    expect(filaUpdates[1]).toEqual(
      expect.objectContaining({
        status: 'erro',
        delivery_status: 'erro',
      })
    );
    expect(String(filaUpdates[1].erro)).toContain('400');
    expect(interacaoInserts[0]).toEqual(
      expect.objectContaining({
        tipo: 'email_erro',
        escola_id: 'esc-1',
      })
    );
  });

  it('evita rebaixamento de status de abertura quando evento delivered chega atrasado', () => {
    expect(resolverStatusEntrega('enviado_brevo', 'entregue')).toBe('entregue');
    expect(resolverStatusEntrega('entregue', 'aberto')).toBe('aberto');
    expect(resolverStatusEntrega('aberto', 'entregue')).toBe('aberto');
    expect(resolverStatusEntrega('aberto', 'bounce_permanente')).toBe('bounce_permanente');
  });

  it('webhook do Brevo atualiza fila_envios para entregue/aberto e invalida e-mail em hard_bounce ou blocked', async () => {
    const filaUpdates: Array<Record<string, unknown>> = [];
    const contatoUpdates: Array<Record<string, unknown>> = [];
    const inscricaoUpdates: Array<Record<string, unknown>> = [];
    const interacaoUpdates: Array<Record<string, unknown>> = [];
    const interacaoInserts: Array<Record<string, unknown>> = [];

    let deliveryAtual: string | null = 'enviado_brevo';

    const mockAdmin = {
      from: vi.fn((table: string) => {
        if (table === 'interacoes') {
          return {
            select: () => ({
              in: () => ({
                order: () => ({
                  limit: () => ({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: {
                        id: 'int-1',
                        escola_id: 'esc-1',
                        contato_id: 'cont-1',
                        metadata: { para: 'diretor@escola.com.br', status_entrega: deliveryAtual },
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              interacaoUpdates.push(payload);
              return { eq: vi.fn().mockResolvedValue({ data: null, error: null }) };
            },
            insert: (payload: Record<string, unknown>) => {
              interacaoInserts.push(payload);
              return Promise.resolve({ data: null, error: null });
            },
          };
        }
        if (table === 'fila_envios') {
          return {
            select: () => ({
              in: () => ({
                order: () => ({
                  limit: () => ({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: {
                        id: 'fila-1',
                        inscricao_id: 'insc-1',
                        contato_id: 'cont-1',
                        para: 'diretor@escola.com.br',
                        status: 'enviado',
                        delivery_status: deliveryAtual,
                        delivery_detalhes: {},
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              if ('delivery_status' in payload && typeof payload.delivery_status === 'string') {
                deliveryAtual = payload.delivery_status;
              }
              filaUpdates.push(payload);
              return {
                eq: vi.fn().mockResolvedValue({ data: null, error: null }),
                in: () => ({
                  in: vi.fn().mockResolvedValue({ data: null, error: null }),
                }),
              };
            },
          };
        }
        if (table === 'contatos') {
          return {
            update: (payload: Record<string, unknown>) => {
              contatoUpdates.push(payload);
              return {
                eq: vi.fn().mockResolvedValue({ data: null, error: null }),
                ilike: vi.fn().mockResolvedValue({ data: null, error: null }),
              };
            },
          };
        }
        if (table === 'escolas') {
          return {
            update: () => ({
              ilike: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          };
        }
        if (table === 'inscricoes') {
          return {
            update: (payload: Record<string, unknown>) => {
              inscricaoUpdates.push(payload);
              return {
                eq: () => ({
                  in: () => ({
                    select: vi.fn().mockResolvedValue({ data: [{ id: 'insc-1' }], error: null }),
                  }),
                }),
              };
            },
          };
        }
        return {
          upsert: vi.fn().mockResolvedValue({ data: null, error: null }),
        };
      }),
    };

    (adminSupabase as unknown as { supabaseAdmin: unknown }).supabaseAdmin = mockAdmin;

    const criarReq = (body: Record<string, unknown>) =>
      new NextRequest('https://crm-littera.vercel.app/api/webhooks/brevo', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

    // 1. Evento delivered -> Entregue
    const resDelivered = await brevoWebhookPost(
      criarReq({
        event: 'delivered',
        email: 'diretor@escola.com.br',
        'message-id': '<msg-1@smtp-relay.mailin.fr>',
      })
    );
    const jsonDelivered = await resDelivered.json();
    expect(jsonDelivered.status_entrega).toBe('entregue');
    expect(jsonDelivered.fila_atualizada).toBe(true);
    expect(filaUpdates[0]).toEqual(expect.objectContaining({ delivery_status: 'entregue' }));

    // 2. Evento unique_opened -> Aberto
    const resOpened = await brevoWebhookPost(
      criarReq({
        event: 'unique_opened',
        email: 'diretor@escola.com.br',
        'message-id': '<msg-1@smtp-relay.mailin.fr>',
      })
    );
    const jsonOpened = await resOpened.json();
    expect(jsonOpened.status_entrega).toBe('aberto');

    // 3. Evento blocked -> marca contato como inválido e pausa inscrição
    const resBlocked = await brevoWebhookPost(
      criarReq({
        event: 'blocked',
        email: 'diretor@escola.com.br',
        'message-id': '<msg-1@smtp-relay.mailin.fr>',
        reason: 'Domain blocked',
      })
    );
    const jsonBlocked = await resBlocked.json();
    expect(jsonBlocked.status_entrega).toBe('bloqueado');
    expect(contatoUpdates.some((u) => u.email_status === 'invalido')).toBe(true);
    expect(inscricaoUpdates.some((u) => u.status === 'bounce')).toBe(true);
    expect(interacaoInserts.some((i) => i.tipo === 'email_bounce')).toBe(true);
    expect(interacaoUpdates.length).toBeGreaterThanOrEqual(3);
  });
});
