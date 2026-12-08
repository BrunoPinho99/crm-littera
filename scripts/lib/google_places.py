"""
Módulo de integração com a Google Places API (New) — Text Search.
Busca o site oficial, telefone, Place ID, nota e avaliações de escolas particulares.
"""

import os
import re
import json
import logging
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from typing import Dict, Any, Optional, List, Tuple
import requests
from rapidfuzz import fuzz

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

PLACES_API_ENDPOINT = "https://places.googleapis.com/v1/places:searchText"
FIELD_MASK = (
    "places.id,places.displayName,places.formattedAddress,"
    "places.websiteUri,places.nationalPhoneNumber,places.rating,places.userRatingCount,"
    "places.businessStatus"
)

TERMOS_BUSCA_CURSINHOS = [
    "cursinho pré-vestibular",
    "curso preparatório ENEM",
    "colégio e curso",
]
CURSINHOS_POPULARES_EXCLUIR = (
    "cursinho popular",
    "projeto popular",
    "comunitario",
    "gratuito",
    "solidario",
    "projeto social",
)
CURSOR_CURSINHOS_CHAVE = "google_places_cursinhos"
CUSTO_PLACES_TEXT_SEARCH_USD = 0.032
REGIOES_CONFIG_PATH = Path(__file__).resolve().parent.parent / "config" / "regioes.json"

def normalizar_texto(texto: Any) -> str:
    """Remove acentuação e caracteres especiais para comparação flexível."""
    if not texto:
        return ""
    nfkd = unicodedata.normalize("NFKD", str(texto))
    ascii_str = "".join(c for c in nfkd if not unicodedata.combining(c)).lower().strip()
    return re.sub(r"[^a-z0-9\s]", " ", ascii_str)


# Abreviações frequentes nos nomes do Censo Escolar (INEP)
ABREVIACOES_INEP = {
    "col": "colegio",
    "c": "centro",
    "ced": "centro educacional",
    "cef": "centro de ensino fundamental",
    "cem": "centro de ensino medio",
    "ens": "ensino",
    "educ": "educacional",
    "esc": "escola",
    "unid": "unidade",
    "inst": "instituto",
    "fund": "fundamental",
    "med": "medio",
    "sto": "santo",
    "sta": "santa",
    "n": "nossa",
    "sra": "senhora",
    "prof": "professor",
}

# Palavras genéricas que não identificam a escola
PALAVRAS_GENERICAS = {
    "colegio", "escola", "centro", "educacional", "ensino", "fundamental", "medio",
    "infantil", "unidade", "de", "da", "do", "das", "dos", "e", "em", "ltda", "me", "eireli",
    "educacao", "instituto", "school", "college", "the", "of", "curso", "cursos", "pre",
    "vestibular", "particular", "sociedade", "associacao", "brasil", "df", "go",
}


def expandir_nome_inep(nome: str) -> str:
    tokens = normalizar_texto(nome).split()
    return " ".join(ABREVIACOES_INEP.get(t, t) for t in tokens)


def tokens_distintivos(nome: str, cidade: str = "") -> list:
    cidade_tokens = set(normalizar_texto(cidade).split())
    return [
        t for t in expandir_nome_inep(nome).split()
        if t not in PALAVRAS_GENERICAS and t not in cidade_tokens and len(t) > 2
    ]


def somente_digitos(valor: Any) -> str:
    return re.sub(r"\D", "", str(valor or ""))


def telefones_batem(tel_a: Any, tel_b: Any) -> bool:
    a, b = somente_digitos(tel_a), somente_digitos(tel_b)
    return len(a) >= 8 and len(b) >= 8 and a[-8:] == b[-8:]


def avaliar_candidato(nome: str, cidade: str, display_name: str) -> float:
    """
    Similaridade robusta entre o nome do Censo e o nome do Google:
    combina token_set_ratio dos nomes expandidos com a cobertura dos tokens distintivos.
    """
    alvo = expandir_nome_inep(nome)
    cand = normalizar_texto(display_name)
    sim_global = fuzz.token_set_ratio(alvo, cand) / 100.0

    distintivos = tokens_distintivos(nome, cidade)
    if not distintivos:
        return sim_global

    cand_tokens = cand.split()
    cobertos = sum(
        1 for t in distintivos
        if any(fuzz.ratio(t, c) >= 85 for c in cand_tokens)
    )
    cobertura = cobertos / len(distintivos)
    return min(sim_global, 1.0) * 0.4 + cobertura * 0.6

