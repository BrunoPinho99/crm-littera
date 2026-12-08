#!/usr/bin/env python3
"""
Orquestrador Diário do Agente SDR — CRM Littera
Executa o funil completo para entregar a meta de 20 escolas qualificadas por dia:
1. Cria registro de execução em agente_execucoes e rastreia etapa_atual.
2. Idempotência estrita: se lote de hoje já foi entregue, encerra a não ser que receba --forcar.
3. Laço de abastecimento (enriquecimento CNPJ, descoberta de decisores, verificação de e-mails)
   até atingir META_DIARIA qualificadas, esgotar base ou atingir MAX_CUSTO_DIARIO_USD.
4. Pesquisa de personalização com Claude para os leads entregues (resumo e gancho com fontes validadas).
5. Entrega ordenada por score desc e matrículas desc, gravando entregue_em, entregue_lote_id e lotes_diarios.
6. Alerta de dias restantes de base para prospecção.
7. Finalização resiliente com status 'sucesso' ou 'erro' (sem nunca deixar preso em 'rodando').
"""

import os
import sys
import json
import logging
import argparse
import traceback
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from scripts.lib.supabase_client import get_supabase_credentials, load_env_local_if_needed

load_env_local_if_needed()

from scripts.enriquecer_cnpj import enriquecer_escolas
from scripts.descobrir_decisores import processar_decisores_escolas
from scripts.verificar_emails import verificar_emails_pendentes
from scripts.lib.personalizador import gerar_pesquisa_personalizacao
from scripts.lib.google_places import captar_lote_cursinhos

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

TIMEZONE_SP = ZoneInfo("America/Sao_Paulo")
DEFAULT_META_DIARIA = int(os.getenv("META_DIARIA", "20"))
DEFAULT_META_ESCOLAS = int(os.getenv("META_DIARIA_ESCOLAS", "14"))
DEFAULT_META_CURSINHOS = int(os.getenv("META_DIARIA_CURSINHOS", "6"))
DEFAULT_MAX_TENTATIVAS = int(os.getenv("MAX_TENTATIVAS_DIA", "80"))
DEFAULT_LOTE_TENTATIVAS = int(os.getenv("LOTE_TENTATIVAS", "15"))
DEFAULT_SCORE_MINIMO_APROVACAO = int(os.getenv("SCORE_MINIMO_APROVACAO", "65"))
DEFAULT_MAX_CUSTO_USD = float(os.getenv("MAX_CUSTO_DIARIO_USD", "5.0"))


def data_hoje_sao_paulo() -> str:
    """Retorna data no fuso de São Paulo (YYYY-MM-DD)."""
    return datetime.now(TIMEZONE_SP).date().isoformat()


def registrar_custo(
    url: str,
    key: str,
    escola_id: str,
    servico: str,
    unidades: float,
    custo_usd: float,
    execucao_id: Optional[str] = None
):
    """Registra custo na tabela custos_agente."""
    endpoint = f"{url}/rest/v1/custos_agente"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json"
    }
    payload = {
        "execucao_id": execucao_id,
        "escola_id": escola_id,
        "servico": servico,
        "unidades": unidades,
        "custo_estimado_usd": round(custo_usd, 6),
        "criado_em": datetime.now(timezone.utc).isoformat()
    }
    try:
        requests.post(endpoint, headers=headers, json=payload, timeout=10)
    except Exception as ex:
        logging.warning(f"Erro ao registrar custo ({servico}): {ex}")


def criar_agente_execucao(
    url: str,
    key: str,
    gatilho: str,
    etapa_inicial: str = "Iniciando agente SDR"
) -> str:
    """Cria a linha inicial de execução em agente_execucoes."""
    endpoint = f"{url}/rest/v1/agente_execucoes"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "return=representation"
    }
    payload = {
        "iniciado_em": datetime.now(timezone.utc).isoformat(),
        "status": "rodando",
        "etapa_atual": etapa_inicial,
        "gatilho": gatilho,
        "leads_encontrados": 0,
        "leads_inseridos": 0,
        "custo_total_usd": 0.0,
        "detalhes": {}
    }
    resp = requests.post(endpoint, headers=headers, json=payload, timeout=15)
    if resp.status_code not in (200, 201) or not resp.json():
        raise RuntimeError(f"Erro ao criar execução em agente_execucoes ({resp.status_code}): {resp.text}")
    agente_id = resp.json()[0]["id"]

    try:
        rotina_payload = {
            "rotina": "agente_diario",
            "status": "rodando",
            "iniciado_em": datetime.now(timezone.utc).isoformat(),
            "resumo": {"gatilho": gatilho, "agente_execucao_id": agente_id}
        }
        requests.post(f"{url}/rest/v1/rotinas_execucoes", headers=headers, json=rotina_payload, timeout=10)
    except Exception as ex:
        logging.warning(f"Erro ao registrar início em rotinas_execucoes: {ex}")

    return agente_id


def atualizar_etapa_execucao(
    url: str,
    key: str,
    execucao_id: str,
    etapa: str,
    detalhes: Optional[Dict[str, Any]] = None
):
    """Atualiza a etapa atual da execução para visibilidade em tempo real."""
    endpoint = f"{url}/rest/v1/agente_execucoes?id=eq.{execucao_id}"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json"
    }
    payload: Dict[str, Any] = {"etapa_atual": etapa}
    if detalhes is not None:
        payload["detalhes"] = detalhes
    try:
        requests.patch(endpoint, headers=headers, json=payload, timeout=10)
    except Exception as ex:
        logging.warning(f"Erro ao atualizar etapa_atual: {ex}")


