import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { enviarEmail } from '@/lib/envio/enviarEmail';
import { enviarMensagemWhatsApp, validarNumeroWhatsApp } from '@/lib/whatsapp';
import { podeEnviarEmail } from '@/lib/envio/regrasEnvio';
import { carregarFeriadosSet } from '@/actions/sequencias';
import { estaNaJanelaDeEnvio, agendarProximoPasso } from './janelas';
import { renderizarPasso } from './render';
import { linkAgenda } from '@/lib/agendamento/link';
import {
  Inscricao,
  SequenciaPasso,
  Sequencia,
  Contato,
  Escola,
  FilaEnvio,
} from '@/types/database';

export interface MotorExecucaoResultado {
  executou: boolean;
  motivo?: string;
  inscricoesProcessadas: number;
  enviosRealizados: number;
  erros: string[];
}

/**
 * Verifica condições de parada automáticas da inscrição:
 * 1. Escola com status 'respondido', 'reuniao_agendada', 'sem_interesse' ou 'descadastrado'
 * 2. Contato descadastrado ou e-mail na tabela de descadastros
 * 3. Bounce registrado para este contato/escola
 */
async function verificarCondicoesParada(
  inscricao: Inscricao,
  escola: Escola,
  contato: Contato | null
): Promise<{ parar: boolean; motivo?: string }> {
  // 1. Status do funil da escola
  const statusParada = ['respondido', 'reuniao_agendada', 'sem_interesse', 'descadastrado'];
  if (statusParada.includes(escola.status_funil)) {
    return { parar: true, motivo: `escola_status_${escola.status_funil}` };
  }

  // 2. Descadastro do contato
  if (contato) {
    if (contato.descadastrado) {
      return { parar: true, motivo: 'contato_descadastrado' };
    }

    if (contato.email) {
      const { data: desc } = await supabaseAdmin
        .from('descadastros')
        .select('email')
        .eq('email', contato.email.trim().toLowerCase())
        .maybeSingle();

      if (desc) {
        return { parar: true, motivo: 'email_em_descadastros' };
      }
    }
  }

  // 3. Bounce registrado para o contato da inscrição (e-mail definitivamente inválido)
  if (contato?.email) {
    if (contato.email_status === 'invalido') {
      return { parar: true, motivo: 'email_invalido' };
    }

    const { data: bounce } = await supabaseAdmin
      .from('interacoes')
      .select('id')
      .eq('contato_id', contato.id)
      .eq('tipo', 'email_bounce')
      .limit(1)
      .maybeSingle();

    if (bounce) {
      return { parar: true, motivo: 'email_bounce_registrado' };
    }
  }

  return { parar: false };
}

type CanalPasso = 'email' | 'whatsapp' | 'instagram';

export function canalDoPasso(passo: Pick<SequenciaPasso, 'canal' | 'tipo'> | null | undefined): CanalPasso {
  if (!passo) return 'email';
  if (passo.canal === 'whatsapp' || passo.tipo === 'whatsapp') return 'whatsapp';
  if (passo.canal === 'instagram' || passo.tipo === 'instagram') return 'instagram';
  return 'email';
}

/**
 * Normaliza o @ do Instagram a partir de handle ou URL.
 */
export function normalizarHandleInstagram(valor?: string | null): string {
  if (!valor) return '';
  return valor
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^instagram\.com\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    .trim();
}

/**
 * Avança a inscrição depois que o passo `ordemAtual` foi enviado (por qualquer canal):
 * agenda o próximo passo ativo ou conclui a sequência.
 */
