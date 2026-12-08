"""
Módulo de rastreamento e extração de conteúdo de websites de escolas (Crawler Respeitoso).
Atende aos requisitos:
- Respeito ao robots.txt
- User-Agent identificado com e-mail de contato
- Rate limit de 1 req/s por domínio
- Timeout de 15s e máximo de 8 páginas internas relevantes por escola
- Extração de texto limpo, telefones, links mailto:, redes sociais e e-mails (inclusive [arroba])
- Cache local em .cache/sites (30 dias)
"""

import os
import re
import time
import json
import hashlib
import logging
import unicodedata
from urllib.parse import urlparse, urljoin
from urllib.robotparser import RobotFileParser
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import List, Dict, Any, Optional, Set
import requests
from bs4 import BeautifulSoup

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
CACHE_DIR = ROOT_DIR / ".cache" / "sites"

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

_domain_last_request: Dict[str, float] = {}
_robots_cache: Dict[str, RobotFileParser] = {}
_robots_blocked_all: Set[str] = set()

PALAVRAS_CHAVE_PAGINAS = [
    "equipe",
    "direcao",
    "diretoria",
    "coordenacao",
    "gestao",
    "quem somos",
    "sobre",
    "institucional",
    "nossa escola",
    "contato",
    "fale conosco",
    "ensino medio",
    "corpo docente",
    "administracao",
    "pedagogic",
]

CAMINHOS_COMUNS_ESCOLAS = [
    "/contato",
    "/fale-conosco",
    "/equipe",
    "/quem-somos",
]

DOMINIOS_SOCIAIS = (
    "instagram.com",
    "facebook.com",
    "fb.com",
    "youtube.com",
    "youtu.be",
    "tiktok.com",
    "linkedin.com",
    "twitter.com",
    "x.com",
    "linktr.ee",
)

def normalizar_texto_ascii(texto: Any) -> str:
    """Remove acentuação e converte para minúsculas."""
    if not texto:
        return ""
    nfkd = unicodedata.normalize("NFKD", str(texto))
    ascii_str = "".join(c for c in nfkd if not unicodedata.combining(c)).lower().strip()
    return re.sub(r"[^a-z0-9\s]", " ", ascii_str)

def get_user_agent() -> str:
    contato = os.getenv("LITTERA_CONTATO", "contato@littera.com.br")
    return f"LitteraBot/1.0 (+contato: {contato})"

def wait_domain_rate_limit(domain: str, min_interval: float = 1.0):
    """Garante intervalo de no mínimo 1 segundo por domínio."""
    agora = time.time()
    ultimo = _domain_last_request.get(domain, 0.0)
    espera = min_interval - (agora - ultimo)
    if espera > 0:
        time.sleep(espera)
    _domain_last_request[domain] = time.time()

def dominio_base(netloc: str) -> str:
    n = (netloc or "").split(":")[0].lower().strip()
    return n[4:] if n.startswith("www.") else n


def eh_url_rede_social(url: str) -> bool:
    dom = dominio_base(urlparse(url or "").netloc)
    return any(dom == d or dom.endswith(f".{d}") for d in DOMINIOS_SOCIAIS)


def checar_robots_txt(url: str, user_agent: str) -> bool:
    """
    Verifica se a URL é permitida pelo robots.txt do domínio (com cache por host).
    Retorna True se permitido (ou se robots.txt não existir / der erro), False se bloqueado.
    """
    try:
        parsed = urlparse(url)
        host = parsed.netloc.lower()
        if host in _robots_blocked_all:
            return False

        if host not in _robots_cache:
            robots_url = f"{parsed.scheme}://{host}/robots.txt"
            rp = RobotFileParser()
            rp.set_url(robots_url)
            res = requests.get(robots_url, headers={"User-Agent": user_agent}, timeout=8)
            if res.status_code == 200:
                rp.parse(res.text.splitlines())
                _robots_cache[host] = rp
            elif res.status_code in (401, 403):
                _robots_blocked_all.add(host)
                return False
            else:
                rp.parse([])
                _robots_cache[host] = rp

        return _robots_cache[host].can_fetch(user_agent, url)
    except Exception as ex:
        logging.debug(f"Não foi possível checar robots.txt para {url}: {ex}. Permitindo por padrão.")
        return True