def extrair_dominio(url: str) -> Optional[str]:
    """Extrai o domínio limpo da URL, sem protocolo, porta, barra ou prefixo www."""
    if not url:
        return None
    try:
        parsed = urlparse(url.strip())
        netloc = parsed.netloc or parsed.path.split("/")[0]
        netloc = netloc.split(":")[0].lower().strip()
        if netloc.startswith("www."):
            netloc = netloc[4:]
        return netloc if netloc else None
    except Exception:
        return None

def buscar_escola_places(
    nome: str,
    cidade: str,
    uf: str,
    bairro: Optional[str] = None,
    api_key: Optional[str] = None,
    similaridade_minima: float = 0.75,
    telefone: Optional[str] = None
) -> Optional[Dict[str, Any]]:
    """
    Executa busca no Google Places API (New) com Text Search e FieldMask restrito.
    Aceita o resultado apenas se:
      1. O telefone do Google bater com o telefone do Censo (sinal forte), OU
      2. Similaridade robusta do nome >= 0.75 E o endereço contiver a cidade da escola.
    """
    key = api_key or os.getenv("GOOGLE_PLACES_API_KEY")
    if not key:
        logging.warning("GOOGLE_PLACES_API_KEY não configurada. Busca no Google Places ignorada.")
        return None

    partes_query = [expandir_nome_inep(nome)]
    if bairro:
        partes_query.append(bairro)
    partes_query.extend([cidade, uf])
    query = " ".join([p.strip() for p in partes_query if p and p.strip()])

    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": FIELD_MASK
    }
    payload = {
        "textQuery": query,
        "languageCode": "pt-BR",
        "regionCode": "BR",
        "maxResultCount": 5
    }

    try:
        res = requests.post(PLACES_API_ENDPOINT, headers=headers, json=payload, timeout=15)
        if res.status_code != 200:
            logging.warning(f"Google Places API retornou erro ({res.status_code}): {res.text[:200]}")
            return None

        data = res.json()
        places = data.get("places", [])
        if not places:
            logging.info(f"Nenhum local retornado no Google Places para a busca: '{query}'")
            return None

        # Avalia os candidatos retornados
        norm_cidade_alvo = normalizar_texto(cidade)

        for place in places:
            display_name = place.get("displayName", {}).get("text", "")
            formatted_address = place.get("formattedAddress", "")

            norm_addr = normalizar_texto(formatted_address)

            # 1. Similaridade robusta do nome (expansão INEP + tokens distintivos)
            sim = avaliar_candidato(nome, cidade, display_name)
            # 2. Checa se o endereço contém a cidade (Brasília aceita qualquer endereço no DF)
            cidade_no_endereco = (norm_cidade_alvo in norm_addr) or (
                uf.upper() == "DF" and (" df" in f" {norm_addr}" or "distrito federal" in norm_addr)
            )
            # 3. Telefone igual ao do Censo é evidência forte de que é a mesma escola
            tel_bate = telefones_batem(telefone, place.get("nationalPhoneNumber"))

            if tel_bate or (sim >= similaridade_minima and cidade_no_endereco):
                website_uri = place.get("websiteUri")
                dominio = extrair_dominio(website_uri) if website_uri else None

                return {
                    "google_place_id": place.get("id"),
                    "displayName": display_name,
                    "formattedAddress": formatted_address,
                    "site": website_uri,
                    "dominio": dominio,
                    "google_rating": place.get("rating"),
                    "google_avaliacoes": place.get("userRatingCount"),
                    "telefone": place.get("nationalPhoneNumber"),
                    "business_status": place.get("businessStatus"),
                    "similaridade": sim
                }
            else:
                logging.info(
                    f"Candidato Places rejeitado para '{nome}': '{display_name}' "
                    f"(Similaridade: {sim:.2f}, Cidade bateu: {cidade_no_endereco}, Telefone bateu: {tel_bate})"
                )

    except Exception as ex:
        logging.error(f"Erro ao consultar Google Places para '{query}': {ex}")

    return None