export async function avancarInscricaoAposEnvio(params: {
  inscricaoId: string;
  sequenciaId: string;
  ordemAtual: number;
  feriadosSet?: Set<string>;
  extras?: Record<string, unknown>;
}): Promise<void> {
  const feriadosSet = params.feriadosSet ?? (await carregarFeriadosSet());

  const { data: proximos } = await supabaseAdmin
    .from('sequencia_passos')
    .select('*')
    .eq('sequencia_id', params.sequenciaId)
    .gt('ordem', params.ordemAtual)
    .eq('ativo', true)
    .order('ordem', { ascending: true })
    .limit(1);

  const proximoPasso = proximos && proximos[0] ? (proximos[0] as SequenciaPasso) : null;

  const update: Record<string, unknown> = {
    ...(params.extras || {}),
    passo_atual: params.ordemAtual,
    atualizado_em: new Date().toISOString(),
  };

  if (proximoPasso) {
    update.proximo_envio_em = agendarProximoPasso(new Date(), proximoPasso.dias_apos_anterior, feriadosSet).toISOString();
    update.status = 'ativa';
  } else {
    update.proximo_envio_em = null;
    update.status = 'concluida';
    update.motivo_fim = 'Sequência concluída';
  }

  await supabaseAdmin.from('inscricoes').update(update).eq('id', params.inscricaoId);
}

/**
 * Pausa a inscrição com um motivo legível em vez de deixá-la travada gerando o mesmo erro a cada rodada.
 */
async function pausarInscricaoComMotivo(inscricaoId: string, motivo: string): Promise<void> {
  await supabaseAdmin
    .from('inscricoes')
    .update({
      status: 'pausada',
      motivo_fim: motivo.slice(0, 500),
      atualizado_em: new Date().toISOString(),
    })
    .eq('id', inscricaoId);
}

/**
 * Seleciona outro contato qualificado da escola para o passo multithread (toque 4)
 * Prioridade: mantenedor > diretor_geral > diretor_pedagogico > coordenador_em > outro
 */
async function selecionarOutroContatoQualificado(
  escolaId: string,
  contatoAtualId?: string | null
): Promise<Contato | null> {
  const { data: contatos } = await supabaseAdmin
    .from('contatos')
    .select('*')
    .eq('escola_id', escolaId);

  if (!contatos || contatos.length === 0) return null;

  const ordemTipos: Record<string, number> = {
    mantenedor: 1,
    diretor_geral: 2,
    diretor_pedagogico: 3,
    coordenador_em: 4,
    outro: 5,
    secretaria: 6,
  };

  const outrosElegiveis = (contatos as Contato[])
    .filter((c) => c.id !== contatoAtualId && !c.descadastrado && Boolean(c.email) && podeEnviarEmail(c.email_status))
    .sort((a, b) => {
      const pesoA = ordemTipos[a.tipo || 'outro'] || 99;
      const pesoB = ordemTipos[b.tipo || 'outro'] || 99;
      return pesoA - pesoB;
    });

  return outrosElegiveis[0] || null;
}

/**
 * Executa uma rodada do motor de sequências:
 * 1. Valida se está na janela comercial permitida (Brasília, dias úteis, 08h-11h30 / 14h-17h, fora de feriados)
 * 2. Processa inscrições ativas elegíveis, checando regras de parada e preparando o próximo passo na fila
 * 3. Dispara itens aprovados da fila de envio com espaçamento e cabeçalhos de thread (In-Reply-To / References)
 */
