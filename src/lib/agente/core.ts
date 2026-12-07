import 'server-only';
import { tool } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { formatarTextoParaHtml } from '@/lib/sequencias/render';
import { Contato, Escola, FilaEnvio } from '@/types/database';

export const AGENTE_SYSTEM_PROMPT = `Você é o Agente SDR Conversacional do **Littera**, operando dentro do CRM interno de prospecção B2B.

ICP DO LITTERA:
- Escolas particulares de Ensino Médio e cursinhos pré-vestibular focados em ENEM e vestibulares.
- Decisores: Mantenedores, Diretores Gerais, Diretores Pedagógicos, Coordenadores de Ensino Médio e Coordenadores de Redação.

REGRA OBRIGATÓRIA DE COPYWRITING (INVIOLÁVEL):
- Ao gerar, sugerir ou reescrever qualquer mensagem para prospects (e-mail ou WhatsApp), **NUNCA** mencione "inteligência artificial", "I.A.", "IA" ou termos equivalentes.
- Foque SEMPRE em:
  1. Economia de tempo e dinheiro na correção de redações;
  2. Ganho pedagógico real (devolutivas detalhadas nas 5 competências do ENEM, acompanhamento da evolução por aluno/turma e alívio na sobrecarga dos professores).

DIRETRIZES OPERACIONAIS:
- Sempre consulte as ferramentas (tools) conectadas ao Supabase antes de responder sobre leads, escolas ou fila de envios. Nunca invente escolas, nomes, e-mails ou IDs.
- Responda sempre em português do Brasil, de forma direta, organizada e operacional.
- Quando apresentar listas de leads ou fila pendente, inclua os dados mais úteis (escola, cidade/UF, score, decisor, cargo, e-mail/WhatsApp e IDs quando o operador precisar aprovar, pausar ou reescrever).
- Para ações críticas (aprovar envio, pausar sequência ou reescrever mensagem na fila), informe claramente qual item foi ou será alterado.`;

export function contemMencaoProibidaIA(texto: string): boolean {
  const normalizado = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return (
    normalizado.includes('inteligencia artificial') ||
    /\bi\.?a\.?\b/.test(normalizado)
  );
}

export function getAgenteApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
}

export function getAgenteModel() {
  const apiKey = getAgenteApiKey();
  if (!apiKey) {
    throw new Error(
      'Variável de ambiente GEMINI_API_KEY (ou GOOGLE_GENERATIVE_AI_API_KEY) não configurada no servidor.'
    );
  }
  const google = createGoogleGenerativeAI({ apiKey });
  const modelId = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  return google(modelId);
}