def gerar_chave_dedup_places(nome: str, cidade: str, uf: str) -> str:
    """Espelha a expressão chave_dedup do Postgres sem acentos/pontuação."""
    n = re.sub(r"[^a-zA-Z0-9]", "", normalizar_texto(nome))
    c = re.sub(r"[^a-zA-Z0-9]", "", normalizar_texto(cidade))
    u = str(uf or "").lower().strip()
    return f"{n}_{c}_{u}"


def carregar_destinos_cursinhos(regioes_path: Optional[Path] = None) -> List[Dict[str, str]]:
    """
    Constrói lista intercalada por UF (capitais primeiro, depois polos >100k hab)
    a partir de scripts/config/regioes.json para cobertura nacional imediata.
    """
    path = regioes_path or REGIOES_CONFIG_PATH
    with open(path, "r", encoding="utf-8") as f:
        regioes = json.load(f)

    por_uf: List[Tuple[str, List[str]]] = []
    max_len = 0
    for item in regioes:
        uf = str(item.get("uf") or "").upper().strip()
        if not uf:
            continue
        cidades = item.get("cidades_cursinhos") or item.get("municipios") or []
        cidades_limpas = [str(c).strip() for c in cidades if str(c).strip()]
        if cidades_limpas:
            por_uf.append((uf, cidades_limpas))
            if len(cidades_limpas) > max_len:
                max_len = len(cidades_limpas)

    destinos: List[Dict[str, str]] = []
    vistos = set()
    for idx in range(max_len):
        for uf, cidades in por_uf:
            if idx < len(cidades):
                cidade = cidades[idx]
                chave = (normalizar_texto(cidade), uf)
                if chave not in vistos:
                    vistos.add(chave)
                    destinos.append({"cidade": cidade, "uf": uf})
    return destinos


def avancar_indice_cursor(
    indice_cidade: int,
    indice_termo: int,
    total_cidades: int,
    total_termos: int,
) -> Tuple[int, int]:
    """Avança para a próxima cidade do rodízio e gira o termo ao completar a volta."""
    if total_cidades <= 0 or total_termos <= 0:
        return 0, 0
    prox_cidade = (indice_cidade + 1) % total_cidades
    prox_termo = indice_termo if prox_cidade != 0 else (indice_termo + 1) % total_termos
    return prox_cidade, prox_termo


def extrair_cidade_uf_endereco(
    formatted_address: str,
    cidade_fallback: str,
    uf_fallback: str,
) -> Tuple[str, str]:
    """Extrai cidade e UF de formattedAddress do Places quando possível."""
    if not formatted_address:
        return cidade_fallback, uf_fallback.upper().strip()
    m = re.search(r",\s*([^,\-]+?)\s*-\s*([A-Z]{2})\b", formatted_address)
    if m:
        cidade_parsed = m.group(1).strip()
        uf_parsed = m.group(2).upper().strip()
        if cidade_parsed and len(uf_parsed) == 2:
            return cidade_parsed, uf_parsed
    return cidade_fallback, uf_fallback.upper().strip()


def obter_cursor_places(
    url: str,
    key: str,
    chave: str = CURSOR_CURSINHOS_CHAVE,
) -> Dict[str, Any]:
    """Carrega o estado atual do cursor persistente em public.prospeccao_cursor."""
    endpoint = f"{url}/rest/v1/prospeccao_cursor?chave=eq.{chave}&select=*"
    headers = {"apikey": key, "Authorization": f"Bearer {key}", "Accept": "application/json"}
    try:
        resp = requests.get(endpoint, headers=headers, timeout=10)
        if resp.status_code == 200 and resp.json():
            row = resp.json()[0]
            return {
                "chave": chave,
                "cidade": row.get("cidade"),
                "uf": row.get("uf"),
                "termo": row.get("termo"),
                "indice_cidade": int(row.get("indice_cidade") or 0),
                "indice_termo": int(row.get("indice_termo") or 0),
                "paginas_consultadas": int(row.get("paginas_consultadas") or 0),
                "total_descobertos": int(row.get("total_descobertos") or 0),
                "detalhes": row.get("detalhes") or {},
            }
    except Exception as ex:
        logging.warning(f"Erro ao carregar cursor Places ({chave}): {ex}")

    return {
        "chave": chave,
        "cidade": None,
        "uf": None,
        "termo": None,
        "indice_cidade": 0,
        "indice_termo": 0,
        "paginas_consultadas": 0,
        "total_descobertos": 0,
        "detalhes": {},
    }


