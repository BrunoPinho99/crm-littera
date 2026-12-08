"""
Módulo de rastreamento e extração de conteúdo de websites de escolas (Crawler Respeitoso).
Atende aos requisitos:
- Respeito ao robots.txt
- User-Agent identificado com e-mail de contato
- Rate limit de 1 req/s por domínio
- Timeout de 15s e máximo de 8 páginas internas relevantes por escola
- Extração robusta de texto limpo, telefones, WhatsApp (wa.me/api.whatsapp.com), Instagram, links mailto: e e-mails ([arroba])
- Priorização de rotas internas de alto valor (/equipe, /quem-somos, /sobre, /ensino-medio, /pedagogico, /proposta, /contato, /vestibular, /enem)
- Aviso para sites SPA/Wix/React vazios e fallback opcional leve via Playwright headless (custo zero)
- Cache local em .cache/sites (30 dias)
"""

import os
import re
import time
import json
import html as html_lib
import hashlib
import logging
import unicodedata
from urllib.parse import urlparse, urljoin, unquote
from urllib.robotparser import RobotFileParser
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import List, Dict, Any, Optional, Set, Tuple
import requests
from bs4 import BeautifulSoup

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
CACHE_DIR = ROOT_DIR / ".cache" / "sites"

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

_domain_last_request: Dict[str, float] = {}
_robots_cache: Dict[str, RobotFileParser] = {}
_robots_blocked_all: Set[str] = set()

# Palavras-chave ponderadas para priorização das rotas internas de maior valor para prospecção B2B
PALAVRAS_CHAVE_PESOS: Dict[str, int] = {
    "equipe": 100,
    "diretoria": 95,
    "direcao": 95,
    "coordenacao": 95,
    "gestao": 90,
    "corpo docente": 90,
    "pedagogic": 85,
    "ensino medio": 85,
    "quem somos": 80,
    "sobre": 75,
    "proposta": 75,
    "contato": 70,
    "fale conosco": 70,
    "vestibular": 65,
    "enem": 65,
    "institucional": 60,
    "nossa escola": 60,
    "administracao": 55,
}

PALAVRAS_CHAVE_PAGINAS = list(PALAVRAS_CHAVE_PESOS.keys())