export function criarToolsAgente(options?: { requireApproval?: boolean }) {
  const requireApproval = options?.requireApproval ?? true;

  return {
    buscar_melhores_leads: tool({
      description:
        'Busca escolas e seus decisores no Supabase filtrando por cidade, UF, score mínimo e status no funil.',
      inputSchema: z.object({
        cidade: z.string().optional().describe('Filtro parcial por cidade (ex: Brasília)'),
        uf: z.string().max(2).optional().describe('Sigla do estado com 2 letras (ex: DF, SP)'),
        score_minimo: z
          .number()
          .min(0)
          .max(100)
          .optional()
          .describe('Score mínimo da escola (0 a 100)'),
        status_funil: z
          .enum([
            'novo',
            'em_sequencia',
            'contato_enviado',
            'respondido',
            'reuniao_agendada',
          ])
          .optional()
          .describe('Status específico no funil comercial'),
        limite: z
          .number()
          .int()
          .min(1)
          .max(25)
          .default(10)
          .describe('Quantidade máxima de escolas retornadas'),
      }),
      execute: async ({ cidade, uf, score_minimo, status_funil, limite }) => {
        let query = supabaseAdmin
          .from('escolas')
          .select(
            'id, nome, cidade, uf, score, status_funil, status_qualificacao, matriculas_em, telefone, email_geral, contatos(id, nome, cargo, tipo, email, email_status, telefone, principal, descadastrado)'
          )
          .order('score', { ascending: false, nullsFirst: false })
          .limit(limite);

        if (cidade && cidade.trim()) {
          query = query.ilike('cidade', `%${cidade.trim()}%`);
        }
        if (uf && uf.trim()) {
          query = query.eq('uf', uf.trim().toUpperCase());
        }
        if (typeof score_minimo === 'number') {
          query = query.gte('score', score_minimo);
        }
        if (status_funil) {
          query = query.eq('status_funil', status_funil);
        } else {
          query = query.not('status_funil', 'in', '("sem_interesse","descadastrado")');
        }

        const { data, error } = await query;

        if (error) {
          return {
            sucesso: false,
            erro: `Erro ao consultar escolas no Supabase: ${error.message}`,
            leads: [],
          };
        }

        const rows = (data ?? []) as Array<
          Pick<
            Escola,
            | 'id'
            | 'nome'
            | 'cidade'
            | 'uf'
            | 'score'
            | 'status_funil'
            | 'status_qualificacao'
            | 'matriculas_em'
            | 'telefone'
            | 'email_geral'
          > & { contatos?: Contato[] }
        >;

        const leads = rows.map((escola) => {
          const contatosAtivos = (escola.contatos ?? [])
            .filter((c) => !c.descadastrado)
            .sort((a, b) => Number(b.principal) - Number(a.principal));
          const decisor = contatosAtivos[0] ?? null;

          return {
            escola_id: escola.id,
            nome_escola: escola.nome,
            cidade: escola.cidade,
            uf: escola.uf,
            score: escola.score ?? 0,
            status_funil: escola.status_funil,
            matriculas_em: escola.matriculas_em,
            decisor_nome: decisor?.nome ?? 'Sem decisor nominado',
            decisor_cargo: decisor?.cargo ?? decisor?.tipo ?? 'Contato institucional',
            email: decisor?.email ?? escola.email_geral ?? null,
            email_status: decisor?.email_status ?? null,
            telefone_whatsapp: decisor?.telefone ?? escola.telefone ?? null,
            total_decisores: contatosAtivos.length,
          };
        });

        return {
          sucesso: true,
          total: leads.length,
          leads,
        };
      },
    }),

    listar_fila_pendente: tool({
      description:
        'Lista os próximos envios pendentes de aprovação ou já aprovados/agendados na fila de sequências.',
      inputSchema: z.object({
        status: z
          .enum(['aguardando_aprovacao', 'aprovado', 'todos'])
          .default('aguardando_aprovacao')
          .describe('Status dos itens na fila de envios'),
        limite: z
          .number()
          .int()
          .min(1)
          .max(30)
          .default(15)
          .describe('Máximo de itens retornados'),
      }),
      execute: async ({ status, limite }) => {
        let query = supabaseAdmin
          .from('fila_envios')
          .select(
            'id, inscricao_id, canal, para, assunto, corpo_texto, status, agendado_para, inscricoes(id, status, escola_id, escolas(nome, cidade, uf)), contatos(nome, cargo), sequencia_passos(ordem)'
          )
          .order('agendado_para', { ascending: true })
          .limit(limite);

        if (status === 'todos') {
          query = query.in('status', ['aguardando_aprovacao', 'aprovado']);
        } else {
          query = query.eq('status', status);
        }

        const { data, error } = await query;

        if (error) {
          return {
            sucesso: false,
            erro: `Erro ao consultar fila_envios: ${error.message}`,
            itens: [],
          };
        }

        type FilaJoin = Pick<
          FilaEnvio,
          'id' | 'inscricao_id' | 'canal' | 'para' | 'assunto' | 'corpo_texto' | 'status' | 'agendado_para'
        > & {
          inscricoes?: {
            id: string;
            status: string;
            escola_id: string;
            escolas?: { nome: string; cidade: string; uf: string } | null;
          } | null;
          contatos?: { nome: string | null; cargo: string | null } | null;
          sequencia_passos?: { ordem: number } | null;
        };

        const itens = ((data ?? []) as unknown as FilaJoin[]).map((item) => ({
          fila_id: item.id,
          inscricao_id: item.inscricao_id,
          canal: item.canal ?? 'email',
          escola_nome: item.inscricoes?.escolas?.nome ?? 'Escola',
          cidade_uf: item.inscricoes?.escolas
            ? `${item.inscricoes.escolas.cidade}/${item.inscricoes.escolas.uf}`
            : null,
          decisor_nome: item.contatos?.nome ?? null,
          decisor_cargo: item.contatos?.cargo ?? null,
          para: item.para,
          assunto: item.assunto,
          corpo_texto: item.corpo_texto,
          status: item.status,
          passo_ordem: item.sequencia_passos?.ordem ?? 1,
          agendado_para: item.agendado_para,
        }));

        return {
          sucesso: true,
          total: itens.length,
          itens,
        };
      },
    }),

    aprovar_ou_pausar_envio: tool({
      description:
        'Aprova um item pendente da fila para disparo ou pausa a sequência (inscrição) de um lead no Supabase.',
      needsApproval: requireApproval,
      inputSchema: z.object({
        acao: z
          .enum(['aprovar_envio', 'pausar_sequencia'])
          .describe('Ação a ser executada: aprovar_envio ou pausar_sequencia'),
        fila_id: z
          .string()
          .optional()
          .describe('ID do item na tabela fila_envios (obrigatório quando acao = aprovar_envio)'),
        inscricao_id: z
          .string()
          .optional()
          .describe('ID da inscrição na tabela inscricoes (obrigatório quando acao = pausar_sequencia)'),
        escola_nome: z
          .string()
          .optional()
          .describe('Nome da escola para clareza na confirmação exibida ao operador'),
      }),
      execute: async ({ acao, fila_id, inscricao_id, escola_nome }) => {
        if (acao === 'aprovar_envio') {
          if (!fila_id) {
            return {
              sucesso: false,
              erro: 'fila_id é obrigatório para aprovar um envio na fila.',
            };
          }

          const { error } = await supabaseAdmin
            .from('fila_envios')
            .update({ status: 'aprovado' })
            .eq('id', fila_id);

          if (error) {
            return { sucesso: false, erro: error.message };
          }

          return {
            sucesso: true,
            acao,
            fila_id,
            mensagem: `Envio ${fila_id}${escola_nome ? ` (${escola_nome})` : ''} aprovado para disparo.`,
          };
        }

        if (!inscricao_id) {
          return {
            sucesso: false,
            erro: 'inscricao_id é obrigatório para pausar a sequência de um lead.',
          };
        }

        const { error } = await supabaseAdmin
          .from('inscricoes')
          .update({
            status: 'pausada',
            atualizado_em: new Date().toISOString(),
          })
          .eq('id', inscricao_id);

        if (error) {
          return { sucesso: false, erro: error.message };
        }

        return {
          sucesso: true,
          acao,
          inscricao_id,
          mensagem: `Sequência ${inscricao_id}${escola_nome ? ` (${escola_nome})` : ''} pausada com sucesso.`,
        };
      },
    }),

    reescrever_mensagem_lead: tool({
      description:
        'Atualiza o assunto e o corpo de uma mensagem pendente na fila_envios antes do disparo, sem mencionar inteligência artificial ou I.A.',
      needsApproval: requireApproval,
      inputSchema: z.object({
        fila_id: z.string().describe('ID do item na tabela fila_envios'),
        escola_nome: z
          .string()
          .optional()
          .describe('Nome da escola para referência visual na confirmação'),
        novo_assunto: z
          .string()
          .min(3)
          .describe('Novo assunto do e-mail (sem mencionar I.A. ou inteligência artificial)'),
        novo_corpo_texto: z
          .string()
          .min(10)
          .describe('Novo corpo de texto da mensagem (sem mencionar I.A. ou inteligência artificial)'),
      }),
      execute: async ({ fila_id, escola_nome, novo_assunto, novo_corpo_texto }) => {
        if (
          contemMencaoProibidaIA(novo_assunto) ||
          contemMencaoProibidaIA(novo_corpo_texto)
        ) {
          return {
            sucesso: false,
            erro: 'Regra do Littera violada: a mensagem não pode mencionar "inteligência artificial" ou "I.A.". Reescreva focando em economia de tempo, redução de custos e ganho pedagógico.',
          };
        }

        const assuntoLimpo = novo_assunto.trim();
        const corpoLimpo = novo_corpo_texto.trim();
        const corpoHtml = formatarTextoParaHtml(corpoLimpo);

        const { error } = await supabaseAdmin
          .from('fila_envios')
          .update({
            assunto: assuntoLimpo,
            corpo_texto: corpoLimpo,
            corpo_html: corpoHtml,
          })
          .eq('id', fila_id);

        if (error) {
          return { sucesso: false, erro: error.message };
        }

        return {
          sucesso: true,
          fila_id,
          assunto: assuntoLimpo,
          mensagem: `Mensagem da fila ${fila_id}${escola_nome ? ` (${escola_nome})` : ''} atualizada com sucesso.`,
        };
      },
    }),
  };
}