def salvar_cursor_places(
    url: str,
    key: str,
    cursor_data: Dict[str, Any],
    chave: str = CURSOR_CURSINHOS_CHAVE,
) -> bool:
    """Persiste o cursor de buscas do Google Places no Supabase."""
    endpoint = f"{url}/rest/v1/prospeccao_cursor?on_conflict=chave"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    payload = {
        "chave": chave,
        "cidade": cursor_data.get("cidade"),
        "uf": cursor_data.get("uf"),
        "termo": cursor_data.get("termo"),
        "indice_cidade": int(cursor_data.get("indice_cidade") or 0),
        "indice_termo": int(cursor_data.get("indice_termo") or 0),
        "paginas_consultadas": int(cursor_data.get("paginas_consultadas") or 0),
        "total_descobertos": int(cursor_data.get("total_descobertos") or 0),
        "detalhes": cursor_data.get("detalhes") or {},
        "atualizado_em": datetime.now(timezone.utc).isoformat(),
    }
    try:
        resp = requests.post(endpoint, headers=headers, json=[payload], timeout=10)
        if resp.status_code not in (200, 201, 204):
            logging.warning(f"Erro ao salvar cursor Places ({resp.status_code}): {resp.text[:200]}")
            return False
        return True
    except Exception as ex:
        logging.warning(f"Exceção ao salvar cursor Places: {ex}")
        return False


def buscar_cursinhos_places(
    cidade: str,
    uf: str,
    termo: str,
    api_key: Optional[str] = None,
    max_results: int = 10,
) -> List[Dict[str, Any]]:
    """Executa Text Search no Google Places para um termo de cursinho em uma cidade/UF."""
    key = api_key or os.getenv("GOOGLE_PLACES_API_KEY")
    if not key:
        logging.warning("GOOGLE_PLACES_API_KEY não configurada. Captação de cursinhos ignorada.")
        return []

    query = f"{termo} em {cidade} - {uf}"
    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": FIELD_MASK,
    }
    payload = {
        "textQuery": query,
        "languageCode": "pt-BR",
        "regionCode": "BR",
        "maxResultCount": max(1, min(int(max_results), 20)),
    }

    try:
        res = requests.post(PLACES_API_ENDPOINT, headers=headers, json=payload, timeout=15)
        if res.status_code != 200:
            logging.warning(f"Google Places API erro ({res.status_code}) em '{query}': {res.text[:200]}")
            return []

        resultados = []
        for place in res.json().get("places", []):
            business_status = place.get("businessStatus")
            if business_status in ("CLOSED_PERMANENTLY", "CLOSED_TEMPORARILY"):
                continue

            display_name = (place.get("displayName") or {}).get("text", "").strip()
            if not display_name:
                continue
            nome_norm = normalizar_texto(display_name)
            if any(termo_exc in nome_norm for termo_exc in CURSINHOS_POPULARES_EXCLUIR):
                continue

            formatted_address = place.get("formattedAddress", "")
            website_uri = place.get("websiteUri")
            cidade_res, uf_res = extrair_cidade_uf_endereco(formatted_address, cidade, uf)
            resultados.append({
                "google_place_id": place.get("id"),
                "displayName": display_name,
                "formattedAddress": formatted_address,
                "cidade": cidade_res,
                "uf": uf_res,
                "site": website_uri,
                "dominio": extrair_dominio(website_uri) if website_uri else None,
                "telefone": place.get("nationalPhoneNumber"),
                "google_rating": place.get("rating"),
                "google_avaliacoes": place.get("userRatingCount"),
                "business_status": business_status,
            })
        return resultados
    except Exception as ex:
        logging.error(f"Erro ao buscar cursinhos no Google Places ('{query}'): {ex}")
        return []