CAMINHOS_COMUNS_ESCOLAS = [
    "/equipe",
    "/quem-somos",
    "/sobre",
    "/ensino-medio",
    "/pedagogico",
    "/proposta",
    "/contato",
    "/vestibular",
    "/enem",
    "/fale-conosco",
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
    Extrai e-mails de links mailto: (inclusive URL-encoded) e do texto HTML, incluindo variações:
    - user@domain.com
    - user [arroba] domain.com
    - user @ domain.com
    """
    emails_encontrados: Set[str] = set()

    # 1. Links mailto:
    for a in soup.find_all("a", href=True):
        href = unquote(a["href"]).strip()
        if href.lower().startswith("mailto:"):
            email_part = href[7:].split("?")[0].split("#")[0].strip().lower()
            if email_part and "@" in email_part:
                emails_encontrados.add(email_part)

    text = soup.get_text(separator=" ")

    # 2. Padrão padrão no texto e no HTML bruto (limpa escapes JSON como \u003e / &gt; antes da regex)
    html_limpo = html_lib.unescape(unquote(html or ""))
    html_limpo = re.sub(r"\\+u00(?:3[ce]|26|2f|22|27|20|3d)", " ", html_limpo, flags=re.IGNORECASE)
    for fonte_txt in (text, html_limpo):
        padrao_padrao = re.findall(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", fonte_txt)
        for e in padrao_padrao:
            emails_encontrados.add(e.lower().strip())

    # 3. Padrão com [arroba], (arroba), [at], (at)
    padrao_ofuscado = re.findall(
        r"([a-zA-Z0-9._%+-]+)\s*(?:\[arroba\]|\(arroba\)|\[at\]|\(at\))\s*([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})",
        text,
        re.IGNORECASE,
    )
    for u, d in padrao_ofuscado:
        emails_encontrados.add(f"{u.lower().strip()}@{d.lower().strip()}")

    # 4. Padrão com espaços ao redor do @: 'nome @ dominio.com.br'
    padrao_espacado = re.findall(
        r"([a-zA-Z0-9._%+-]+)\s*@\s*([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})",
        text,
    )
    for u, d in padrao_espacado:
        emails_encontrados.add(f"{u.lower().strip()}@{d.lower().strip()}")

    # Filtra extensões de ativos e e-mails de infraestrutura/trackers comuns
    validos = []
    dominios_ruido = ("sentry.io", "wixpress.com", "example.com", "yourdomain.com", "domain.com")
    for em in emails_encontrados:
        em_clean = em.strip(".,;:()[]{}<>\"'")
        em_clean = re.sub(r"^u00(?:3[ce]|26|20)", "", em_clean)
        if re.search(r"\.(png|jpg|jpeg|gif|webp|svg|css|js|woff|woff2|pdf)$", em_clean, re.IGNORECASE):
            continue
        if any(em_clean.endswith(f"@{d}") or f".{d}" in em_clean for d in dominios_ruido):
            continue
        if "@" in em_clean and "." in em_clean.split("@", 1)[1]:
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


def _normalizar_numero_whatsapp(bruto: str) -> Optional[str]:
    """Normaliza candidato a WhatsApp mantendo apenas dígitos válidos (preferência 55+DDD+número)."""
    digitos = re.sub(r"\D", "", bruto or "")
    if not digitos:
        return None
    if len(digitos) in (10, 11):
        digitos = f"55{digitos}"
    if len(digitos) < 12 or len(digitos) > 15:
        return None
    if len(set(digitos[-8:])) == 1:
        return None
    return digitos


def _extrair_whatsapps_de_string(conteudo: str) -> List[str]:
    encontrados: Set[str] = set()
    if not conteudo:
        return []
    decodificado = unquote(conteudo)
    padroes = [
        r"(?:https?:)?//(?:wa\.me|api\.whatsapp\.com/send|web\.whatsapp\.com/send)[^\"'\s<>]*?(?:wa\.me/|phone=)([+\d()\s.-]{10,25})",
        r"whatsapp://send[^\"'\s<>]*?phone=([+\d()\s.-]{10,25})",
        r"wa\.me/([+\d()\s.-]{10,25})",
        r"(?:api|web)\.whatsapp\.com/send/?\?[^\"'\s<>]*?phone=([+\d()\s.-]{10,25})",
    ]
    for padrao in padroes:
        for m in re.findall(padrao, decodificado, re.IGNORECASE):
            norm = _normalizar_numero_whatsapp(m)
            if norm:
                encontrados.add(norm)
    return sorted(list(encontrados))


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


def extrair_links_sociais(soup: BeautifulSoup, html_bruto: str = "") -> Dict[str, List[str]]:
    """Extrai links de perfis no LinkedIn, Instagram e WhatsApp (links, rodapé e atributos)."""
    linkedin: Set[str] = set()
    instagram: Set[str] = set()
    whatsapp: Set[str] = set()

    # 1. Âncoras <a> explícitas (header, corpo, rodapé e botões flutuantes)
    for a in soup.find_all("a", href=True):
        href = unquote(a["href"]).strip()
        href_lower = href.lower()
        if "linkedin.com/in/" in href_lower or "linkedin.com/company/" in href_lower:
            linkedin.add(href.split("?")[0])
        elif "instagram.com/" in href_lower:
            handle = extrair_handle_instagram(href)
            if handle:
                instagram.add(f"https://instagram.com/{handle}")
        elif any(x in href_lower for x in ("wa.me/", "api.whatsapp.com/send", "web.whatsapp.com/send", "whatsapp://send")):
            for num in _extrair_whatsapps_de_string(href):
                whatsapp.add(num)

    # 2. Atributos de widgets flutuantes (onclick, data-phone, data-whatsapp, etc.)
    for tag in soup.find_all(attrs=True):
        for attr in ("onclick", "data-href", "data-url", "data-whatsapp", "data-phone", "data-number"):
            val = tag.attrs.get(attr)
            if not val:
                continue
            val_str = " ".join(val) if isinstance(val, list) else str(val)
            if attr in ("data-whatsapp", "data-phone", "data-number"):
                norm = _normalizar_numero_whatsapp(val_str)
                if norm:
                    whatsapp.add(norm)
            for num in _extrair_whatsapps_de_string(val_str):
                whatsapp.add(num)
            if "instagram.com/" in val_str.lower():
                for ig_url in re.findall(r"https?://(?:www\.)?instagram\.com/[a-zA-Z0-9._]+/?", val_str):
                    handle = extrair_handle_instagram(ig_url)
                    if handle:
                        instagram.add(f"https://instagram.com/{handle}")

    # 3. Fallback direto no HTML bruto (útil quando botões são injetados no rodapé/script)
    if html_bruto:
        for num in _extrair_whatsapps_de_string(html_bruto):
            whatsapp.add(num)
        for ig_url in re.findall(r"https?://(?:www\.)?instagram\.com/[a-zA-Z0-9._/]+", html_bruto):
            handle = extrair_handle_instagram(ig_url)
            if handle:
                instagram.add(f"https://instagram.com/{handle}")

    return {
        "linkedin": sorted(list(linkedin)),
        "instagram": sorted(list(instagram)),
        "whatsapp": sorted(list(whatsapp)),
    }


def processar_pagina(html: str, url: str) -> Dict[str, Any]:
    """Limpa a página e extrai o texto principal e metadados (preservando contatos de header/footer)."""
    soup = BeautifulSoup(html, "html.parser")

    # Extrai redes sociais, WhatsApp, e-mails e telefones ANTES de remover header/footer/nav
    sociais = extrair_links_sociais(soup, html_bruto=html)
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


def eh_html_spa_vazio(html: str, clean_text: str) -> bool:
    """Detecta se a página retornou apenas casca de SPA (Wix/React/Next) sem texto visível."""
    texto_limpo = (clean_text or "").strip()
    if len(texto_limpo) >= 220:
        return False
    html_low = (html or "").lower()
    marcadores = (
        'id="root"',
        "id='root'",
        'id="__next"',
        "id='__next'",
        "wix-warmup-data",
        "wixbisession",
        "ng-app",
        "enable javascript",
        "habilite o javascript",
        "you need to enable javascript",
    )
    return len(texto_limpo) < 120 or any(m in html_low for m in marcadores)


def fetch_html_playwright(url: str, user_agent: str, timeout_ms: int = 15000) -> Optional[str]:
    """
    Fallback leve opcional com Playwright headless (custo zero no GitHub Actions).
    Só é acionado quando Playwright está instalado e PLAYWRIGHT_FALLBACK != 'false'.
    """
    flag = os.getenv("PLAYWRIGHT_FALLBACK", "true").strip().lower()
    if flag in ("0", "false", "no", "off"):
        return None
    if not checar_robots_txt(url, user_agent):
        return None
    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except ImportError:
        logging.debug("Playwright não instalado neste ambiente; fallback JS ignorado.")
        return None

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            try:
                context = browser.new_context(user_agent=user_agent, locale="pt-BR")
                page = context.new_page()
                page.goto(url, wait_until="domcontentloaded", timeout=timeout_ms)
                try:
                    page.wait_for_load_state("networkidle", timeout=5000)
                except Exception:
                    pass
                return page.content()
            finally:
                browser.close()
    except Exception as ex:
        logging.warning(f"Falha no fallback Playwright para {url}: {ex}")
        return None


def pontuar_link_relevante(texto: str, href: str) -> int:
    """Retorna pontuação > 0 quando texto ou URL correspondem às rotas prioritárias."""
    texto_norm = normalizar_texto_ascii(texto)
    href_norm = normalizar_texto_ascii(href)
    melhor = 0
    for kw, peso in PALAVRAS_CHAVE_PESOS.items():
        if kw in texto_norm or kw in href_norm:
            if peso > melhor:
                melhor = peso
    return melhor


def link_eh_relevante(texto: str, href: str) -> bool:
    """Verifica se o texto do link ou URL possui palavras-chave de decisores e sobre."""
    return pontuar_link_relevante(texto, href) > 0


def _coletar_links_prioritarios(
    soup: BeautifulSoup,
    url_atual: str,
    root_domain: str,
    visitadas: Set[str],
    fila: List[str],
) -> List[str]:
    candidatos: List[Tuple[int, str]] = []
    urls_vistas_lote: Set[str] = set()
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        full_url = urljoin(url_atual, href)
        parsed_dest = urlparse(full_url)
        if parsed_dest.scheme not in ("http", "https"):
            continue
        if re.search(r"\.(pdf|jpe?g|png|gif|webp|svg|docx?|xlsx?|pptx?|zip|rar|mp[34])$", parsed_dest.path or "", re.IGNORECASE):
            continue
        if dominio_base(parsed_dest.netloc) != root_domain:
            continue
        peso = pontuar_link_relevante(a.get_text(), href)
        if peso <= 0:
            continue
        dest_clean = full_url.split("#")[0].rstrip("/")
        if (
            dest_clean not in visitadas
            and dest_clean not in [u.split("#")[0].rstrip("/") for u in fila]
            and dest_clean not in urls_vistas_lote
        ):
            urls_vistas_lote.add(dest_clean)
            candidatos.append((peso, full_url))

    candidatos.sort(key=lambda item: item[0], reverse=True)
    return [u for _, u in candidatos]


def crawl_escola_site_detalhado(site_url: str, max_paginas: int = 8) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Rastreia o site da escola começando pela página inicial e seguindo até
    max_paginas internas de alto valor, retornando (paginas, meta_crawl).
    """
    meta: Dict[str, Any] = {
        "status": "sem_site",
        "erro": None,
        "usou_playwright": False,
        "tentativas_http": 0,
        "spa_vazio_detectado": False,
    }

    if not site_url or not site_url.strip():
        return [], meta

    parsed_root = urlparse(site_url.strip())
    if not parsed_root.scheme:
        site_url = f"https://{site_url.strip()}"
        parsed_root = urlparse(site_url)

    if eh_url_rede_social(site_url):
        logging.info(f"URL é rede social, pulando crawl HTML: {site_url}")
        meta["status"] = "rede_social"
        return [], meta

    root_domain = dominio_base(parsed_root.netloc)
    user_agent = get_user_agent()

    # 1. Verifica robots.txt da raiz
    if not checar_robots_txt(site_url, user_agent):
        logging.warning(f"Rastreamento bloqueado por robots.txt: {site_url}")
        meta["status"] = "bloqueado_robots"
        meta["erro"] = "Bloqueado por robots.txt"
        return [], meta

    visitadas: Set[str] = set()
    fila: List[str] = [site_url]
    resultados: List[Dict[str, Any]] = []
    probes_adicionados = False
    ultimo_erro_rede: Optional[str] = None
    http_ok = False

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

        # Verifica cache local (reprocessa HTML em memória com as regras atuais sem refazer GET)
        cached = ler_cache(url_atual)
        if cached and "whatsapp_links" in cached:
            logging.info(f"  [CACHE CRAWLER] {url_atual}")
            http_ok = True
            html_cache = cached.get("html", "")
            if html_cache:
                pagina_atualizada = processar_pagina(html_cache, cached.get("url") or url_atual)
                cached_limpo = {**cached, **pagina_atualizada}
            else:
                cached_limpo = cached
            resultados.append(cached_limpo)
            soup = BeautifulSoup(html_cache, "html.parser")
            descobertos = _coletar_links_prioritarios(soup, url_atual, root_domain, visitadas, fila)
            fila = descobertos + fila
            if not probes_adicionados and len(descobertos) < 3:
                probes_adicionados = True
                parsed_c = urlparse(url_atual)
                origin_c = f"{parsed_c.scheme}://{parsed_c.netloc}"
                for caminho in CAMINHOS_COMUNS_ESCOLAS:
                    p_url = urljoin(origin_c, caminho)
                    if p_url.rstrip("/") not in visitadas and p_url not in fila:
                        fila.append(p_url)
            continue

        # Requisição HTTP respeitando rate limit de 1s
        wait_domain_rate_limit(root_domain, min_interval=1.0)
        meta["tentativas_http"] += 1
        try:
            logging.info(f"  [GET CRAWLER] {url_atual}")
            headers = {
                "User-Agent": user_agent,
                "Accept": "text/html,application/xhtml+xml",
                "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
            }
            res = requests.get(url_atual, headers=headers, timeout=15)
            if res.status_code != 200:
                logging.info(f"Status {res.status_code} ao buscar {url_atual}")
                if len(resultados) == 0 and res.status_code >= 500:
                    ultimo_erro_rede = f"HTTP {res.status_code} em {url_atual}"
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

            # Fallback SPA/Wix/React: avisa e tenta Playwright headless quando disponível
            if eh_html_spa_vazio(html, parsed_data.get("clean_text", "")):
                meta["spa_vazio_detectado"] = True
                logging.warning(
                    f"  [SPA DETECTADO] HTML inicial praticamente vazio em {url_atual} "
                    f"({len(parsed_data.get('clean_text', ''))} chars). Tentando fallback JS se disponível..."
                )
                html_js = fetch_html_playwright(res.url or url_atual, user_agent)
                if html_js:
                    parsed_js = processar_pagina(html_js, url_atual)
                    if len(parsed_js.get("clean_text", "")) > len(parsed_data.get("clean_text", "")):
                        html = html_js
                        parsed_data = parsed_js
                        meta["usou_playwright"] = True

            http_ok = True
            cache_entry = {
                **parsed_data,
                "html": html,
                "status_code": res.status_code,
                "fetched_at": datetime.now(timezone.utc).isoformat()
            }
            salvar_cache(url_atual, cache_entry)
            resultados.append(cache_entry)

            # Extrai links internos relevantes ordenados por prioridade
            soup = BeautifulSoup(html, "html.parser")
            descobertos = _coletar_links_prioritarios(soup, url_atual, root_domain, visitadas, fila)
            fila = descobertos + fila
            if not probes_adicionados and len(descobertos) < 3:
                probes_adicionados = True
                origin_atual = f"{urlparse(res.url or url_atual).scheme}://{urlparse(res.url or url_atual).netloc}"
                for caminho in CAMINHOS_COMUNS_ESCOLAS:
                    p_url = urljoin(origin_atual, caminho)
                    if p_url.rstrip("/") not in visitadas and p_url not in fila:
                        fila.append(p_url)

        except Exception as ex:
            ultimo_erro_rede = str(ex)
            logging.warning(f"Erro ao rastrear {url_atual}: {ex}")
            if len(resultados) == 0 and url_atual.startswith("http://"):
                https_alt = "https://" + url_atual[len("http://"):]
                if https_alt.rstrip("/") not in visitadas:
                    fila.insert(0, https_alt)

    if resultados:
        meta["status"] = "spa_vazio" if (meta["spa_vazio_detectado"] and all(len(r.get("clean_text", "").strip()) < 100 for r in resultados)) else "sucesso"
    elif ultimo_erro_rede or not http_ok:
        meta["status"] = "falha_rede"
        meta["erro"] = ultimo_erro_rede or "Nenhuma página HTTP 200 obtida no site"

    logging.info(f"Crawler finalizado para {site_url}: {len(resultados)} páginas coletadas (status={meta['status']}).")
    return resultados, meta


def crawl_escola_site(site_url: str, max_paginas: int = 8) -> List[Dict[str, Any]]:
    """Compatibilidade padrão: retorna a lista de páginas rastreadas."""
    paginas, _ = crawl_escola_site_detalhado(site_url, max_paginas=max_paginas)
    return paginas