def get_cache_path(url: str) -> Path:
    """Retorna caminho no disco para o cache da URL (.cache/sites/<hash>.json)."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    url_hash = hashlib.sha256(url.strip().lower().encode("utf-8")).hexdigest()
    return CACHE_DIR / f"{url_hash}.json"

def ler_cache(url: str) -> Optional[Dict[str, Any]]:
    """Lê página do cache local se tiver menos de 30 dias."""
    path = get_cache_path(url)
    if not path.exists():
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        fetched_at_str = data.get("fetched_at")
        if fetched_at_str:
            dt = datetime.fromisoformat(fetched_at_str.replace("Z", "+00:00"))
            if datetime.now(timezone.utc) - dt < timedelta(days=30):
                return data
    except Exception as ex:
        logging.warning(f"Erro ao ler cache local do crawler para {url}: {ex}")
    return None

def salvar_cache(url: str, payload: Dict[str, Any]):
    """Grava página no cache local (.cache/sites/)."""
    path = get_cache_path(url)
    try:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
    except Exception as ex:
        logging.warning(f"Erro ao salvar cache local do crawler para {url}: {ex}")

def extrair_emails(html: str, soup: BeautifulSoup) -> List[str]:
    """
    Extrai e-mails de links mailto: e do texto HTML, incluindo variações:
    - user@domain.com
    - user [arroba] domain.com
    - user @ domain.com
    """
    emails_encontrados: Set[str] = set()

    # 1. Links mailto:
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if href.lower().startswith("mailto:"):
            email_part = href[7:].split("?")[0].strip().lower()
            if email_part and "@" in email_part:
                emails_encontrados.add(email_part)

    text = soup.get_text(separator=" ")

    # 2. Padrão padrão
    padrao_padrao = re.findall(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", text)
    for e in padrao_padrao:
        emails_encontrados.add(e.lower().strip())

    # 3. Padrão com [arroba], (arroba), [at], (at)
    padrao_ofuscado = re.findall(
        r"([a-zA-Z0-9._%+-]+)\s*(?:\[arroba\]|\(arroba\)|\[at\]|\(at\))\s*([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})",
        text,
        re.IGNORECASE
    )
    for u, d in padrao_ofuscado:
        emails_encontrados.add(f"{u.lower().strip()}@{d.lower().strip()}")

    # 4. Padrão com espaços ao redor do @: 'nome @ dominio.com.br'
    padrao_espacado = re.findall(
        r"([a-zA-Z0-9._%+-]+)\s*@\s*([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})",
        text
    )
    for u, d in padrao_espacado:
        emails_encontrados.add(f"{u.lower().strip()}@{d.lower().strip()}")

    # Filtra falsos positivos óbvios de extensões de imagem etc.
    validos = []
    for em in emails_encontrados:
        em_clean = em.strip(".,;:()[]{}<>\"'")
        if not re.search(r"\.(png|jpg|jpeg|gif|webp|svg|css|js)$", em_clean, re.IGNORECASE):
            validos.append(em_clean)

    return sorted(list(set(validos)))

def extrair_telefones(text: str) -> List[str]:
    """Extrai números de telefone no formato brasileiro com DDD."""
    padrao = re.findall(r"(?:\(?0?([1-9]{2})\)?\s*)?(?:(9\s*\d{4})|(\d{4}))[-\s.]?(\d{4})", text)
    tels = set()
    for match in padrao:
        ddd, p1_9, p1_8, p2 = match
        p1 = p1_9 or p1_8
        if p1 and p2:
            num = f"{p1}{p2}".replace(" ", "").replace("-", "")
            if ddd:
                if len(num) == 8:
                    tels.add(f"({ddd}) {num[:4]}-{num[4:]}")
                elif len(num) == 9:
                    tels.add(f"({ddd}) {num[:5]}-{num[5:]}")
    return sorted(list(tels))

INSTAGRAM_PATHS_IGNORADOS = {
    "p",
    "reel",
    "reels",
    "explore",
    "stories",
    "tv",
    "accounts",
    "direct",
    "share",
    "sharer",
    "about",
    "legal",
    "developer",
    "directory",
    "tags",
    "locations",
}


def extrair_handle_instagram(url: str) -> Optional[str]:
    """
    Extrai e normaliza o @handle de uma URL do Instagram, ignorando links
    genéricos como /p/, /reel/, /explore/, /stories/ etc.
    """
    if not url or "instagram.com" not in url.lower():
        return None
    try:
        parsed = urlparse(url.strip())
        netloc = parsed.netloc.lower()
        if "instagram.com" not in netloc:
            return None
        segmentos = [s for s in parsed.path.split("/") if s.strip()]
        if not segmentos:
            return None
        primeiro = segmentos[0].strip().lstrip("@").lower()
        if primeiro in INSTAGRAM_PATHS_IGNORADOS:
            return None
        if not re.match(r"^[a-z0-9._]{1,30}$", primeiro):
            return None
        return primeiro
    except Exception:
        return None


def extrair_links_sociais(soup: BeautifulSoup) -> Dict[str, List[str]]:
    """Extrai links de perfis no LinkedIn, Instagram e WhatsApp."""
    linkedin = set()
    instagram = set()
    whatsapp = set()

    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        href_lower = href.lower()
        if "linkedin.com/in/" in href_lower or "linkedin.com/company/" in href_lower:
            linkedin.add(href.split("?")[0])
        elif "instagram.com/" in href_lower:
            handle = extrair_handle_instagram(href)
            if handle:
                instagram.add(f"https://instagram.com/{handle}")
        elif "wa.me/" in href_lower or "api.whatsapp.com/send" in href_lower:
            m = re.search(r"(?:wa\.me/|phone=)\+?(\d{10,15})", href_lower)
            if m:
                whatsapp.add(m.group(1))

    return {
        "linkedin": sorted(list(linkedin)),
        "instagram": sorted(list(instagram)),
        "whatsapp": sorted(list(whatsapp)),
    }


def processar_pagina(html: str, url: str) -> Dict[str, Any]:
    """Limpa a página e extrai o texto principal e metadados (preservando contatos de header/footer)."""
    soup = BeautifulSoup(html, "html.parser")

    # Extrai redes sociais, e-mails e telefones ANTES de remover header/footer/nav
    sociais = extrair_links_sociais(soup)
    emails = extrair_emails(html, soup)

    # Captura texto resumido de footer/header para preservar contatos institucionais no clean_text
    blocos_contato = []
    for bloco in soup.find_all(["footer", "header"]):
        txt = bloco.get_text(separator=" ", strip=True)
        if txt and len(txt) < 1200:
            blocos_contato.append(txt)

    # Remove elementos não textuais e repetitivos
    for tag in soup(["script", "style", "noscript", "svg", "iframe", "nav", "footer", "header"]):
        tag.decompose()

    corpo_text = soup.get_text(separator="\n", strip=True)
    texto_completo = corpo_text
    if blocos_contato:
        texto_completo = f"{corpo_text}\n\n[RODAPE/CONTATO]\n" + "\n".join(dict.fromkeys(blocos_contato))[:1500]

    telefones = extrair_telefones(texto_completo)

    return {
        "url": url,
        "clean_text": texto_completo,
        "emails": emails,
        "telefones": telefones,
        "linkedin_links": sociais["linkedin"],
        "instagram_links": sociais["instagram"],
        "whatsapp_links": sociais["whatsapp"],
    }

def link_eh_relevante(texto: str, href: str) -> bool:
    """Verifica se o texto do link ou URL possui palavras-chave de decisores e sobre."""
    texto_norm = normalizar_texto_ascii(texto)
    href_norm = normalizar_texto_ascii(href)

    for kw in PALAVRAS_CHAVE_PAGINAS:
        if kw in texto_norm or kw in href_norm:
            return True
    return False

def crawl_escola_site(site_url: str, max_paginas: int = 8) -> List[Dict[str, Any]]:
    """
    Rastreia o site da escola começando pela página inicial e seguindo até
    max_paginas internas que casem com palavras-chave de decisores.
    """
    if not site_url or not site_url.strip():
        return []

    parsed_root = urlparse(site_url.strip())
    if not parsed_root.scheme:
        site_url = f"https://{site_url.strip()}"
        parsed_root = urlparse(site_url)

    if eh_url_rede_social(site_url):
        logging.info(f"URL é rede social, pulando crawl HTML: {site_url}")
        return []

    root_domain = dominio_base(parsed_root.netloc)
    user_agent = get_user_agent()

    # 1. Verifica robots.txt da raiz
    if not checar_robots_txt(site_url, user_agent):
        logging.warning(f"Rastreamento bloqueado por robots.txt: {site_url}")
        return []

    visitadas: Set[str] = set()
    fila: List[str] = [site_url]
    resultados: List[Dict[str, Any]] = []
    probes_adicionados = False

    while fila and len(resultados) < max_paginas:
        url_atual = fila.pop(0)
        norm_url = url_atual.split("#")[0].rstrip("/")
        if norm_url in visitadas:
            continue

        visitadas.add(norm_url)

        # Checa robots.txt específico para esta URL
        if not checar_robots_txt(url_atual, user_agent):
            logging.info(f"Página ignorada por robots.txt: {url_atual}")
            continue

        # Verifica cache local
        cached = ler_cache(url_atual)
        if cached and "whatsapp_links" in cached:
            logging.info(f"  [CACHE CRAWLER] {url_atual}")
            resultados.append(cached)
            soup = BeautifulSoup(cached.get("html", ""), "html.parser")
            for a in soup.find_all("a", href=True):
                href = a["href"].strip()
                full_url = urljoin(url_atual, href)
                parsed_dest = urlparse(full_url)
                if dominio_base(parsed_dest.netloc) == root_domain:
                    link_text = a.get_text()
                    if link_eh_relevante(link_text, href):
                        dest_clean = full_url.split("#")[0].rstrip("/")
                        if dest_clean not in visitadas and dest_clean not in fila:
                            fila.append(full_url)
            continue

        # Requisição HTTP respeitando rate limit de 1s
        wait_domain_rate_limit(root_domain, min_interval=1.0)
        try:
            logging.info(f"  [GET CRAWLER] {url_atual}")
            headers = {
                "User-Agent": user_agent,
                "Accept": "text/html,application/xhtml+xml",
                "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
            }
            res = requests.get(url_atual, headers=headers, timeout=8)
            if res.status_code != 200:
                logging.info(f"Status {res.status_code} ao buscar {url_atual}")
                continue

            content_type = res.headers.get("Content-Type", "")
            if "text/html" not in content_type and "application/xhtml" not in content_type:
                continue

            # Corrige charset ISO-8859-1 padrão do requests quando servidor omite charset
            if not res.encoding or res.encoding.lower() in ("iso-8859-1", "latin-1"):
                res.encoding = res.apparent_encoding or "utf-8"

            # Atualiza root_domain após redirecionamentos na home
            if len(resultados) == 0 and res.url:
                final_netloc = urlparse(res.url).netloc
                if final_netloc and not eh_url_rede_social(res.url):
                    root_domain = dominio_base(final_netloc)

            html = res.text
            parsed_data = processar_pagina(html, url_atual)
            cache_entry = {
                **parsed_data,
                "html": html,
                "status_code": res.status_code,
                "fetched_at": datetime.now(timezone.utc).isoformat()
            }
            salvar_cache(url_atual, cache_entry)
            resultados.append(cache_entry)

            # Extrai links internos relevantes da página (colocando na frente da fila antes dos probes genéricos)
            soup = BeautifulSoup(html, "html.parser")
            descobertos = []
            for a in soup.find_all("a", href=True):
                href = a["href"].strip()
                full_url = urljoin(url_atual, href)
                parsed_dest = urlparse(full_url)
                if dominio_base(parsed_dest.netloc) == root_domain:
                    link_text = a.get_text()
                    if link_eh_relevante(link_text, href):
                        dest_clean = full_url.split("#")[0].rstrip("/")
                        if dest_clean not in visitadas and dest_clean not in fila and dest_clean not in descobertos:
                            descobertos.append(full_url)
            fila = descobertos + fila
            if not probes_adicionados and len(descobertos) < 2:
                probes_adicionados = True
                origin_atual = f"{urlparse(res.url or url_atual).scheme}://{urlparse(res.url or url_atual).netloc}"
                for caminho in CAMINHOS_COMUNS_ESCOLAS:
                    p_url = urljoin(origin_atual, caminho)
                    if p_url.rstrip("/") not in visitadas and p_url not in fila:
                        fila.append(p_url)

        except Exception as ex:
            logging.warning(f"Erro ao rastrear {url_atual}: {ex}")
            if len(resultados) == 0 and url_atual.startswith("http://"):
                https_alt = "https://" + url_atual[len("http://"):]
                if https_alt.rstrip("/") not in visitadas:
                    fila.insert(0, https_alt)

    logging.info(f"Crawler finalizado para {site_url}: {len(resultados)} páginas coletadas.")
    return resultados