def obter_custo_acumulado(url: str, key: str, execucao_id: str) -> float:
    """Soma o custo em USD acumulado na tabela custos_agente para a execução atual."""
    endpoint = f"{url}/rest/v1/custos_agente?execucao_id=eq.{execucao_id}&select=custo_estimado_usd"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Accept": "application/json"
    }
    try:
        resp = requests.get(endpoint, headers=headers, timeout=10)
        if resp.status_code == 200:
            linhas = resp.json()
            return sum(float(l.get("custo_estimado_usd") or 0.0) for l in linhas)
    except Exception as ex:
        logging.warning(f"Erro ao calcular custos acumulados da execução {execucao_id}: {ex}")
    return 0.0


def consultar_lote_hoje(url: str, key: str, data_str: str) -> Optional[Dict[str, Any]]:
    """Consulta se já existe lote gerado para a data especificada."""
    endpoint = f"{url}/rest/v1/lotes_diarios?data=eq.{data_str}&select=*"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Accept": "application/json"
    }
    try:
        resp = requests.get(endpoint, headers=headers, timeout=10)
        if resp.status_code == 200:
            itens = resp.json()
            if itens and len(itens) > 0:
                return itens[0]
    except Exception as ex:
        logging.warning(f"Erro ao consultar lotes_diarios para {data_str}: {ex}")
    return None


def contar_qualificadas_disponiveis(url: str, key: str) -> int:
    """Retorna a contagem de escolas qualificadas, já verificadas (site/decisores), ainda não entregues e com status 'novo'."""
    endpoint = (
        f"{url}/rest/v1/escolas"
        f"?status_qualificacao=eq.qualificado&site_verificado_em=not.is.null&entregue_em=is.null&status_funil=eq.novo"
        f"&select=count"
    )
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Range-Unit": "items",
        "Prefer": "count=exact"
    }
    try:
        resp = requests.get(endpoint, headers=headers, timeout=10)
        cr = resp.headers.get("content-range")
        if cr and "/" in cr:
            total_str = cr.split("/")[1]
            if total_str.isdigit():
                return int(total_str)
    except Exception as ex:
        logging.warning(f"Erro ao contar qualificadas disponíveis: {ex}")
    return 0


def contar_potencial_restante(url: str, key: str) -> Dict[str, int]:
    """Calcula quantidade de escolas em bruto, enriquecido sem site e qualificadas não entregues."""
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Range-Unit": "items",
        "Prefer": "count=exact"
    }
    res: Dict[str, int] = {
        "bruto": 0,
        "enriquecido_sem_site": 0,
        "qualificadas_nao_entregues": 0
    }

    try:
        r_b = requests.get(f"{url}/rest/v1/escolas?status_qualificacao=eq.bruto&select=count", headers=headers, timeout=10)
        cr_b = r_b.headers.get("content-range")
        if cr_b and "/" in cr_b and cr_b.split("/")[1].isdigit():
            res["bruto"] = int(cr_b.split("/")[1])

        r_e = requests.get(f"{url}/rest/v1/escolas?status_qualificacao=in.(enriquecido,qualificado)&site_verificado_em=is.null&select=count", headers=headers, timeout=10)
        cr_e = r_e.headers.get("content-range")
        if cr_e and "/" in cr_e and cr_e.split("/")[1].isdigit():
            res["enriquecido_sem_site"] = int(cr_e.split("/")[1])

        r_q = requests.get(f"{url}/rest/v1/escolas?status_qualificacao=eq.qualificado&site_verificado_em=not.is.null&entregue_em=is.null&status_funil=eq.novo&select=count", headers=headers, timeout=10)
        cr_q = r_q.headers.get("content-range")
        if cr_q and "/" in cr_q and cr_q.split("/")[1].isdigit():
            res["qualificadas_nao_entregues"] = int(cr_q.split("/")[1])

    except Exception as ex:
        logging.warning(f"Erro ao calcular potencial restante: {ex}")

    return res


