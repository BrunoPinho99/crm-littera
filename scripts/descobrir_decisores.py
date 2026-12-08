#!/usr/bin/env python3
"""
Orquestrador de Descoberta de Decisores no Site Oficial (Google Places + Crawler + Gemini/Claude).
Processa escolas com status_qualificacao IN ('enriquecido', 'qualificado') sem site_verificado_em:
1. Google Places API (New) para descobrir site, telefone e avaliação da escola.
2. Crawler respeitoso de páginas internas com priorização de rotas e fallback SPA opcional.
3. Extrator LLM (Claude com fallback automático nativo para Gemini) e validação anti-alucinação.
4. Rankeamento explícito de e-mails pedagógicos/diretivos e cruzamento nominal de e-mails no domínio.
5. Preservação explícita de WhatsApp, Instagram, Decisor Principal vs Canal de Envio e logs sem falha silenciosa.
"""

import os
import re
import sys
import json
import logging
import argparse
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from scripts.lib.supabase_client import get_supabase_credentials
from scripts.lib.google_places import buscar_escola_places, extrair_dominio
from scripts.lib.site_crawler import (
    crawl_escola_site_detalhado,
    extrair_handle_instagram,
    eh_url_rede_social,
    dominio_base,
)
from scripts.lib.extrator_claude import extrair_decisores_com_claude
from scripts.lib.personalizador import gerar_pesquisa_personalizacao
from scripts.lib.hunter import hunter_domain_search, hunter_email_finder, DEFAULT_PRICE_HUNTER_CREDIT

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

# Prioridade estrita para seleção do Decisor Principal:
# coordenador_em > diretor_pedagogico > diretor_geral > mantenedor > secretaria > outro
PRIORIDADE_TIPOS = {
    "coordenador_em": 1,
    "diretor_pedagogico": 2,
    "diretor_geral": 3,
    "mantenedor": 4,
    "secretaria": 5,
    "outro": 6,
}

PROVEDORES_GENERICOS = {
    "gmail.com",
    "hotmail.com",
    "outlook.com",
    "yahoo.com",
    "yahoo.com.br",
    "bol.com.br",
    "uol.com.br",
    "icloud.com",
    "live.com",
    "proton.me",
    "protonmail.com",
}

PREFIXOS_FUNCIONAIS_NAO_NOMINAIS = (
    "coordenacao",
    "coord",
    "pedagogic",
    "pedagogia",
    "ensino",
    "ensinomedio",
    "enem",
    "vestibular",
    "diretoria",
    "direcao",
    "diretor",
    "gestao",
    "mantenedor",
    "contato",
    "atendimento",
    "faleconosco",
    "fale",
    "relacionamento",
    "comunicacao",
    "adm",
    "administrativo",
    "secretaria",
    "sec",
    "ouvidoria",
    "colegio",
    "escola",
    "info",
    "sac",
    "financeiro",
    "boleto",
    "cobranca",
    "rh",
    "vagas",
    "trabalhe",
    "noreply",
    "no-reply",
    "lgpd",
    "dpo",
    "privacidade",
    "marketing",
)


def normalizar_nome(nome: Any) -> str:
    """Normaliza nome de pessoa para agrupamento e deduplicação."""
    if not nome:
        return ""
    nfkd = unicodedata.normalize("NFKD", str(nome))
    ascii_str = "".join(c for c in nfkd if not unicodedata.combining(c)).lower().strip()
    return " ".join(ascii_str.split())


def _obter_score_detalhes_mutavel(
    esc: Dict[str, Any],
    patch_escola: Dict[str, Any]
) -> Dict[str, Any]:
    """
    Retorna cópia mutável de score_detalhes fazendo merge com o que já foi alterado
    em `patch_escola` antes de olhar o registro antigo em `esc` (evita sobrescrever whatsapp_links etc.).
    """
    if "score_detalhes" in patch_escola and isinstance(patch_escola["score_detalhes"], dict):
        return dict(patch_escola["score_detalhes"])
    base = esc.get("score_detalhes")
    return dict(base) if isinstance(base, dict) else {}


def _executar_request_supabase(
    method: str,
    endpoint: str,
    headers: Dict[str, str],
    payload: Any,
    contexto: str,
    contadores: Optional[Dict[str, int]] = None,
    timeout: int = 15,
) -> Tuple[bool, Optional[requests.Response]]:
    """Executa POST/PATCH no Supabase verificando status_code para eliminar falhas silenciosas."""
    try:
        resp = requests.request(method, endpoint, headers=headers, json=payload, timeout=timeout)
        if resp.status_code in (200, 201, 204):
            if contadores is not None:
                contadores["sucessos"] += 1
            return True, resp
        logging.error(
            f"[SUPABASE ERRO] {contexto}: {method} {endpoint} retornou HTTP {resp.status_code} — {resp.text[:300]}"
        )
        if contadores is not None:
            contadores["falhas"] += 1
        return False, resp
    except Exception as ex:
        logging.error(f"[SUPABASE EXCEÇÃO] {contexto}: {method} {endpoint} falhou — {ex}")
        if contadores is not None:
            contadores["falhas"] += 1
        return False, None


def _local_tem_palavra(local: str, palavras_exatas: Tuple[str, ...], radicais: Tuple[str, ...]) -> bool:
    tokens = [t for t in re.split(r"[._-]+", local) if t]
    if any(t in palavras_exatas for t in tokens):
        return True
    if any(t.startswith(r) for t in tokens for r in radicais):
        return True
    return any(r in local for r in radicais if len(r) >= 6)