def _consultar_duplicatas_supabase(
    url: str,
    key: str,
    place_ids: List[str],
    chaves_dedup: List[str],
) -> Tuple[set, set]:
    """Consulta no Supabase quais google_place_id ou chave_dedup já existem em escolas."""
    existentes_place = set()
    existentes_chave = set()
    headers = {"apikey": key, "Authorization": f"Bearer {key}", "Accept": "application/json"}

    def _quote(vals: List[str]) -> str:
        safe = [v.replace('"', "") for v in vals if v]
        return ",".join(f'"{v}"' for v in safe)

    try:
        if place_ids:
            resp = requests.get(
                f"{url}/rest/v1/escolas?select=google_place_id&google_place_id=in.({_quote(place_ids)})",
                headers=headers,
                timeout=12,
            )
            if resp.status_code == 200:
                for row in resp.json():
                    if row.get("google_place_id"):
                        existentes_place.add(row["google_place_id"])
        if chaves_dedup:
            resp_c = requests.get(
                f"{url}/rest/v1/escolas?select=chave_dedup&chave_dedup=in.({_quote(chaves_dedup)})",
                headers=headers,
                timeout=12,
            )
            if resp_c.status_code == 200:
                for row in resp_c.json():
                    if row.get("chave_dedup"):
                        existentes_chave.add(row["chave_dedup"])
    except Exception as ex:
        logging.warning(f"Erro ao verificar duplicatas de cursinhos no Supabase: {ex}")

    return existentes_place, existentes_chave