def buscar_melhores_qualificadas(
    url: str,
    key: str,
    limite: int,
    tipo_icp: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Busca as melhores escolas qualificadas e verificadas por score desc e matriculas_em desc."""
    filtro_tipo = f"&tipo_icp=eq.{tipo_icp}" if tipo_icp else ""
    endpoint = (
        f"{url}/rest/v1/escolas"
        f"?status_qualificacao=eq.qualificado&site_verificado_em=not.is.null&entregue_em=is.null&status_funil=eq.novo"
        f"{filtro_tipo}"
        f"&order=score.desc.nullslast,matriculas_em.desc.nullslast"
        f"&limit={limite}"
        f"&select=*,contatos(*)"
    )
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Accept": "application/json"
    }
    resp = requests.get(endpoint, headers=headers, timeout=20)
    if resp.status_code == 200:
        return resp.json()
    raise RuntimeError(f"Erro ao buscar escolas qualificadas ({resp.status_code}): {resp.text}")


def salvar_lote_diario(
    url: str,
    key: str,
    data_str: str,
    execucao_id: str,
    quantidade: int,
    motivo_incompleto: Optional[str]
) -> str:
    """Insere ou atualiza o registro do lote diário na tabela lotes_diarios."""
    endpoint = f"{url}/rest/v1/lotes_diarios?on_conflict=data"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=representation"
    }
    payload = {
        "data": data_str,
        "execucao_id": execucao_id,
        "quantidade": quantidade,
        "motivo_incompleto": motivo_incompleto
    }
    resp = requests.post(endpoint, headers=headers, json=[payload], timeout=15)
    if resp.status_code in (200, 201) and resp.json():
        return resp.json()[0]["id"]
    raise RuntimeError(f"Erro ao gravar lote diário no Supabase: {resp.text}")


def finalizar_execucao(
    url: str,
    key: str,
    execucao_id: str,
    status: str,
    mensagem: str,
    etapa_atual: str,
    leads_entregues: int,
    custo_total: float,
    detalhes: Dict[str, Any]
):
    """Atualiza o registro em agente_execucoes com status final e custos."""
    endpoint = f"{url}/rest/v1/agente_execucoes?id=eq.{execucao_id}"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json"
    }
    payload = {
        "finalizado_em": datetime.now(timezone.utc).isoformat(),
        "status": status,
        "etapa_atual": etapa_atual,
        "leads_encontrados": leads_entregues,
        "leads_inseridos": leads_entregues,
        "mensagem": mensagem,
        "custo_total_usd": round(custo_total, 4),
        "detalhes": detalhes
    }
    try:
        requests.patch(endpoint, headers=headers, json=payload, timeout=15)
    except Exception as ex:
        logging.warning(f"Erro ao finalizar registro de execução: {ex}")

    try:
        r_status = "sucesso" if status == "sucesso" else "erro"
        r_payload = {
            "finalizado_em": datetime.now(timezone.utc).isoformat(),
            "status": r_status,
            "resumo": {
                "mensagem": mensagem,
                "leads_entregues": leads_entregues,
                "custo_total_usd": round(custo_total, 4)
            },
            "erro": mensagem if r_status == "erro" else None
        }
        requests.patch(
            f"{url}/rest/v1/rotinas_execucoes?rotina=eq.agente_diario&status=eq.rodando",
            headers=headers,
            json=r_payload,
            timeout=10
        )
    except Exception as ex:
        logging.warning(f"Erro ao finalizar registro em rotinas_execucoes: {ex}")


def detectar_tipo_icp(escola: Dict[str, Any]) -> str:
    """Identifica o segmento ICP do registro ('escola_em' ou 'cursinho')."""
    tipo_explicit = str(escola.get("tipo_icp") or "").strip().lower()
    if tipo_explicit in ("escola_em", "cursinho"):
        return tipo_explicit
    fonte = str(escola.get("fonte") or "").strip().lower()
    if "cursinho" in fonte:
        return "cursinho"
    nome_low = str(escola.get("nome") or "").lower()
    if any(k in nome_low for k in ("cursinho", "pré-vestibular", "pre-vestibular")):
        return "cursinho"
    if escola.get("oferece_ensino_medio") is False:
        return "cursinho"
    return "escola_em"


def calcular_metas_segmento(
    meta_total: int,
    meta_escolas: Optional[int] = None,
    meta_cursinhos: Optional[int] = None,
) -> Tuple[int, int]:
    """Calcula metas alvo de escolas privadas EM e cursinhos respeitando o total diario."""
    if meta_total <= 0:
        return 0, 0
    if meta_escolas is not None and meta_cursinhos is not None:
        e = min(max(0, meta_escolas), meta_total)
        c = min(max(0, meta_cursinhos), meta_total - e)
        return e, c
    base_e = DEFAULT_META_ESCOLAS if meta_escolas is None else max(0, meta_escolas)
    base_c = DEFAULT_META_CURSINHOS if meta_cursinhos is None else max(0, meta_cursinhos)
    soma = base_e + base_c
    if soma <= 0:
        return meta_total, 0
    if meta_total == soma:
        return base_e, base_c
    alvo_c = min(meta_total, round(meta_total * (base_c / float(soma))))
    alvo_e = max(0, meta_total - alvo_c)
    return alvo_e, alvo_c


def empresa_ativa_confirmada(escola: Dict[str, Any]) -> Tuple[bool, str]:
    """Confirma atividade empresarial via CNPJ (escolas) ou Google Places operacional (cursinhos)."""
    tipo = detectar_tipo_icp(escola)
    sit = str(escola.get("situacao_cadastral") or "").upper().strip()
    if tipo == "cursinho":
        places_info = (escola.get("score_detalhes") or {}).get("places") or {}
        bstatus = str(places_info.get("business_status") or "").upper().strip()
        if bstatus in ("CLOSED_PERMANENTLY", "CLOSED_TEMPORARILY"):
            return False, f"places_inativo:{bstatus}"
        if (
            bstatus == "OPERATIONAL"
            or places_info.get("ativo") is True
            or sit == "ATIVA"
            or bool(escola.get("google_place_id"))
        ):
            return True, "places_ativo"
        return False, "places_nao_confirmado"

    if sit == "ATIVA":
        return True, "cnpj_ativo"
    return False, f"cnpj_nao_ativo:{sit or 'ausente'}"


def tem_canal_utilizavel(escola: Dict[str, Any]) -> Tuple[bool, str]:
    """Verifica ao menos 1 canal acionavel: e-mail valido ou WhatsApp detectado."""
    for c in escola.get("contatos") or []:
        if c.get("descadastrado"):
            continue
        if c.get("email") and c.get("email_status") == "valido":
            return True, "email_decisor_valido"

    if escola.get("email_geral") and escola.get("email_geral_status") == "valido":
        return True, "email_geral_valido"

    if str(escola.get("whatsapp") or "").strip():
        return True, "whatsapp"

    detalhes = escola.get("score_detalhes") or {}
    if isinstance(detalhes, dict):
        crawler = detalhes.get("site_crawler") or {}
        if isinstance(crawler, dict) and (crawler.get("whatsapp_links") or crawler.get("whatsapp")):
            return True, "whatsapp_crawler"
        if detalhes.get("whatsapp"):
            return True, "whatsapp_detalhes"

    return False, "sem_canal_valido"


def avaliar_portao_qualidade(
    escola: Dict[str, Any],
    score_minimo: int = DEFAULT_SCORE_MINIMO_APROVACAO,
    exigir_gancho: bool = True,
) -> Tuple[bool, List[str]]:
    """
    Portao de Qualidade Fase 3:
      1. Empresa ativa (CNPJ ATIVA ou Google Places operacional)
      2. score >= 65
      3. Pelo menos 1 canal utilizavel (email_status == 'valido' OU WhatsApp)
      4. gancho_personalizacao preenchido
    """
    motivos: List[str] = []
    ativa, motivo_ativa = empresa_ativa_confirmada(escola)
    if not ativa:
        motivos.append(motivo_ativa)

    score_val = int(escola.get("score") or 0)
    if score_val < score_minimo:
        motivos.append(f"score_insuficiente:{score_val}<{score_minimo}")

    tem_canal, motivo_canal = tem_canal_utilizavel(escola)
    if not tem_canal:
        motivos.append(motivo_canal)

    if exigir_gancho and not str(escola.get("gancho_personalizacao") or "").strip():
        motivos.append("sem_gancho_personalizacao")

    return len(motivos) == 0, motivos


def selecionar_lote_com_mix(
    candidatas: List[Dict[str, Any]],
    meta: int,
    alvo_escolas: int,
    alvo_cursinhos: int,
    score_minimo: int = DEFAULT_SCORE_MINIMO_APROVACAO,
    exigir_gancho: bool = True,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Filtra pelo portao de qualidade e seleciona o mix configurado (ex: 14 escolas + 6 cursinhos),
    completando vagas remanescentes com o outro segmento aprovado quando necessario.
    Retorna (selecionadas, rejeitadas_info).
    """
    aprovadas_escolas: List[Dict[str, Any]] = []
    aprovadas_cursinhos: List[Dict[str, Any]] = []
    rejeitadas: List[Dict[str, Any]] = []
    vistas_ids = set()

    for esc in candidatas:
        esc_id = esc.get("id")
        if esc_id and esc_id in vistas_ids:
            continue
        if esc_id:
            vistas_ids.add(esc_id)

        ok, motivos = avaliar_portao_qualidade(
            esc, score_minimo=score_minimo, exigir_gancho=exigir_gancho
        )
        if not ok:
            rejeitadas.append({"id": esc_id, "nome": esc.get("nome"), "motivos": motivos})
            continue

        if detectar_tipo_icp(esc) == "cursinho":
            aprovadas_cursinhos.append(esc)
        else:
            aprovadas_escolas.append(esc)

    selecionadas: List[Dict[str, Any]] = []
    escolas_pick = aprovadas_escolas[:alvo_escolas]
    cursinhos_pick = aprovadas_cursinhos[:alvo_cursinhos]
    selecionadas.extend(escolas_pick)
    selecionadas.extend(cursinhos_pick)

    if len(selecionadas) < meta:
        sobra_escolas = aprovadas_escolas[len(escolas_pick):]
        sobra_cursinhos = aprovadas_cursinhos[len(cursinhos_pick):]
        restantes = sobra_escolas + sobra_cursinhos
        restantes.sort(
            key=lambda e: (int(e.get("score") or 0), int(e.get("matriculas_em") or 0)),
            reverse=True,
        )
        vagas = meta - len(selecionadas)
        selecionadas.extend(restantes[:vagas])

    selecionadas.sort(
        key=lambda e: (int(e.get("score") or 0), int(e.get("matriculas_em") or 0)),
        reverse=True,
    )
    return selecionadas[:meta], rejeitadas


def _carregar_candidatas_segmentos(
    url: str,
    key: str,
    meta: int,
    alvo_cursinhos: int,
) -> List[Dict[str, Any]]:
    """Busca candidatas qualificadas garantindo visibilidade tambem para cursinhos."""
    limite_geral = max(meta * 4, 80)
    try:
        candidatas = list(buscar_melhores_qualificadas(url, key, limite_geral))
    except TypeError:
        candidatas = list(buscar_melhores_qualificadas(url, key, limite_geral))

    if alvo_cursinhos > 0:
        qtd_cursinhos = sum(1 for e in candidatas if detectar_tipo_icp(e) == "cursinho")
        if qtd_cursinhos < max(alvo_cursinhos * 2, 12):
            try:
                extras_cursinho = buscar_melhores_qualificadas(
                    url, key, max(alvo_cursinhos * 3, 24), tipo_icp="cursinho"
                )
                ids_presentes = {e.get("id") for e in candidatas if e.get("id")}
                for c in extras_cursinho:
                    if c.get("id") not in ids_presentes:
                        candidatas.append(c)
                        if c.get("id"):
                            ids_presentes.add(c.get("id"))
            except TypeError:
                pass
            except Exception as ex:
                logging.warning(f"Erro ao carregar cursinhos complementares: {ex}")

    return candidatas


def _garantir_ganchos_elegiveis(
    url: str,
    key: str,
    candidatas: List[Dict[str, Any]],
    meta: int,
    alvo_escolas: int,
    alvo_cursinhos: int,
    score_minimo: int,
    teto_custo: float,
    sem_gancho_ids: set,
    dry_run: bool,
    execucao_id: Optional[str],
) -> None:
    """
    Executa pesquisa de personalizacao durante o laco de abastecimento apenas nas contas
    que ja passaram em atividade, score e canal, para validar o gancho antes da entrega.
    """
    patch_headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }

    aprov_e = 0
    aprov_c = 0
    for esc in candidatas:
        ok_atual, _ = avaliar_portao_qualidade(esc, score_minimo=score_minimo, exigir_gancho=True)
        if ok_atual:
            if detectar_tipo_icp(esc) == "cursinho":
                aprov_c += 1
            else:
                aprov_e += 1

    for esc in candidatas:
        total_aprov = aprov_e + aprov_c
        if aprov_e >= alvo_escolas and aprov_c >= alvo_cursinhos:
            break
        if total_aprov >= meta and alvo_cursinhos == 0:
            break

        ok_pre, _ = avaliar_portao_qualidade(esc, score_minimo=score_minimo, exigir_gancho=False)
        if not ok_pre:
            continue
        if str(esc.get("gancho_personalizacao") or "").strip():
            continue
        esc_id = esc.get("id")
        if esc_id and esc_id in sem_gancho_ids:
            continue

        if execucao_id and obter_custo_acumulado(url, key, execucao_id) >= teto_custo:
            break

        pers = gerar_pesquisa_personalizacao(esc)
        custo_p = pers.get("custo_usd", 0.0)
        if custo_p > 0 and not dry_run and esc_id:
            tokens_totais = pers.get("tokens_input", 0) + pers.get("tokens_output", 0)
            registrar_custo(url, key, esc_id, "claude_personalizacao", tokens_totais, custo_p, execucao_id)

        gancho_gerado = pers.get("gancho_personalizacao")
        resumo_gerado = pers.get("resumo_pesquisa")
        fontes_geradas = pers.get("fontes_pesquisa") or []

        if resumo_gerado:
            esc["resumo_pesquisa"] = resumo_gerado
        if fontes_geradas:
            esc["fontes_pesquisa"] = fontes_geradas
        if gancho_gerado and str(gancho_gerado).strip():
            esc["gancho_personalizacao"] = str(gancho_gerado).strip()
            if detectar_tipo_icp(esc) == "cursinho":
                aprov_c += 1
            else:
                aprov_e += 1
        elif esc_id:
            sem_gancho_ids.add(esc_id)

        if not dry_run and esc_id and (gancho_gerado or resumo_gerado):
            payload = {
                "resumo_pesquisa": esc.get("resumo_pesquisa"),
                "gancho_personalizacao": esc.get("gancho_personalizacao"),
                "fontes_pesquisa": esc.get("fontes_pesquisa") or [],
            }
            try:
                requests.patch(
                    f"{url}/rest/v1/escolas?id=eq.{esc_id}",
                    headers=patch_headers,
                    json=payload,
                    timeout=10,
                )
            except Exception as ex:
                logging.warning(f"Falha ao persistir gancho preliminar de {esc.get('nome')}: {ex}")


