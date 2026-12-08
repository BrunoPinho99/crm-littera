"""
Módulo de integração com a Google Places API (New) — Text Search.
Busca o site oficial, telefone, Place ID, nota e avaliações de escolas particulares.
"""

import os
import re
import logging
import unicodedata
from urllib.parse import urlparse
from typing import Dict, Any, Optional
import requests
from rapidfuzz import fuzz

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

PLACES_API_ENDPOINT = "https://places.googleapis.com/v1/places:searchText"
FIELD_MASK = (
    "places.id,places.displayName,places.formattedAddress,"
    "places.websiteUri,places.nationalPhoneNumber,places.rating,places.userRatingCount"
)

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