def pontuar_email_institucional(
    email: str,
    dominio_escola: Optional[str] = None,
    funcao_indicada: Optional[str] = None,
) -> Tuple[int, int, int, str]:
    """
    Calcula chave de ordenação (menor = melhor prioridade) para e-mails de prospecção B2B:
    1. Pedagógico/EM (coordenacao@, pedagogico@, ensino@, enem@, vestibular@)
    2. Direção/Mantenedor (diretoria@, direcao@, diretor@, gestao@, mantenedora@)
    3. Contato geral (contato@, atendimento@, faleconosco@, relacionamento@)
    4. Secretaria (secretaria@, sec@)
    5. Outros e-mails válidos
    6. Administrativos/no-reply (financeiro@, rh@, boleto@, noreply@, lgpd@)
    """
    em = (email or "").strip().lower()
    if "@" not in em:
        return (999, 1, 1, em)
    local, dom = em.split("@", 1)
    dom_limpo = dominio_base(dom)
    dom_esc_limpo = dominio_base(dominio_escola or "")

    tier = 50
    if _local_tem_palavra(
        local,
        ("noreply", "rh", "lgpd", "dpo", "boleto", "vagas", "vaga", "financeiro"),
        ("no-reply", "noreply", "financeiro", "boleto", "cobranca", "trabalhe", "privacidade"),
    ):
        tier = 90
    elif _local_tem_palavra(
        local,
        ("coordenacao", "coord", "pedagogico", "pedagogia", "ensino", "ensinomedio", "em", "enem", "vestibular"),
        ("coordenacao", "coordenador", "coord", "pedagogic", "pedagogia", "ensinomedio", "vestibular"),
    ):
        tier = 10
    elif _local_tem_palavra(
        local,
        ("diretoria", "direcao", "diretor", "diretora", "gestao", "mantenedor", "mantenedora"),
        ("diretoria", "direcao", "diretor", "gestao", "mantenedor"),
    ):
        tier = 20
    elif _local_tem_palavra(
        local,
        ("contato", "atendimento", "faleconosco", "relacionamento", "comunicacao", "adm", "administrativo", "ouvidoria", "colegio", "escola"),
        ("contato", "atendimento", "faleconosco", "relacionamento", "comunicacao", "administrativo", "ouvidoria"),
    ):
        tier = 30
    elif _local_tem_palavra(
        local,
        ("secretaria", "sec"),
        ("secretaria", "secret."),
    ):
        tier = 40
    elif funcao_indicada == "coordenacao":
        tier = 10
    elif funcao_indicada == "direcao":
        tier = 20
    elif funcao_indicada == "geral":
        tier = 30
    elif funcao_indicada == "secretaria":
        tier = 40

    mesmo_dominio = 0 if (dom_esc_limpo and (dom_limpo == dom_esc_limpo or dom_limpo.endswith(f".{dom_esc_limpo}"))) else 1
    eh_generico = 1 if dom_limpo in PROVEDORES_GENERICOS else 0
    return (tier, mesmo_dominio, eh_generico, em)


def rankear_emails_institucionais(
    emails: List[str],
    dominio_escola: Optional[str] = None,
    mapa_funcoes: Optional[Dict[str, str]] = None,
) -> List[str]:
    """Ordena e deduplica lista de e-mails por prioridade pedagógica/comercial."""
    unicos = []
    vistos = set()
    for e in emails or []:
        em = (e or "").strip().lower()
        if em and "@" in em and em not in vistos:
            vistos.add(em)
            unicos.append(em)
    mapa = mapa_funcoes or {}
    return sorted(
        unicos,
        key=lambda em: pontuar_email_institucional(em, dominio_escola=dominio_escola, funcao_indicada=mapa.get(em)),
    )


def selecionar_melhor_whatsapp(whatsapps: List[str]) -> Optional[str]:
    """Seleciona o melhor número de WhatsApp (prioriza celular brasileiro 55 + DDD + 9...)."""
    validos: List[Tuple[int, str]] = []
    for raw in whatsapps or []:
        digitos = re.sub(r"\D", "", str(raw or ""))
        if len(digitos) in (10, 11):
            digitos = f"55{digitos}"
        if not (12 <= len(digitos) <= 15):
            continue
        score = 2
        if digitos.startswith("55") and len(digitos) == 13 and digitos[4] == "9":
            score = 0  # Celular BR 9 dígitos
        elif digitos.startswith("55"):
            score = 1
        validos.append((score, digitos))
    if not validos:
        return None
    validos.sort(key=lambda item: (item[0], item[1]))
    return validos[0][1]


def eh_email_funcional(email: str) -> bool:
    local = (email or "").strip().lower().split("@")[0]
    local_sem_sep = re.sub(r"[._-]", "", local)
    return any(
        local.startswith(p) or local_sem_sep.startswith(p)
        for p in PREFIXOS_FUNCIONAIS_NAO_NOMINAIS
    )