def executar_agente_sdr(
    gatilho: str = "manual",
    forcar: bool = False,
    meta_diaria: Optional[int] = None,
    max_custo_usd: Optional[float] = None,
    dry_run: bool = False,
    meta_escolas: Optional[int] = None,
    meta_cursinhos: Optional[int] = None,
    max_tentativas: Optional[int] = None,
    lote_tentativas: Optional[int] = None,
    score_minimo: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Função principal que orquestra todo o fluxo do Agente SDR Diário
    com portão de qualidade (ativo, score >= 65, canal utilizável, gancho) e mix escolas + cursinhos.
    """
    meta = meta_diaria or DEFAULT_META_DIARIA
    teto_custo = max_custo_usd or DEFAULT_MAX_CUSTO_USD
    alvo_escolas, alvo_cursinhos = calcular_metas_segmento(meta, meta_escolas, meta_cursinhos)
    max_tent = max_tentativas or DEFAULT_MAX_TENTATIVAS
    lote_tam = lote_tentativas or DEFAULT_LOTE_TENTATIVAS
    min_score = score_minimo if score_minimo is not None else DEFAULT_SCORE_MINIMO_APROVACAO
    hoje = data_hoje_sao_paulo()
    iniciado_em = datetime.now(timezone.utc)

    url, key = get_supabase_credentials()

    # a) Cria registro inicial na tabela agente_execucoes
    execucao_id = None
    if not dry_run:
        execucao_id = criar_agente_execucao(url, key, gatilho, etapa_inicial="Verificação de Idempotência")

    logging.info(f"=== INICIANDO AGENTE SDR DIÁRIO (Execução ID: {execucao_id}) ===")
    logging.info(f"Data de referência: {hoje} (America/Sao_Paulo) | Gatilho: {gatilho} | Forçar: {forcar} | Meta: {meta} | Teto Custo: ${teto_custo} USD")

    try:
        # b) Idempotência: verifica se o lote de hoje já foi entregue
        lote_existente = consultar_lote_hoje(url, key, hoje)
        if lote_existente and not forcar:
            msg_idempotente = f"Lote de hoje ({hoje}) já entregue ({lote_existente.get('quantidade', 0)} leads)."
            logging.info(msg_idempotente)
            if not dry_run and execucao_id:
                finalizar_execucao(
                    url=url,
                    key=key,
                    execucao_id=execucao_id,
                    status="sucesso",
                    mensagem="Lote de hoje já entregue",
                    etapa_atual="Finalizado (Idempotente)",
                    leads_entregues=lote_existente.get("quantidade", 0),
                    custo_total=0.0,
                    detalhes={"lote_id": lote_existente.get("id"), "idempotente": True}
                )
            return {
                "sucesso": True,
                "execucao_id": execucao_id,
                "mensagem": "Lote de hoje já entregue",
                "leads_entregues": lote_existente.get("quantidade", 0),
                "custo_total_usd": 0.0,
                "escolas_entregues": []
            }

        # c) & d) Laço de abastecimento por lotes até acumular 20 leads aprovados no portão
        motivo_incompleto: Optional[str] = None
        rodada = 1
        tentativas_realizadas = 0
        sem_gancho_ids: set = set()
        candidatas_pool: List[Dict[str, Any]] = []
        places_key_disponivel = bool(os.getenv("GOOGLE_PLACES_API_KEY"))

        while True:
            custo_atual = obter_custo_acumulado(url, key, execucao_id) if execucao_id else 0.0
            candidatas_pool = _carregar_candidatas_segmentos(url, key, meta, alvo_cursinhos)
            _garantir_ganchos_elegiveis(
                url=url,
                key=key,
                candidatas=candidatas_pool,
                meta=meta,
                alvo_escolas=alvo_escolas,
                alvo_cursinhos=alvo_cursinhos,
                score_minimo=min_score,
                teto_custo=teto_custo,
                sem_gancho_ids=sem_gancho_ids,
                dry_run=dry_run,
                execucao_id=execucao_id,
            )

            selecionadas_parcial, _ = selecionar_lote_com_mix(
                candidatas_pool,
                meta=meta,
                alvo_escolas=alvo_escolas,
                alvo_cursinhos=alvo_cursinhos,
                score_minimo=min_score,
                exigir_gancho=True,
            )
            aprov_escolas = sum(1 for e in selecionadas_parcial if detectar_tipo_icp(e) == "escola_em")
            aprov_cursinhos = sum(1 for e in selecionadas_parcial if detectar_tipo_icp(e) == "cursinho")
            qualificadas_atuais = contar_qualificadas_disponiveis(url, key)

            logging.info(
                f"[Rodada {rodada}] Aprovadas no portão: {len(selecionadas_parcial)}/{meta} "
                f"(Escolas EM: {aprov_escolas}/{alvo_escolas}, Cursinhos: {aprov_cursinhos}/{alvo_cursinhos}) | "
                f"Qualificadas DB: {qualificadas_atuais} | Tentativas: {tentativas_realizadas}/{max_tent} | "
                f"Custo: ${custo_atual:.4f}/${teto_custo}"
            )

            mix_atingido = aprov_escolas >= alvo_escolas and aprov_cursinhos >= alvo_cursinhos
            if mix_atingido or (len(selecionadas_parcial) >= meta and not places_key_disponivel):
                logging.info(f"Meta de {len(selecionadas_parcial)}/{meta} leads aprovados no portão atingida!")
                break

            if custo_atual >= teto_custo:
                motivo_incompleto = "teto_custo"
                logging.warning(f"Teto diário de custo atingido (${custo_atual:.4f} >= ${teto_custo}). Encerrando abastecimento.")
                break

            if tentativas_realizadas >= max_tent:
                if len(selecionadas_parcial) < meta:
                    motivo_incompleto = "teto_tentativas"
                logging.warning(f"Teto de segurança de tentativas atingido ({tentativas_realizadas}/{max_tent}).")
                break

            lote_rodada = min(lote_tam, max_tent - tentativas_realizadas)
            faltam_escolas = max(0, alvo_escolas - aprov_escolas)
            faltam_cursinhos = max(0, alvo_cursinhos - aprov_cursinhos)

            # 1. Enriquecer próximo bloco de escolas 'bruto'
            stats_enriquecer: Dict[str, Any] = {"consultadas": 0}
            if faltam_escolas > 0 or len(selecionadas_parcial) < meta:
                atualizar_etapa_execucao(url, key, execucao_id, f"Enriquecimento CNPJ (Rodada {rodada})")
                stats_enriquecer = enriquecer_escolas(
                    limite=lote_rodada,
                    dry_run=dry_run,
                    reprocessar=False,
                    execucao_id=execucao_id,
                    registrar_execucao=False,
                )

            custo_pos_enriq = obter_custo_acumulado(url, key, execucao_id) if execucao_id else 0.0
            if custo_pos_enriq >= teto_custo:
                motivo_incompleto = "teto_custo"
                break

            # 2. Captação rotativa de cursinhos ENEM no Google Places
            stats_cursinhos: Dict[str, Any] = {"descobertos": 0, "buscas_places": 0, "custo_usd": 0.0}
            if places_key_disponivel and (faltam_cursinhos > 0 or len(selecionadas_parcial) < meta):
                atualizar_etapa_execucao(url, key, execucao_id, f"Captação Cursinhos Places (Rodada {rodada})")
                stats_cursinhos = captar_lote_cursinhos(
                    limite=max(6, min(lote_rodada, faltam_cursinhos * 2 or 6)),
                    max_buscas_places=2,
                    dry_run=dry_run,
                    execucao_id=execucao_id,
                )
                custo_places = float(stats_cursinhos.get("custo_usd") or 0.0)
                if custo_places > 0 and not dry_run and execucao_id:
                    registrar_custo(
                        url,
                        key,
                        None,
                        "google_places_cursinhos",
                        stats_cursinhos.get("buscas_places", 0),
                        custo_places,
                        execucao_id,
                    )

            custo_pos_places = obter_custo_acumulado(url, key, execucao_id) if execucao_id else 0.0
            if custo_pos_places >= teto_custo:
                motivo_incompleto = "teto_custo"
                break

            # 3. Descoberta de decisores para escolas/cursinhos sem site_verificado_em
            atualizar_etapa_execucao(url, key, execucao_id, f"Descoberta de Decisores (Rodada {rodada})")
            stats_decisores = processar_decisores_escolas(
                limite=lote_rodada,
                dry_run=dry_run,
                reprocessar=False,
                execucao_id=execucao_id,
                registrar_execucao=False,
            )

            custo_pos_dec = obter_custo_acumulado(url, key, execucao_id) if execucao_id else 0.0
            if custo_pos_dec >= teto_custo:
                motivo_incompleto = "teto_custo"
                break

            # 4. Verificação de e-mails novos
            atualizar_etapa_execucao(url, key, execucao_id, f"Verificação de E-mails (Rodada {rodada})")
            stats_emails = verificar_emails_pendentes(
                limite=max(50, lote_rodada * 4),
                dry_run=dry_run,
                reverificar=False,
                execucao_id=execucao_id,
                registrar_execucao=False,
            )

            consultadas_cnpj = int(stats_enriquecer.get("consultadas", 0) or 0)
            descobertos_cursinhos = int(stats_cursinhos.get("descobertos", 0) or 0)
            processadas_dec = int(stats_decisores.get("escolas_processadas", 0) or 0)
            processados_email = int(stats_emails.get("total_processados", 0) or 0)

            tentativas_rodada = max(consultadas_cnpj + descobertos_cursinhos, processadas_dec)
            tentativas_realizadas += max(tentativas_rodada, 1 if processados_email > 0 else 0)

            if (
                consultadas_cnpj == 0
                and descobertos_cursinhos == 0
                and processadas_dec == 0
                and processados_email == 0
            ):
                if len(selecionadas_parcial) >= meta:
                    logging.info("Pool atingiu a meta total com backfill do segmento disponível.")
                    break
                logging.info("Não há mais escolas brutas, cursinhos novos, sites ou e-mails pendentes.")
                motivo_incompleto = "base_esgotada"
                break

            rodada += 1

        # Recarrega candidatas finais e seleciona exatamente o lote aprovado pelo portão de qualidade
        candidatas_pool = _carregar_candidatas_segmentos(url, key, meta, alvo_cursinhos)
        _garantir_ganchos_elegiveis(
            url=url,
            key=key,
            candidatas=candidatas_pool,
            meta=meta,
            alvo_escolas=alvo_escolas,
            alvo_cursinhos=alvo_cursinhos,
            score_minimo=min_score,
            teto_custo=teto_custo,
            sem_gancho_ids=sem_gancho_ids,
            dry_run=dry_run,
            execucao_id=execucao_id,
        )
        escolas_para_entrega, rejeitadas_portao = selecionar_lote_com_mix(
            candidatas_pool,
            meta=meta,
            alvo_escolas=alvo_escolas,
            alvo_cursinhos=alvo_cursinhos,
            score_minimo=min_score,
            exigir_gancho=True,
        )
        qtd_entregar = len(escolas_para_entrega)

        if qtd_entregar < meta and not motivo_incompleto:
            motivo_incompleto = "base_esgotada"

        logging.info(
            f"Seleção final pelo portão (>= {min_score} pts): {qtd_entregar}/{meta} aprovadas "
            f"(Rejeitadas no portão: {len(rejeitadas_portao)} | Motivo se incompleto: {motivo_incompleto})"
        )

        # e) Entrega do lote aprovado (personalização já validada no portão)
        atualizar_etapa_execucao(url, key, execucao_id, "Entrega do Lote Diário")
        escolas_entregues_relatorio = []

        lote_id = None
        if not dry_run:
            lote_id = salvar_lote_diario(
                url=url,
                key=key,
                data_str=hoje,
                execucao_id=execucao_id,
                quantidade=len(escolas_para_entrega),
                motivo_incompleto=motivo_incompleto
            )

        patch_headers = {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json"
        }

        for idx, esc in enumerate(escolas_para_entrega, start=1):
            logging.info(f"Personalizando lead [{idx}/{len(escolas_para_entrega)}]: {esc.get('nome')} (Score: {esc.get('score')})")
            
            resumo_txt = esc.get("resumo_pesquisa")
            gancho_txt = esc.get("gancho_personalizacao")
            fontes_list = esc.get("fontes_pesquisa") or []

            if not resumo_txt and not gancho_txt:
                pers = gerar_pesquisa_personalizacao(esc)
                custo_p = pers.get("custo_usd", 0.0)
                if custo_p > 0 and not dry_run:
                    tokens_totais = pers.get("tokens_input", 0) + pers.get("tokens_output", 0)
                    registrar_custo(url, key, esc["id"], "claude_personalizacao", tokens_totais, custo_p, execucao_id)

                resumo_txt = resumo_txt or pers.get("resumo_pesquisa")
                gancho_txt = gancho_txt or pers.get("gancho_personalizacao")
                fontes_list = fontes_list or (pers.get("fontes_pesquisa") or [])

            if not dry_run:
                patch_payload = {
                    "entregue_em": hoje,
                    "entregue_lote_id": lote_id,
                    "resumo_pesquisa": resumo_txt,
                    "gancho_personalizacao": gancho_txt,
                    "fontes_pesquisa": fontes_list
                }
                requests.patch(f"{url}/rest/v1/escolas?id=eq.{esc['id']}", headers=patch_headers, json=patch_payload, timeout=10)

            # Contato principal para relatório
            contatos = esc.get("contatos") or []
            contato_principal = next((c for c in contatos if c.get("principal")), (contatos[0] if contatos else None))

            escolas_entregues_relatorio.append({
                "id": esc.get("id"),
                "nome": esc.get("nome"),
                "tipo_icp": detectar_tipo_icp(esc),
                "uf": esc.get("uf"),
                "score": esc.get("score"),
                "matriculas_em": esc.get("matriculas_em"),
                "contato_nome": contato_principal.get("nome") if contato_principal else "Sem contato",
                "contato_cargo": contato_principal.get("cargo") if contato_principal else "-",
                "contato_email": contato_principal.get("email") if contato_principal else "-",
                "contato_email_status": contato_principal.get("email_status") if contato_principal else "-",
                "whatsapp": esc.get("whatsapp"),
                "gancho": gancho_txt or "Sem gancho específico no site",
                "fontes": fontes_list
            })

        # g) Alerta de base: calcula dias restantes
        potencial = contar_potencial_restante(url, key)
        total_potencial = potencial["bruto"] + potencial["enriquecido_sem_site"] + potencial["qualificadas_nao_entregues"]
        dias_restantes = round(total_potencial / float(meta), 1) if meta > 0 else 0.0

        custo_final_usd = obter_custo_acumulado(url, key, execucao_id) if execucao_id else 0.0

        mix_entregue = {
            "escola_em": sum(1 for e in escolas_para_entrega if detectar_tipo_icp(e) == "escola_em"),
            "cursinho": sum(1 for e in escolas_para_entrega if detectar_tipo_icp(e) == "cursinho"),
        }

        detalhes_execucao = {
            "lote_id": lote_id,
            "data_lote": hoje,
            "dias_restantes": dias_restantes,
            "potencial_restante": potencial,
            "motivo_incompleto": motivo_incompleto,
            "meta_diaria": meta,
            "mix_meta": {"escola_em": alvo_escolas, "cursinho": alvo_cursinhos},
            "mix_entregue": mix_entregue,
            "tentativas_realizadas": tentativas_realizadas,
            "max_tentativas": max_tent,
            "score_minimo_portao": min_score,
            "rejeitadas_portao": len(rejeitadas_portao),
            "leads_entregues": len(escolas_para_entrega),
            "rodadas_executadas": rodada
        }

        msg_sucesso = (
            f"Lote diário concluído: {len(escolas_para_entrega)}/{meta} leads entregues. "
            f"Dias restantes estimados: {dias_restantes} dias. Custo total: ${custo_final_usd:.4f} USD."
        )
        if motivo_incompleto:
            msg_sucesso += f" Motivo incompleto: {motivo_incompleto}."

        logging.info(f"=== SUCESSO: {msg_sucesso} ===")

        # h) Finaliza execução com status sucesso
        if not dry_run and execucao_id:
            finalizar_execucao(
                url=url,
                key=key,
                execucao_id=execucao_id,
                status="sucesso",
                mensagem=msg_sucesso,
                etapa_atual="Concluído",
                leads_entregues=len(escolas_para_entrega),
                custo_total=custo_final_usd,
                detalhes=detalhes_execucao
            )

        return {
            "sucesso": True,
            "execucao_id": execucao_id,
            "mensagem": msg_sucesso,
            "leads_entregues": len(escolas_para_entrega),
            "custo_total_usd": custo_final_usd,
            "dias_restantes": dias_restantes,
            "motivo_incompleto": motivo_incompleto,
            "mix_entregue": mix_entregue,
            "tentativas_realizadas": tentativas_realizadas,
            "rejeitadas_portao": len(rejeitadas_portao),
            "escolas_entregues": escolas_entregues_relatorio
        }

    except Exception as ex:
        stack = traceback.format_exc()
        err_msg = f"Falha catastrófica no Agente SDR: {ex}"
        logging.error(err_msg)
        logging.error(stack)

        custo_parcial = obter_custo_acumulado(url, key, execucao_id) if execucao_id else 0.0

        if not dry_run and execucao_id:
            finalizar_execucao(
                url=url,
                key=key,
                execucao_id=execucao_id,
                status="erro",
                mensagem=str(ex),
                etapa_atual="Erro",
                leads_entregues=0,
                custo_total=custo_parcial,
                detalhes={"erro": str(ex), "stack": stack[-1000:]}
            )
        raise


def parse_args():
    parser = argparse.ArgumentParser(description="Orquestrador do Agente SDR Diário (20 leads qualificados)")
    parser.add_argument("--gatilho", choices=["agendado", "manual"], default="manual", help="Tipo de gatilho da execução (padrão: manual)")
    parser.add_argument("--forcar", action="store_true", help="Ignora a checagem de lote de hoje já entregue e força nova entrega")
    parser.add_argument("--meta", type=int, default=None, help=f"Meta de leads a entregar (padrão: {DEFAULT_META_DIARIA})")
    parser.add_argument("--meta-escolas", type=int, default=None, help=f"Meta de escolas privadas EM (padrão: {DEFAULT_META_ESCOLAS})")
    parser.add_argument("--meta-cursinhos", type=int, default=None, help=f"Meta de cursinhos ENEM (padrão: {DEFAULT_META_CURSINHOS})")
    parser.add_argument("--max-tentativas", type=int, default=None, help=f"Teto de tentativas por execução (padrão: {DEFAULT_MAX_TENTATIVAS})")
    parser.add_argument("--max-custo", type=float, default=None, help=f"Teto diário de gastos em USD (padrão: ${DEFAULT_MAX_CUSTO_USD})")
    parser.add_argument("--dry-run", action="store_true", help="Executa sem persistir alterações no Supabase")
    return parser.parse_args()


def main():
    args = parse_args()
    try:
        res = executar_agente_sdr(
            gatilho=args.gatilho,
            forcar=args.forcar,
            meta_diaria=args.meta,
            max_custo_usd=args.max_custo,
            dry_run=args.dry_run,
            meta_escolas=args.meta_escolas,
            meta_cursinhos=args.meta_cursinhos,
            max_tentativas=args.max_tentativas,
        )
    except Exception as ex:
        logging.error(f"Execução encerrada com erro: {ex}")
        sys.exit(1)

    mix_info = res.get("mix_entregue") or {}
    print("\n" + "=" * 95)
    print("RELATÓRIO DE ENTREGA DO AGENTE SDR DIÁRIO")
    print("=" * 95)
    print(f"Data: {data_hoje_sao_paulo()} | Gatilho: {args.gatilho} | Forçado: {args.forcar}")
    print(
        f"Leads Entregues: {res.get('leads_entregues', 0)} "
        f"(Escolas EM: {mix_info.get('escola_em', 0)} | Cursinhos: {mix_info.get('cursinho', 0)}) | "
        f"Tentativas: {res.get('tentativas_realizadas', 0)} | Rejeitadas no portão: {res.get('rejeitadas_portao', 0)}"
    )
    print(f"Custo Total Estimado: ${res.get('custo_total_usd', 0.0):.4f} USD")
    print(f"Dias Restantes na Base: {res.get('dias_restantes', 'N/D')} dias")
    if res.get("motivo_incompleto"):
        print(f"Motivo Incompleto: {res.get('motivo_incompleto')}")
    print("-" * 95)

    escolas = res.get("escolas_entregues", [])
    if escolas:
        print(f"{'Conta (ICP/UF)':<34} | {'Score':<5} | {'Contato Principal':<25} | {'Canal & Status'}")
        print("-" * 95)
        for e in escolas:
            tag = f"[{e.get('tipo_icp', 'escola_em')}/{e.get('uf') or '--'}]"
            nome_base = f"{e['nome'][:22]} {tag}"
            nome_c = (nome_base[:32] + "..") if len(nome_base) > 34 else nome_base
            contato_c = f"{e['contato_nome']} ({e['contato_cargo']})"[:25]
            canal_c = f"{e['contato_email']} [{e['contato_email_status']}]"
            if e.get("whatsapp"):
                canal_c += f" | WA: {e['whatsapp']}"
            print(f"{nome_c:<34} | {e['score']:<5} | {contato_c:<25} | {canal_c}")
            if e.get("gancho"):
                print(f"   └─ Gancho: \"{e['gancho']}\"")
                if e.get("fontes"):
                    print(f"      Fonte: {e['fontes'][0]}")
    else:
        print("Nenhuma escola entregue nesta rodada.")

    print("=" * 95 + "\n")


if __name__ == "__main__":
    main()