export async function executarMotorSequencias(options?: {
  forcarJanela?: boolean;
  limite?: number;
}): Promise<MotorExecucaoResultado> {
  const feriadosSet = await carregarFeriadosSet();
  const agora = new Date();

  // 1. Checagem de janela comercial
  const naJanela = estaNaJanelaDeEnvio(agora, feriadosSet);
  if (!naJanela && !options?.forcarJanela) {
    return {
      executou: false,
      motivo: 'fora_da_janela_comercial',
      inscricoesProcessadas: 0,
      enviosRealizados: 0,
      erros: [],
    };
  }

  const limite = options?.limite || 10;
  const erros: string[] = [];
  let inscricoesProcessadas = 0;
  let enviosRealizados = 0;

  // 2. PARTE A: Enfileirar próximos passos das inscrições ativas
  const { data: inscricoes, error: inscricoesErr } = await supabaseAdmin.rpc(
    'obter_inscricoes_para_processar',
    { p_limite: limite }
  );

  if (inscricoesErr) {
    erros.push(`Erro ao obter inscrições: ${inscricoesErr.message}`);
  } else if (inscricoes && inscricoes.length > 0) {
    for (const inscricao of inscricoes as Inscricao[]) {
      try {
        // Carrega escola e contato
        const [{ data: escola }, { data: contato }, { data: sequencia }] = await Promise.all([
          supabaseAdmin.from('escolas').select('*').eq('id', inscricao.escola_id).single(),
          inscricao.contato_id
            ? supabaseAdmin.from('contatos').select('*').eq('id', inscricao.contato_id).single()
            : Promise.resolve({ data: null }),
          supabaseAdmin.from('sequencias').select('*').eq('id', inscricao.sequencia_id).single(),
        ]);

        if (!escola || !sequencia) {
          erros.push(`Inscrição ${inscricao.id} com escola ou sequência inexistente.`);
          continue;
        }

        // Verifica regras de parada
        const parada = await verificarCondicoesParada(inscricao, escola as Escola, (contato as Contato) || null);
        if (parada.parar) {
          await supabaseAdmin
            .from('inscricoes')
            .update({
              status: parada.motivo?.includes('bounce') || parada.motivo === 'email_invalido' ? 'bounce' : 'cancelada',
              motivo_fim: parada.motivo,
              atualizado_em: new Date().toISOString(),
            })
            .eq('id', inscricao.id);

          // Descarta itens pendentes da fila para esta inscrição
          await supabaseAdmin
            .from('fila_envios')
            .update({ status: 'descartado', erro: `Inscrição cancelada: ${parada.motivo}` })
            .eq('inscricao_id', inscricao.id)
            .in('status', ['aguardando_aprovacao', 'aprovado']);

          inscricoesProcessadas++;
          continue;
        }

        // Determina o próximo passo ativo (pula passos desativados em vez de travar)
        const { data: passosSeguintes } = await supabaseAdmin
          .from('sequencia_passos')
          .select('*')
          .eq('sequencia_id', inscricao.sequencia_id)
          .gt('ordem', inscricao.passo_atual || 0)
          .eq('ativo', true)
          .order('ordem', { ascending: true })
          .limit(1);

        const passo = passosSeguintes && passosSeguintes.length > 0 ? (passosSeguintes[0] as SequenciaPasso) : null;

        if (!passo) {
          // Não há mais passos: sequência concluída
          await supabaseAdmin
            .from('inscricoes')
            .update({
              status: 'concluida',
              motivo_fim: 'Sequência concluída',
              proximo_envio_em: null,
              atualizado_em: new Date().toISOString(),
            })
            .eq('id', inscricao.id);
          inscricoesProcessadas++;
          continue;
        }

        // Verifica se já existe item enfileirado para este passo desta inscrição
        const { data: itensExistentes } = await supabaseAdmin
          .from('fila_envios')
          .select('id, status')
          .eq('inscricao_id', inscricao.id)
          .eq('passo_id', passo.id)
          .in('status', ['aguardando_aprovacao', 'aprovado'])
          .limit(1);

        if (itensExistentes && itensExistentes.length > 0) {
          // Já está na fila aguardando ação, não duplica
          inscricoesProcessadas++;
          continue;
        }

        const canal = canalDoPasso(passo);

        // Se for multithread (toque 4), tenta buscar outro contato
        let contatoAlvo = contato as Contato | null;
        let pularMotivo: string | null = null;

        if (passo.tipo === 'email_outro_contato') {
          const outroContato = await selecionarOutroContatoQualificado(inscricao.escola_id, inscricao.contato_id);
          if (outroContato) {
            contatoAlvo = outroContato;
          } else {
            pularMotivo = 'sem outro contato qualificado';
          }
        }

        let destinoEnvio = '';

        if (!pularMotivo) {
          if (canal === 'whatsapp') {
            const telefoneBruto = contatoAlvo?.telefone || (escola as Escola).telefone || '';
            const validacaoWa = validarNumeroWhatsApp(telefoneBruto);
            if (validacaoWa.valido) destinoEnvio = validacaoWa.numeroFormatado;
            else pularMotivo = `sem WhatsApp válido (${validacaoWa.motivo || 'inválido'})`;
          } else if (canal === 'instagram') {
            const esc = escola as Escola & { instagram_handle?: string | null; instagram_url?: string | null };
            const handle =
              normalizarHandleInstagram(esc.instagram_handle) ||
              normalizarHandleInstagram(esc.instagram_url) ||
              normalizarHandleInstagram((contatoAlvo as (Contato & { instagram_url?: string | null }) | null)?.instagram_url);
            if (handle) destinoEnvio = `@${handle}`;
            else pularMotivo = 'escola sem Instagram';
          } else if (contatoAlvo?.email && !contatoAlvo.descadastrado) {
            if (
              !contatoAlvo.email_status ||
              contatoAlvo.email_status === 'nao_verificado' ||
              contatoAlvo.email_status === 'desconhecido'
            ) {
              try {
                const { verificarEmailComCache } = await import('@/lib/verificador-email');
                const verif = await verificarEmailComCache(contatoAlvo.email);
                contatoAlvo.email_status = verif.status;
                await supabaseAdmin
                  .from('contatos')
                  .update({
                    email_status: verif.status,
                    email_verificado_em: new Date().toISOString(),
                  })
                  .eq('id', contatoAlvo.id);
              } catch (errVerif) {
                console.warn(`Falha ao verificar ${contatoAlvo.email} no motor:`, errVerif);
              }
            }

            if (podeEnviarEmail(contatoAlvo.email_status)) {
              destinoEnvio = contatoAlvo.email.trim().toLowerCase();
            } else {
              pularMotivo = `e-mail não elegível (${contatoAlvo.email_status})`;
            }
          } else {
            pularMotivo = contatoAlvo?.descadastrado
              ? 'contato descadastrado'
              : 'contato sem e-mail';
          }
        }

        // Passo impossível para este lead: pula para o próximo em vez de travar a inscrição
        if (pularMotivo) {
          await avancarInscricaoAposEnvio({
            inscricaoId: inscricao.id,
            sequenciaId: inscricao.sequencia_id,
            ordemAtual: passo.ordem,
            feriadosSet,
          });
          erros.push(`Escola ${(escola as Escola).nome}: passo ${passo.ordem} (${canal}) pulado — ${pularMotivo}.`);
          inscricoesProcessadas++;
          continue;
        }

        // Busca dados da caixa para remetente
        let nomeRemetente = 'Bruno Pinho — Fundador, Littera (littera.app.br)';
        if (inscricao.caixa_envio_id) {
          const { data: cx } = await supabaseAdmin
            .from('caixas_envio')
            .select('nome_remetente')
            .eq('id', inscricao.caixa_envio_id)
            .maybeSingle();
          if (cx?.nome_remetente) {
            nomeRemetente = `${cx.nome_remetente} — Fundador, Littera (littera.app.br)`;
          }
        }

        const assuntoPadrao = canal === 'whatsapp' ? 'Mensagem WhatsApp' : canal === 'instagram' ? 'DM Instagram' : '';

        // Renderiza conteúdo do passo
        const renderResult = await renderizarPasso({
          assuntoTemplate: passo.assunto_template || assuntoPadrao,
          corpoTemplate: passo.corpo_template,
          variaveis: {
            primeiro_nome: contatoAlvo?.nome || null,
            escola: (escola as Escola).nome,
            cidade: (escola as Escola).cidade || 'Brasília',
            cargo: contatoAlvo?.cargo || 'Direção Pedagógica',
            gancho: (escola as Escola).gancho_personalizacao,
            link_agenda: linkAgenda(escola as Escola, contatoAlvo),
            remetente: nomeRemetente,
          },
          usarIa: passo.usar_ia,
          ordemPasso: passo.ordem,
        });

        if (!renderResult.sucesso) {
          // Erro de modelo não se resolve sozinho: pausa a inscrição com o motivo visível em /sequencias
          const motivo = `Falha ao montar o toque ${passo.ordem}: ${renderResult.erro}`;
          await pausarInscricaoComMotivo(inscricao.id, motivo);
          erros.push(`${(escola as Escola).nome}: ${motivo}`);
          inscricoesProcessadas++;
          continue;
        }

        // Instagram é sempre semi-automático: vai para revisão humana em /fila
        const modoAprovacao = Boolean((sequencia as Sequencia).modo_aprovacao) || canal === 'instagram';
        const statusFila = modoAprovacao ? 'aguardando_aprovacao' : 'aprovado';

        // Insere na fila de envios
        const { error: filaInsertErr } = await supabaseAdmin.from('fila_envios').insert({
          inscricao_id: inscricao.id,
          passo_id: passo.id,
          contato_id: contatoAlvo?.id || null,
          canal,
          para: destinoEnvio,
          assunto: renderResult.assunto || assuntoPadrao || 'Mensagem',
          corpo_html: renderResult.corpoHtml,
          corpo_texto: renderResult.corpoTexto,
          status: statusFila,
          agendado_para: agora.toISOString(),
        });

        if (filaInsertErr) {
          erros.push(`Erro ao enfileirar passo ${passo.ordem} da escola ${(escola as Escola).nome}: ${filaInsertErr.message}`);
          continue;
        }

        // Atualiza a inscrição para evitar nova seleção enquanto aguarda envio/aprovação
        await supabaseAdmin
          .from('inscricoes')
          .update({
            proximo_envio_em: new Date(agora.getTime() + 24 * 60 * 60 * 1000).toISOString(),
            atualizado_em: new Date().toISOString(),
          })
          .eq('id', inscricao.id);

        inscricoesProcessadas++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        erros.push(`Exceção ao processar inscrição ${inscricao.id}: ${msg}`);
      }
    }
  }

  // 3. PARTE B: Disparar itens aprovados da fila
  const { data: filaAprovados, error: filaErr } = await supabaseAdmin.rpc(
    'obter_fila_envios_aprovados_para_envio',
    { p_limite: limite }
  );

  if (filaErr) {
    erros.push(`Erro ao obter fila de envios aprovados: ${filaErr.message}`);
  } else if (filaAprovados && filaAprovados.length > 0) {
    let limiteEmailAtingido = false;
    for (const item of filaAprovados as FilaEnvio[]) {
      try {
        // Carrega dados da inscrição
        const { data: inscricao } = await supabaseAdmin
          .from('inscricoes')
          .select('*')
          .eq('id', item.inscricao_id)
          .single();

        if (!inscricao || inscricao.status !== 'ativa') {
          // Inscrição cancelada ou inexistente: descarta item
          await supabaseAdmin
            .from('fila_envios')
            .update({
              status: 'descartado',
              erro: `Inscrição não está mais ativa (${inscricao?.status || 'inexistente'})`,
            })
            .eq('id', item.id);
          continue;
        }

        // Carrega passo
        const { data: passo } = await supabaseAdmin
          .from('sequencia_passos')
          .select('*')
          .eq('id', item.passo_id)
          .single();

        const canalItem: CanalPasso =
          item.canal === 'whatsapp' || item.canal === 'instagram' ? item.canal : canalDoPasso(passo as SequenciaPasso | null);

        if (canalItem === 'instagram') {
          // Instagram não é disparado pelo motor: o operador confirma a DM manualmente em /fila
          continue;
        }

        if (canalItem === 'email' && limiteEmailAtingido) {
          // Mantém o item aprovado para a próxima janela
          continue;
        }

        const ordemAtual = passo ? passo.ordem : (inscricao.passo_atual || 0) + 1;
        const extrasInscricao: Record<string, unknown> = {};

        if (canalItem === 'whatsapp') {
          // Disparo real via Evolution API (WhatsApp)
          const resWhatsApp = await enviarMensagemWhatsApp({
            telefone: item.para,
            texto: item.corpo_texto,
          });

          if (!resWhatsApp.sucesso) {
            throw new Error(resWhatsApp.erro || 'Falha ao enviar WhatsApp via Evolution API');
          }

          await supabaseAdmin
            .from('fila_envios')
            .update({
              status: 'enviado',
              enviado_em: new Date().toISOString(),
              provider_message_id: resWhatsApp.messageId || null,
              erro: null,
            })
            .eq('id', item.id);

          // Registra interação de WhatsApp na timeline da escola
          const { error: interacaoErr } = await supabaseAdmin.from('interacoes').insert({
            escola_id: inscricao.escola_id,
            contato_id: item.contato_id,
            tipo: 'whatsapp',
            assunto: item.assunto || `WhatsApp · Toque ${ordemAtual}`,
            conteudo: item.corpo_texto,
            provedor_message_id: resWhatsApp.messageId || null,
            metadata: {
              canal: 'whatsapp',
              direcao: 'outbound',
              telefone: resWhatsApp.numeroFormatado || item.para,
              fila_id: item.id,
              passo_ordem: ordemAtual,
            },
          });
          if (interacaoErr) {
            erros.push(`WhatsApp enviado, mas a interação não foi registrada: ${interacaoErr.message}`);
          }

          await supabaseAdmin
            .from('escolas')
            .update({ ultima_interacao: new Date().toISOString() })
            .eq('id', inscricao.escola_id);
        } else {
          // Parâmetros de resposta (threading: In-Reply-To e References)
          let emRespostaA: { threadId?: string | null; rfcMessageId?: string | null } | undefined = undefined;
          const rfcAnterior = inscricao.ultimo_rfc_message_id || inscricao.rfc_message_id_inicial;
          if (passo && passo.tipo === 'email_resposta' && rfcAnterior) {
            emRespostaA = {
              threadId: inscricao.thread_id,
              rfcMessageId: rfcAnterior,
            };
          }

          // Disparo real via Brevo API
          let resultadoEnvio;
          try {
            resultadoEnvio = await enviarEmail({
              caixaId: inscricao.caixa_envio_id || undefined,
              para: item.para,
              assunto: item.assunto,
              html: item.corpo_html,
              texto: item.corpo_texto,
              escolaId: inscricao.escola_id,
              contatoId: item.contato_id,
              emRespostaA,
              filaEnvioId: item.id,
            });
          } catch (errEnvio) {
            const msgEnvio = errEnvio instanceof Error ? errEnvio.message : String(errEnvio);
            if (msgEnvio.includes('Limite diário')) {
              // Aquecimento: não é erro do item. Fica aprovado e sai na próxima janela.
              limiteEmailAtingido = true;
              erros.push(msgEnvio);
              continue;
            }
            throw errEnvio;
          }

          // Sucesso no envio: atualiza fila com messageId e status enviado_brevo
          const enviadoEmIso = new Date().toISOString();
          await supabaseAdmin
            .from('fila_envios')
            .update({
              status: 'enviado',
              enviado_em: enviadoEmIso,
              provider_message_id: resultadoEnvio.provedorMessageId || null,
              delivery_status: 'enviado_brevo',
              delivery_evento_em: enviadoEmIso,
              erro: null,
            })
            .eq('id', item.id);

          extrasInscricao.thread_id = inscricao.thread_id || resultadoEnvio.provedorThreadId;
          extrasInscricao.rfc_message_id_inicial = inscricao.rfc_message_id_inicial || resultadoEnvio.rfcMessageId;
          extrasInscricao.ultimo_rfc_message_id = resultadoEnvio.rfcMessageId;
        }

        await avancarInscricaoAposEnvio({
          inscricaoId: inscricao.id,
          sequenciaId: inscricao.sequencia_id,
          ordemAtual,
          feriadosSet,
          extras: extrasInscricao,
        });

        // Primeiro contato efetivo: avança o funil da escola para 'contato_enviado'
        await supabaseAdmin
          .from('escolas')
          .update({
            status_funil: 'contato_enviado',
            atualizado_em: new Date().toISOString(),
          })
          .eq('id', inscricao.escola_id)
          .in('status_funil', ['novo', 'em_sequencia']);

        enviosRealizados++;

        // Espaçamento de 1 segundo para não inundar a API (50 envios ≈ 1 min)
        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        erros.push(`Falha no envio do item ${item.id}: ${msg}`);
        await supabaseAdmin
          .from('fila_envios')
          .update({
            status: 'erro',
            delivery_status: 'erro',
            delivery_evento_em: new Date().toISOString(),
            erro: msg,
          })
          .eq('id', item.id);
      }
    }
  }

  return {
    executou: true,
    inscricoesProcessadas,
    enviosRealizados,
    erros,
  };
}