def cruzar_emails_nominais(
    contatos: List[Dict[str, Any]],
    emails_crawler: List[str],
    dominio_escola: Optional[str] = None,
    site_url: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Cruza e-mails reais encontrados no crawler (sem inventar endereços) com o primeiro nome
    e sobrenome de decisores sem e-mail (vindos do site ou do QSA do CNPJ).
    """
    if not contatos or not emails_crawler:
        return contatos

    dom_escola = dominio_base(dominio_escola or extrair_dominio(site_url or "") or "")
    emails_ja_usados = {(c.get("email") or "").strip().lower() for c in contatos if c.get("email")}

    # Candidatos reais do site pertencentes ao domínio (nunca inventa endereços nem pega caixas genéricas)
    candidatos_email: List[str] = []
    for raw_em in emails_crawler:
        em = (raw_em or "").strip().lower()
        if not em or "@" not in em or em in emails_ja_usados or eh_email_funcional(em):
            continue
        dom_em = dominio_base(em.split("@", 1)[1])
        if dom_escola and dom_em != dom_escola and not dom_em.endswith(f".{dom_escola}"):
            continue
        if not dom_escola and dom_em in PROVEDORES_GENERICOS:
            continue
        candidatos_email.append(em)

    if not candidatos_email:
        return contatos

    # Mapeia primeiro nome para verificar unicidade caso apareça só primeiro_nome@dominio
    contagem_primeiro_nome: Dict[str, int] = {}
    for c in contatos:
        partes = [p for p in normalizar_nome(c.get("nome")).split() if len(p) >= 2]
        if partes:
            contagem_primeiro_nome[partes[0]] = contagem_primeiro_nome.get(partes[0], 0) + 1

    stopwords_nome = {"da", "de", "do", "das", "dos", "e"}
    for c in contatos:
        if c.get("email"):
            continue
        tokens_nome = [t for t in normalizar_nome(c.get("nome")).split() if t not in stopwords_nome and len(t) >= 2]
        if len(tokens_nome) < 2:
            continue
        primeiro = tokens_nome[0]
        sobrenomes = tokens_nome[1:]
        ultimo = sobrenomes[-1]

        melhor_match = None
        for em in candidatos_email:
            if em in emails_ja_usados:
                continue
            local = em.split("@", 1)[0]
            local_tokens = [t for t in re.split(r"[._-]+", normalizar_nome(local)) if t]
            local_junto = re.sub(r"[^a-z0-9]", "", local)

            bate_completo = (
                (primeiro in local_tokens and any(s in local_tokens for s in sobrenomes))
                or any(local_junto == f"{primeiro}{s}" for s in sobrenomes)
                or any(local_junto == f"{primeiro[0]}{s}" for s in sobrenomes if len(s) >= 4)
                or any(local_tokens == [primeiro[0], s] for s in sobrenomes if len(s) >= 4)
                or (local_tokens == [primeiro, ultimo])
            )
            bate_unico_primeiro = (
                local_junto == primeiro
                and len(primeiro) >= 4
                and contagem_primeiro_nome.get(primeiro, 0) == 1
            )

            if bate_completo or bate_unico_primeiro:
                melhor_match = em
                break

        if melhor_match:
            c["email"] = melhor_match
            c["email_status"] = c.get("email_status") or "nao_verificado"
            c["confianca"] = max(c.get("confianca") or 0, 80)
            if not c.get("fonte_url") and site_url:
                c["fonte_url"] = site_url
            emails_ja_usados.add(melhor_match)
            logging.info(f"  -> Cruzamento nominal vinculou '{melhor_match}' para {c.get('nome')}")

    return contatos


def registrar_custo(
    url: str,
    key: str,
    escola_id: str,
    servico: str,
    unidades: float,
    custo_usd: float,
    execucao_id: Optional[str] = None
):
    """Registra uma linha de custo na tabela custos_agente."""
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
    _executar_request_supabase("POST", endpoint, headers, payload, f"custo {servico}", timeout=10)


def registrar_agente_execucao(
    url: str,
    key: str,
    status: str,
    leads_encontrados: int,
    leads_inseridos: int,
    mensagem: str,
    iniciado_em: datetime
) -> Optional[str]:
    """Registra a execução em agente_execucoes e retorna seu id."""
    endpoint = f"{url}/rest/v1/agente_execucoes"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "return=representation"
    }
    payload = {
        "iniciado_em": iniciado_em.isoformat(),
        "finalizado_em": datetime.now(timezone.utc).isoformat(),
        "status": status,
        "leads_encontrados": leads_encontrados,
        "leads_inseridos": leads_inseridos,
        "mensagem": mensagem
    }
    ok, res = _executar_request_supabase("POST", endpoint, headers, payload, "agente_execucoes (início)", timeout=15)
    if ok and res is not None:
        try:
            body = res.json()
            if body:
                return body[0].get("id")
        except Exception as ex:
            logging.warning(f"Erro ao interpretar retorno de agente_execucoes: {ex}")
    return None


def selecionar_contato_principal(contatos: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Define principal = True estritamente para o Decisor Principal pela hierarquia pedagógica:
    coordenador_em > diretor_pedagogico > diretor_geral > mantenedor > secretaria > outro.
    O e-mail desempata apenas contatos no mesmo nível hierárquico (secretaria com e-mail
    NÃO toma a vaga de Diretor/Coordenador sem e-mail nominal).
    """
    if not contatos:
        return []

    def chave_ordenacao(c: Dict[str, Any]):
        tipo = c.get("tipo") or "outro"
        rank_tipo = PRIORIDADE_TIPOS.get(tipo, 99)
        tem_email = 0 if c.get("email") else 1  # Desempate dentro do mesmo nível de cargo
        confianca = -(c.get("confianca") or 0)
        return (rank_tipo, tem_email, confianca)

    contatos_ordenados = sorted(contatos, key=chave_ordenacao)

    for i, c in enumerate(contatos_ordenados):
        c["principal"] = (i == 0)

    return contatos_ordenados


def definir_canal_envio(
    contatos_finais: List[Dict[str, Any]],
    email_institucional_escolhido: Optional[str],
    whatsapp_escola: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Separa Decisor Principal de Canal de Envio:
    - Se o decisor principal possui e-mail nominal, usa esse e-mail;
    - Caso contrário, mantém o decisor principal nomeado e usa o melhor e-mail
      institucional da escola endereçado nominalmente a ele.
    """
    decisor = next((c for c in contatos_finais if c.get("principal")), None)
    if decisor and decisor.get("email"):
        return {
            "email": decisor["email"].strip().lower(),
            "modo": "nominal_decisor",
            "decisor_nome": decisor.get("nome"),
            "decisor_cargo": decisor.get("cargo"),
            "whatsapp": decisor.get("telefone") or whatsapp_escola,
        }
    return {
        "email": email_institucional_escolhido,
        "modo": "institucional_para_decisor" if decisor and email_institucional_escolhido else "institucional",
        "decisor_nome": decisor.get("nome") if decisor else None,
        "decisor_cargo": decisor.get("cargo") if decisor else None,
        "whatsapp": (decisor.get("telefone") if decisor else None) or whatsapp_escola,
    }


def consolidar_contatos(
    existentes: List[Dict[str, Any]],
    novos: List[Dict[str, Any]]
) -> List[Dict[str, Any]]:
    """
    Junta contatos duplicados da mesma escola (mesmo nome normalizado):
    mantém um registro, somando fontes e ficando com o e-mail de maior confiança.
    """
    grupos: Dict[str, List[Dict[str, Any]]] = {}

    for c in existentes + novos:
        chave = normalizar_nome(c.get("nome"))
        if not chave:
            continue
        grupos.setdefault(chave, []).append(c)

    consolidados: List[Dict[str, Any]] = []
    for chave, lista in grupos.items():
        base = dict(lista[0])
        fontes = set()
        melhor_email = None
        melhor_confianca_email = -1

        for item in lista:
            if item.get("fonte"):
                fontes.add(item["fonte"])
            if item.get("email"):
                conf = item.get("confianca") or 50
                if conf > melhor_confianca_email:
                    melhor_email = item["email"]
                    melhor_confianca_email = conf

            if not base.get("cargo") and item.get("cargo"):
                base["cargo"] = item["cargo"]
            if (not base.get("tipo") or base.get("tipo") == "outro") and item.get("tipo") and item.get("tipo") != "outro":
                base["tipo"] = item["tipo"]
            if not base.get("evidencia") and item.get("evidencia"):
                base["evidencia"] = item["evidencia"]
            if not base.get("fonte_url") and item.get("fonte_url"):
                base["fonte_url"] = item["fonte_url"]

        if melhor_email:
            base["email"] = melhor_email
        base["fonte_consolidada"] = ", ".join(sorted(list(fontes)))
        consolidados.append(base)

    return consolidados


def processar_decisores_escolas(
    limite: int = 40,
    dry_run: bool = False,
    reprocessar: bool = False,
    execucao_id: Optional[str] = None,
    registrar_execucao: bool = True
) -> Dict[str, Any]:
    iniciado_em = datetime.now(timezone.utc)
    url, key = get_supabase_credentials()

    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Accept": "application/json"
    }

    status_filter = "site_verificado_em=is.null" if not reprocessar else "site_verificado_em=not.is.null"
    query_url = (
        f"{url}/rest/v1/escolas"
        f"?status_qualificacao=in.(enriquecido,qualificado)&{status_filter}"
        f"&order=matriculas_em.desc.nullslast"
        f"&limit={limite}"
    )

    logging.info(f"Buscando até {limite} escolas enriquecidas ({status_filter})...")
    res = requests.get(query_url, headers=headers, timeout=20)
    if res.status_code != 200:
        raise RuntimeError(f"Erro ao consultar escolas no Supabase: {res.text}")

    escolas = res.json()
    logging.info(f"Encontradas {len(escolas)} escolas para descoberta de decisores.")

    if not dry_run and registrar_execucao and not execucao_id:
        execucao_id = registrar_agente_execucao(
            url, key, "rodando", len(escolas), 0, "Iniciando descoberta de decisores via site", iniciado_em
        )

    contadores_db = {"sucessos": 0, "falhas": 0}
    resumo = {
        "escolas_processadas": len(escolas),
        "com_site_encontrado": 0,
        "paginas_rastreadas": 0,
        "contatos_identificados": 0,
        "contatos_com_email": 0,
        "gravacoes_sucesso": 0,
        "gravacoes_falhas": 0,
        "custo_total_usd": 0.0,
        "linhas_tabela": []
    }

    for idx, esc in enumerate(escolas, start=1):
        nome_escola = esc.get("nome") or ""
        cidade = esc.get("cidade") or ""
        uf = esc.get("uf") or ""
        bairro = esc.get("bairro")
        site_atual = esc.get("site")
        dominio_atual = esc.get("dominio")

        logging.info(f"\n[{idx}/{len(escolas)}] Processando: {nome_escola} ({cidade}/{uf})...")
        custo_escola_usd = 0.0
        patch_escola: Dict[str, Any] = {}

        # 1. Google Places (se ainda não tiver site ou place_id)
        if not site_atual or not esc.get("google_place_id"):
            place = buscar_escola_places(nome_escola, cidade, uf, bairro, telefone=esc.get("telefone"))
            if place:
                custo_places = 0.032
                custo_escola_usd += custo_places
                if not dry_run:
                    registrar_custo(url, key, esc["id"], "google_places", 1, custo_places, execucao_id)

                if place.get("site") and not site_atual:
                    candidate_site = place["site"]
                    ig_handle = extrair_handle_instagram(candidate_site)
                    if ig_handle and not esc.get("instagram_url"):
                        patch_escola["instagram_url"] = f"https://instagram.com/{ig_handle}"
                        patch_escola["instagram_handle"] = ig_handle
                        logging.info(f"  -> Google Places retornou Instagram oficial: @{ig_handle}")
                    if not eh_url_rede_social(candidate_site):
                        site_atual = candidate_site
                        patch_escola["site"] = site_atual
                if place.get("dominio") and not dominio_atual and site_atual:
                    dominio_atual = place["dominio"]
                    patch_escola["dominio"] = dominio_atual
                if place.get("google_place_id"):
                    patch_escola["google_place_id"] = place["google_place_id"]
                if place.get("google_rating") is not None:
                    patch_escola["google_rating"] = place["google_rating"]
                if place.get("google_avaliacoes") is not None:
                    patch_escola["google_avaliacoes"] = place["google_avaliacoes"]
                if not esc.get("telefone") and place.get("telefone"):
                    patch_escola["telefone"] = place["telefone"]

        if site_atual:
            resumo["com_site_encontrado"] += 1
            logging.info(f"  -> Site Oficial: {site_atual} (Domínio: {dominio_atual})")

        # 2. Crawler do Site
        paginas: List[Dict[str, Any]] = []
        crawl_meta: Dict[str, Any] = {"status": "sem_site", "erro": None}
        if site_atual and eh_url_rede_social(site_atual):
            ig_h = extrair_handle_instagram(site_atual)
            if ig_h and not esc.get("instagram_url"):
                patch_escola["instagram_url"] = f"https://instagram.com/{ig_h}"
                patch_escola["instagram_handle"] = ig_h
            crawl_meta = {"status": "rede_social", "erro": None}
            site_atual = None

        emails_crawler: List[str] = []
        whatsapps_crawler: List[str] = []

        if site_atual:
            paginas, crawl_meta = crawl_escola_site_detalhado(site_atual, max_paginas=8)
            resumo["paginas_rastreadas"] += len(paginas)

            for pag in paginas:
                if not esc.get("instagram_url") and not patch_escola.get("instagram_url"):
                    for ig_link in pag.get("instagram_links") or []:
                        handle = extrair_handle_instagram(ig_link)
                        if handle:
                            patch_escola["instagram_url"] = f"https://instagram.com/{handle}"
                            patch_escola["instagram_handle"] = handle
                            logging.info(f"  -> Instagram encontrado: @{handle}")
                            break
                for em in pag.get("emails") or []:
                    if em not in emails_crawler:
                        emails_crawler.append(em)
                for wa in pag.get("whatsapp_links") or []:
                    if wa not in whatsapps_crawler:
                        whatsapps_crawler.append(wa)

            if whatsapps_crawler:
                sd = _obter_score_detalhes_mutavel(esc, patch_escola)
                existentes_wa = sd.get("whatsapp_links") if isinstance(sd.get("whatsapp_links"), list) else []
                sd["whatsapp_links"] = list(dict.fromkeys([*existentes_wa, *whatsapps_crawler]))
                patch_escola["score_detalhes"] = sd

                melhor_wa = selecionar_melhor_whatsapp(sd["whatsapp_links"])
                if melhor_wa:
                    patch_escola["whatsapp"] = melhor_wa
                    if not esc.get("telefone") and not patch_escola.get("telefone"):
                        patch_escola["telefone"] = melhor_wa
                logging.info(f"  -> WhatsApp preservado: {patch_escola.get('whatsapp') or whatsapps_crawler[0]}")

            # Pesquisa e gancho de personalização com LLM (Claude ou Gemini)
            if paginas and not esc.get("resumo_pesquisa"):
                pers = gerar_pesquisa_personalizacao(esc, paginas=paginas)
                if pers.get("resumo_pesquisa"):
                    patch_escola["resumo_pesquisa"] = pers["resumo_pesquisa"]
                if pers.get("gancho_personalizacao"):
                    patch_escola["gancho_personalizacao"] = pers["gancho_personalizacao"]
                if pers.get("fontes_pesquisa"):
                    patch_escola["fontes_pesquisa"] = pers["fontes_pesquisa"]
                custo_escola_usd += pers.get("custo_usd", 0.0)

        novos_contatos: List[Dict[str, Any]] = []
        mapa_funcoes_llm: Dict[str, str] = {}
        emails_llm_list: List[str] = []

        # 3. Extração com LLM (Claude com fallback automático nativo para Gemini)
        if paginas:
            resultado_llm, meta_custo = extrair_decisores_com_claude(
                nome_escola=nome_escola,
                dominio=dominio_atual,
                paginas=paginas
            )
            custo_llm = meta_custo.get("custo_usd", 0.0)
            custo_escola_usd += custo_llm
            if not dry_run and custo_llm > 0:
                prov = meta_custo.get("provedor") or (
                    "gemini" if str(meta_custo.get("modelo", "")).startswith("gemini") else "claude"
                )
                registrar_custo(
                    url, key, esc["id"], f"{prov}_{meta_custo.get('modelo', 'llm')}",
                    meta_custo.get("input_tokens", 0) + meta_custo.get("output_tokens", 0),
                    custo_llm, execucao_id
                )

            if resultado_llm.get("oferece_ensino_medio_no_site") is False:
                trecho_em = resultado_llm.get("trecho_ensino_medio") or "Site informa não ofertar Ensino Médio"
                patch_escola["precisa_revisao"] = True
                patch_escola["observacao_revisao"] = f"Site afirma não ter Ensino Médio: {trecho_em}"
                logging.warning(f"  [ALERTA ENSINO MÉDIO] Escola marcada para revisão: {trecho_em}")

            inst_emails = resultado_llm.get("emails_institucionais", [])
            if inst_emails:
                for e_obj in inst_emails:
                    em_str = (e_obj.get("email") or "").strip().lower()
                    if em_str:
                        emails_llm_list.append(em_str)
                        if e_obj.get("funcao_indicada"):
                            mapa_funcoes_llm[em_str] = e_obj["funcao_indicada"]

                # Bug 1 corrigido: merge com patch_escola.get("score_detalhes") preservando whatsapp_links!
                sd = _obter_score_detalhes_mutavel(esc, patch_escola)
                sd["emails_institucionais"] = emails_llm_list
                patch_escola["score_detalhes"] = sd

            for p in resultado_llm.get("pessoas", []):
                novos_contatos.append({
                    "escola_id": esc["id"],
                    "nome": p["nome"],
                    "cargo": p["cargo_como_escrito"],
                    "tipo": p["tipo"],
                    "email": p.get("email"),
                    "email_status": "nao_verificado",
                    "telefone": p.get("telefone"),
                    "fonte": "site",
                    "fonte_url": p.get("url_fonte"),
                    "evidencia": p.get("trecho_literal"),
                    "confianca": 85 if p.get("email") else 75
                })

        # Ranking explícito de e-mails institucionais (Bug 3: pedagógico/diretoria > contato > secretaria)
        todos_emails_inst = emails_llm_list + [e for e in emails_crawler if e not in emails_llm_list]
        emails_inst_rankeados = rankear_emails_institucionais(
            todos_emails_inst,
            dominio_escola=dominio_atual,
            mapa_funcoes=mapa_funcoes_llm,
        )
        melhor_email_inst = emails_inst_rankeados[0] if emails_inst_rankeados else None
        email_geral_atual = (esc.get("email_geral") or "").strip().lower()

        if melhor_email_inst:
            deve_atualizar_email_geral = not email_geral_atual or (
                esc.get("email_geral_status") in (None, "nao_verificado", "desconhecido")
                and pontuar_email_institucional(melhor_email_inst, dominio_atual, mapa_funcoes_llm.get(melhor_email_inst))
                < pontuar_email_institucional(email_geral_atual, dominio_atual)
            )
            if deve_atualizar_email_geral and melhor_email_inst != email_geral_atual:
                patch_escola["email_geral"] = melhor_email_inst
                patch_escola["email_geral_status"] = "nao_verificado"
                logging.info(f"  -> Melhor e-mail institucional priorizado: {melhor_email_inst}")

        # 4. Hunter.io Opcional (se API key configurada)
        if dominio_atual:
            contatos_hunter, creditos_ds = hunter_domain_search(dominio_atual)
            if creditos_ds > 0:
                custo_h = creditos_ds * DEFAULT_PRICE_HUNTER_CREDIT
                custo_escola_usd += custo_h
                if not dry_run:
                    registrar_custo(url, key, esc["id"], "hunter_domain_search", creditos_ds, custo_h, execucao_id)

                for ch in contatos_hunter:
                    novos_contatos.append({
                        "escola_id": esc["id"],
                        "nome": ch["nome"],
                        "cargo": ch["cargo"],
                        "tipo": "diretor_pedagogico" if "pedag" in ch["cargo"].lower() else "diretor_geral",
                        "email": ch.get("email"),
                        "email_status": "nao_verificado",
                        "fonte": "hunter",
                        "fonte_url": ch.get("fonte_url"),
                        "confianca": ch.get("confianca", 70)
                    })

        # 5. Busca contatos existentes da escola para consolidar e evitar duplicações
        res_contatos_existentes = requests.get(
            f"{url}/rest/v1/contatos?escola_id=eq.{esc['id']}", headers=headers, timeout=15
        )
        contatos_existentes = res_contatos_existentes.json() if res_contatos_existentes.status_code == 200 else []

        for ce in contatos_existentes:
            if not ce.get("email") and ce.get("nome") and dominio_atual:
                cargo_c = (ce.get("cargo") or "").lower()
                tipo_c = (ce.get("tipo") or "").lower()
                if any(x in cargo_c or x in tipo_c for x in ["diretor", "mantenedor", "coordenador"]):
                    found_email, h_url, score, creditos_ef = hunter_email_finder(ce["nome"], dominio_atual)
                    if creditos_ef > 0:
                        custo_ef = creditos_ef * DEFAULT_PRICE_HUNTER_CREDIT
                        custo_escola_usd += custo_ef
                        if not dry_run:
                            registrar_custo(url, key, esc["id"], "hunter_email_finder", creditos_ef, custo_ef, execucao_id)
                        if found_email:
                            ce["email"] = found_email
                            ce["fonte"] = "hunter"
                            ce["confianca"] = score

        # Consolida, cruza e-mails nominais do crawler com decisores (site + QSA) e escolhe Decisor Principal
        contatos_consolidados = consolidar_contatos(contatos_existentes, novos_contatos)
        contatos_consolidados = cruzar_emails_nominais(
            contatos_consolidados,
            emails_crawler=emails_crawler,
            dominio_escola=dominio_atual,
            site_url=site_atual,
        )
        contatos_finais = selecionar_contato_principal(contatos_consolidados)

        whatsapp_resolvido = patch_escola.get("whatsapp") or esc.get("whatsapp")
        canal_envio = definir_canal_envio(
            contatos_finais,
            patch_escola.get("email_geral") or esc.get("email_geral"),
            whatsapp_escola=whatsapp_resolvido,
        )
        sd_final = _obter_score_detalhes_mutavel(esc, patch_escola)
        sd_final["canal_envio"] = canal_envio
        if emails_inst_rankeados:
            sd_final["emails_rankeados"] = emails_inst_rankeados

        # Bug 4 corrigido: só preenche site_verificado_em se o crawler leu ao menos 1 página válida
        # (ou se realmente não existe site); em erro de rede / SPA sem conteúdo / robots, marca para retentar.
        crawl_status = crawl_meta.get("status", "sem_site")
        if not site_atual or crawl_status in ("sem_site", "rede_social"):
            patch_escola["crawl_status"] = crawl_status
            patch_escola["site_verificado_em"] = datetime.now(timezone.utc).isoformat()
        elif len(paginas) >= 1 and crawl_status == "sucesso":
            patch_escola["crawl_status"] = "ok"
            patch_escola["site_verificado_em"] = datetime.now(timezone.utc).isoformat()
        elif crawl_status == "spa_vazio" and (
            contatos_finais or melhor_email_inst or whatsapp_resolvido or patch_escola.get("instagram_handle")
        ):
            patch_escola["crawl_status"] = "spa_parcial"
            patch_escola["site_verificado_em"] = datetime.now(timezone.utc).isoformat()
        else:
            tentativas_prev = 0
            if isinstance(sd_final.get("crawl_tentativa"), dict):
                tentativas_prev = int(sd_final["crawl_tentativa"].get("tentativas") or 0)
            tentativas_atual = tentativas_prev + 1
            status_retentativa = f"retentar_{crawl_status}"
            patch_escola["crawl_status"] = status_retentativa
            sd_final["crawl_tentativa"] = {
                "status": status_retentativa,
                "erro": crawl_meta.get("erro") or "Sem páginas HTML válidas",
                "tentativas": tentativas_atual,
                "ultima_em": datetime.now(timezone.utc).isoformat(),
            }
            if tentativas_atual >= 3:
                # Evita loop infinito caso o site esteja permanentemente offline após 3 tentativas
                patch_escola["site_verificado_em"] = datetime.now(timezone.utc).isoformat()
                patch_escola["crawl_status"] = f"{crawl_status}_esgotado"
                logging.warning(
                    f"  [CRAWL ESGOTADO] {nome_escola} após {tentativas_atual} tentativas; liberando site_verificado_em."
                )
            else:
                logging.warning(
                    f"  [RETENTATIVA CRAWL] {nome_escola} marcada como '{status_retentativa}' "
                    f"(tentativa {tentativas_atual}/3) sem queimar site_verificado_em."
                )

        patch_escola["score_detalhes"] = sd_final

        # 6. Gravações no Supabase (com checagem estrita de HTTP status)
        if not dry_run:
            patch_url = f"{url}/rest/v1/escolas?id=eq.{esc['id']}"
            patch_headers = {
                "apikey": key,
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json"
            }
            _executar_request_supabase(
                "PATCH", patch_url, patch_headers, patch_escola,
                f"atualizar escola {nome_escola}", contadores=contadores_db, timeout=15
            )

            for c in contatos_finais:
                c_payload = {
                    "escola_id": esc["id"],
                    "nome": c.get("nome"),
                    "cargo": c.get("cargo"),
                    "tipo": c.get("tipo"),
                    "email": c.get("email"),
                    "email_status": c.get("email_status", "nao_verificado"),
                    "telefone": c.get("telefone"),
                    "fonte": c.get("fonte", "site"),
                    "fonte_url": c.get("fonte_url"),
                    "evidencia": c.get("evidencia"),
                    "confianca": c.get("confianca"),
                    "principal": c.get("principal", False)
                }

                if c.get("id"):
                    _executar_request_supabase(
                        "PATCH", f"{url}/rest/v1/contatos?id=eq.{c['id']}", patch_headers, c_payload,
                        f"atualizar contato {c.get('nome')}", contadores=contadores_db, timeout=10
                    )
                else:
                    _executar_request_supabase(
                        "POST", f"{url}/rest/v1/contatos", patch_headers, c_payload,
                        f"inserir contato {c.get('nome')}", contadores=contadores_db, timeout=10
                    )

        contatos_com_email_esc = sum(1 for c in contatos_finais if c.get("email"))
        resumo["contatos_identificados"] += len(contatos_finais)
        resumo["contatos_com_email"] += contatos_com_email_esc
        resumo["custo_total_usd"] += custo_escola_usd

        decisor_principal = next((c for c in contatos_finais if c.get("principal")), None)
        ig_handle_final = patch_escola.get("instagram_handle") or esc.get("instagram_handle")

        resumo["linhas_tabela"].append({
            "escola": nome_escola,
            "site": site_atual or "Não encontrado",
            "decisor": (
                f"{decisor_principal.get('nome')} ({decisor_principal.get('cargo') or decisor_principal.get('tipo')})"
                if decisor_principal
                else "Sem decisor"
            ),
            "melhor_email": canal_envio.get("email") or "-",
            "whatsapp": whatsapp_resolvido or "-",
            "instagram": f"@{ig_handle_final}" if ig_handle_final else "-",
            "contatos": [
                {
                    "nome": c.get("nome"),
                    "cargo": c.get("cargo"),
                    "fonte": c.get("fonte"),
                    "tem_email": bool(c.get("email")),
                    "principal": c.get("principal", False)
                }
                for c in contatos_finais
            ],
            "custo_usd": custo_escola_usd
        })

    resumo["gravacoes_sucesso"] = contadores_db["sucessos"]
    resumo["gravacoes_falhas"] = contadores_db["falhas"]

    status_execucao = "sucesso"
    if not dry_run and contadores_db["falhas"] > 0 and contadores_db["sucessos"] == 0:
        status_execucao = "erro"

    msg_final = (
        f"Descoberta de decisores finalizada: {len(escolas)} escolas processadas, "
        f"{resumo['com_site_encontrado']} com site, {resumo['contatos_identificados']} contatos totais, "
        f"{resumo['contatos_com_email']} com e-mail, gravações OK/Falhas: {contadores_db['sucessos']}/{contadores_db['falhas']}. "
        f"Custo total estimado: ${resumo['custo_total_usd']:.4f} USD."
    )
    logging.info(f"=== RESUMO: {msg_final} ===")

    if not dry_run and execucao_id and registrar_execucao:
        patch_exec = {
            "finalizado_em": datetime.now(timezone.utc).isoformat(),
            "status": status_execucao,
            "leads_encontrados": resumo["com_site_encontrado"],
            "leads_inseridos": resumo["contatos_identificados"],
            "mensagem": msg_final
        }
        patch_headers = {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json"
        }
        _executar_request_supabase(
            "PATCH", f"{url}/rest/v1/agente_execucoes?id=eq.{execucao_id}", patch_headers, patch_exec,
            "finalizar agente_execucoes", timeout=10
        )

    return resumo


def main():
    parser = argparse.ArgumentParser(description="Descoberta de Decisores no Site Oficial com Claude/Gemini")
    parser.add_argument("--limite", type=int, default=40, help="Quantidade de escolas a processar (padrão: 40)")
    parser.add_argument("--dry-run", action="store_true", help="Executa sem gravar no Supabase")
    parser.add_argument("--reprocessar", action="store_true", help="Reprocessa escolas mesmo se site_verificado_em já estiver preenchido")
    args = parser.parse_args()

    resumo = processar_decisores_escolas(limite=args.limite, dry_run=args.dry_run, reprocessar=args.reprocessar)

    print("\n" + "=" * 126)
    print("TABELA DE RESULTADOS — DESCOBERTA DE DECISORES (FASE 2)")
    print("=" * 126)
    print(
        f"{'Escola':<24} | {'Decisor Principal':<26} | {'Melhor E-mail':<28} | "
        f"{'WhatsApp':<15} | {'Instagram':<18} | {'Custo'}"
    )
    print("-" * 126)
    for linha in resumo["linhas_tabela"]:
        esc_str = (linha["escola"][:22] + "..") if len(linha["escola"]) > 24 else linha["escola"]
        dec_str = (linha["decisor"][:24] + "..") if len(linha["decisor"]) > 26 else linha["decisor"]
        em_str = (linha["melhor_email"][:26] + "..") if len(linha["melhor_email"]) > 28 else linha["melhor_email"]
        wa_str = (linha["whatsapp"][:15])
        ig_str = (linha["instagram"][:16] + "..") if len(linha["instagram"]) > 18 else linha["instagram"]
        print(
            f"{esc_str:<24} | {dec_str:<26} | {em_str:<28} | "
            f"{wa_str:<15} | {ig_str:<18} | ${linha['custo_usd']:.4f}"
        )

    print("=" * 126)
    print(f"Total de Escolas: {resumo['escolas_processadas']}")
    print(f"Com Site Encontrado: {resumo['com_site_encontrado']}")
    print(f"Páginas Rastreadas: {resumo['paginas_rastreadas']}")
    print(f"Contatos Totais: {resumo['contatos_identificados']}")
    print(f"Contatos com E-mail: {resumo['contatos_com_email']}")
    print(f"Custo Total Estimado: ${resumo['custo_total_usd']:.4f} USD")
    print("=" * 126 + "\n")


if __name__ == "__main__":
    main()