def captar_lote_cursinhos(
    limite: int = 12,
    max_buscas_places: int = 3,
    dry_run: bool = False,
    api_key: Optional[str] = None,
    url: Optional[str] = None,
    key: Optional[str] = None,
    regioes_path: Optional[Path] = None,
    execucao_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Executa rodízio persistente no Google Places para descobrir cursinhos pré-vestibular/ENEM
    sem repetir buscas já realizadas e gravando em escolas com tipo_icp='cursinho'.
    """
    from scripts.lib.supabase_client import get_supabase_credentials, upsert

    places_key = api_key or os.getenv("GOOGLE_PLACES_API_KEY")
    if not places_key:
        logging.warning("GOOGLE_PLACES_API_KEY ausente; captação de cursinhos pulada.")
        return {"buscas_places": 0, "descobertos": 0, "inseridos": 0, "custo_usd": 0.0, "destinos_consultados": []}

    sb_url, sb_key = (url, key) if (url and key) else get_supabase_credentials()
    destinos = carregar_destinos_cursinhos(regioes_path)
    if not destinos:
        return {"buscas_places": 0, "descobertos": 0, "inseridos": 0, "custo_usd": 0.0, "destinos_consultados": []}

    cursor = obter_cursor_places(sb_url, sb_key)
    idx_cidade = int(cursor.get("indice_cidade") or 0) % len(destinos)
    idx_termo = int(cursor.get("indice_termo") or 0) % len(TERMOS_BUSCA_CURSINHOS)
    paginas_total = int(cursor.get("paginas_consultadas") or 0)
    descobertos_total = int(cursor.get("total_descobertos") or 0)

    novos_cursinhos: List[Dict[str, Any]] = []
    place_ids_run = set()
    chaves_run = set()
    destinos_consultados: List[str] = []
    buscas_realizadas = 0
    custo_acumulado = 0.0

    while buscas_realizadas < max_buscas_places and len(novos_cursinhos) < limite:
        alvo = destinos[idx_cidade]
        cidade = alvo["cidade"]
        uf = alvo["uf"]
        termo = TERMOS_BUSCA_CURSINHOS[idx_termo]
        destinos_consultados.append(f"{cidade}/{uf}:{termo}")

        candidatos = buscar_cursinhos_places(
            cidade=cidade,
            uf=uf,
            termo=termo,
            api_key=places_key,
            max_results=10,
        )
        buscas_realizadas += 1
        custo_acumulado += CUSTO_PLACES_TEXT_SEARCH_USD
        paginas_total += 1

        if candidatos:
            pids = [c["google_place_id"] for c in candidatos if c.get("google_place_id")]
            cdedups = [gerar_chave_dedup_places(c["displayName"], c["cidade"], c["uf"]) for c in candidatos]
            ex_places, ex_chaves = _consultar_duplicatas_supabase(sb_url, sb_key, pids, cdedups)

            for cand in candidatos:
                if len(novos_cursinhos) >= limite:
                    break
                pid = cand.get("google_place_id")
                chave_dedup = gerar_chave_dedup_places(cand["displayName"], cand["cidade"], cand["uf"])
                if (pid and (pid in ex_places or pid in place_ids_run)) or (
                    chave_dedup in ex_chaves or chave_dedup in chaves_run
                ):
                    continue

                if pid:
                    place_ids_run.add(pid)
                chaves_run.add(chave_dedup)

                bstatus = cand.get("business_status")
                nome_norm = normalizar_texto(cand["displayName"])
                oferece_em = ("colegio" in nome_norm) or ("ensino medio" in nome_norm)

                novos_cursinhos.append({
                    "nome": cand["displayName"],
                    "cidade": cand["cidade"],
                    "uf": cand["uf"],
                    "endereco": cand.get("formattedAddress"),
                    "site": cand.get("site"),
                    "dominio": cand.get("dominio"),
                    "telefone": cand.get("telefone"),
                    "oferece_ensino_medio": oferece_em,
                    "tipo_icp": "cursinho",
                    "google_place_id": pid,
                    "google_rating": cand.get("google_rating"),
                    "google_avaliacoes": cand.get("google_avaliacoes"),
                    "situacao_cadastral": "ATIVA",
                    "status_qualificacao": "enriquecido",
                    "fonte": "google_places_cursinho",
                    "score_detalhes": {
                        "places": {
                            "business_status": bstatus or "OPERATIONAL",
                            "ativo": True,
                            "termo_busca": termo,
                            "cidade_busca": cidade,
                            "uf_busca": uf,
                        }
                    },
                })

        idx_cidade, idx_termo = avancar_indice_cursor(
            idx_cidade, idx_termo, len(destinos), len(TERMOS_BUSCA_CURSINHOS)
        )

    inseridos = 0
    if novos_cursinhos and not dry_run:
        stats_upsert = upsert("escolas", novos_cursinhos, on_conflict="chave_dedup")
        inseridos = stats_upsert.get("inseridos", 0)
    elif dry_run:
        inseridos = len(novos_cursinhos)

    if not dry_run and buscas_realizadas > 0:
        prox_alvo = destinos[idx_cidade]
        salvar_cursor_places(
            sb_url,
            sb_key,
            {
                "cidade": prox_alvo["cidade"],
                "uf": prox_alvo["uf"],
                "termo": TERMOS_BUSCA_CURSINHOS[idx_termo],
                "indice_cidade": idx_cidade,
                "indice_termo": idx_termo,
                "paginas_consultadas": paginas_total,
                "total_descobertos": descobertos_total + len(novos_cursinhos),
                "detalhes": {"ultimas_buscas": destinos_consultados},
            },
        )

    logging.info(
        f"[Cursinhos Places] Buscas: {buscas_realizadas} | Novos descobertos: {len(novos_cursinhos)} | "
        f"Próx cursor: {destinos[idx_cidade]['cidade']}/{destinos[idx_cidade]['uf']} ({TERMOS_BUSCA_CURSINHOS[idx_termo]})"
    )

    return {
        "buscas_places": buscas_realizadas,
        "descobertos": len(novos_cursinhos),
        "inseridos": inseridos,
        "custo_usd": round(custo_acumulado, 4),
        "destinos_consultados": destinos_consultados,
        "cursinhos": novos_cursinhos,
    }
