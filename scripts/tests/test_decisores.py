"""
Testes unitários para o módulo de descoberta de decisores, crawler e validação Claude.
Cobre:
(a) pessoa inventada pelo modelo (nome ausente do HTML) é descartada;
(b) e-mail ausente do HTML é descartado;
(c) e-mail '[arroba]' é reconhecido;
(d) institucional não vira pessoa;
(e) escolha do contato principal segue a prioridade pedagógica;
(f) robots.txt que bloqueia impede o download.
"""

from pathlib import Path
from unittest.mock import patch, MagicMock
import pytest
from bs4 import BeautifulSoup

from scripts.lib.site_crawler import (
    processar_pagina,
    extrair_emails,
    extrair_handle_instagram,
    checar_robots_txt,
    pontuar_link_relevante,
    eh_html_spa_vazio,
)
from scripts.lib.extrator_claude import validar_extracao, extrair_decisores_com_claude
from scripts.descobrir_decisores import (
    selecionar_contato_principal,
    consolidar_contatos,
    rankear_emails_institucionais,
    cruzar_emails_nominais,
    definir_canal_envio,
    processar_decisores_escolas,
)

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"

def carregar_html_fixture():
    caminho = FIXTURES_DIR / "pagina_escola.html"
    with open(caminho, "r", encoding="utf-8") as f:
        return f.read()

def test_pessoa_inventada_descartada():
    """(a) Garante que pessoa alucinada pelo modelo cujo nome não esteja no HTML é descartada."""
    html = carregar_html_fixture()
    url = "https://escolateste.com.br/equipe"
    dados_pagina = processar_pagina(html, url)

    # Simulação de resposta do Claude contendo uma pessoa real e uma pessoa inventada
    extracao_simulada = {
        "pessoas": [
            {
                "nome": "Maria Eduarda Santos",
                "cargo_como_escrito": "Diretora Pedagógica",
                "tipo": "diretor_pedagogico",
                "email": None,
                "url_fonte": url,
                "trecho_literal": "Maria Eduarda Santos Diretora Pedagógica"
            },
            {
                "nome": "Carlos Fantasma Inventado",
                "cargo_como_escrito": "Diretor Financeiro",
                "tipo": "diretor_geral",
                "email": "carlos@escola.com",
                "url_fonte": url,
                "trecho_literal": "Trecho que não existe"
            }
        ],
        "emails_institucionais": []
    }

    resultado = validar_extracao(extracao_simulada, [dados_pagina])
    pessoas_finais = resultado["pessoas"]

    assert len(pessoas_finais) == 1
    assert pessoas_finais[0]["nome"] == "Maria Eduarda Santos"
    # A pessoa inventada foi eliminada
    assert not any(p["nome"] == "Carlos Fantasma Inventado" for p in pessoas_finais)

def test_email_ausente_do_html_descartado():
    """(b) Garante que e-mail adivinhado/deduzido para uma pessoa real é descartado."""
    html = carregar_html_fixture()
    url = "https://escolateste.com.br/equipe"
    dados_pagina = processar_pagina(html, url)

    # O HTML não possui o e-mail 'maria.santos@gmail.com'
    extracao_simulada = {
        "pessoas": [
            {
                "nome": "Maria Eduarda Santos",
                "cargo_como_escrito": "Diretora Pedagógica",
                "tipo": "diretor_pedagogico",
                "email": "maria.santos@gmail.com",
                "url_fonte": url,
                "trecho_literal": "Maria Eduarda Santos Diretora Pedagógica"
            }
        ],
        "emails_institucionais": []
    }

    resultado = validar_extracao(extracao_simulada, [dados_pagina])
    pessoas_finais = resultado["pessoas"]

    assert len(pessoas_finais) == 1
    assert pessoas_finais[0]["nome"] == "Maria Eduarda Santos"
    # O e-mail inexistente foi anulado
    assert pessoas_finais[0]["email"] is None

def test_email_arroba_reconhecido():
    """(c) Garante que formas como 'nome [arroba] dominio.com' e '(arroba)' são reconhecidas."""
    html = carregar_html_fixture()
    soup = BeautifulSoup(html, "html.parser")
    emails = extrair_emails(html, soup)

    # Verifica os e-mails extraídos
    assert "secretariageral@escolateste.com.br" in emails
    assert "direcao@escolateste.com.br" in emails
    assert "contato@escolateste.com.br" in emails
    assert "ouvidoria@escolateste.com.br" in emails
    assert "lucas.silveira@escolateste.com.br" in emails

def test_institucional_nao_vira_pessoa():
    """(d) Garante que e-mails gerais/institucionais não são cadastrados como contatos de pessoa."""
    html = carregar_html_fixture()
    url = "https://escolateste.com.br/equipe"
    dados_pagina = processar_pagina(html, url)

    extracao_simulada = {
        "pessoas": [],
        "emails_institucionais": [
            {
                "email": "contato@escolateste.com.br",
                "funcao_indicada": "geral",
                "url_fonte": url
            },
            {
                "email": "secretariageral@escolateste.com.br",
                "funcao_indicada": "secretaria",
                "url_fonte": url
            }
        ]
    }

    resultado = validar_extracao(extracao_simulada, [dados_pagina])
    assert len(resultado["pessoas"]) == 0
    assert len(resultado["emails_institucionais"]) == 2

def test_escolha_contato_principal_segue_prioridade():
    """
    (e) Garante a hierarquia de contato principal:
    coordenador_em > diretor_pedagogico > diretor_geral > mantenedor > outros,
    com desempate favorecendo quem tem e-mail.
    """
    contatos = [
        {"nome": "Fulano Mantenedor", "tipo": "mantenedor", "email": None, "confianca": 80},
        {"nome": "Ciclana Diretora Geral", "tipo": "diretor_geral", "email": "dir@escola.com", "confianca": 70},
        {"nome": "Beltrano Diretor Pedagógico", "tipo": "diretor_pedagogico", "email": None, "confianca": 70},
        {"nome": "Prof. Lucas Coordenador", "tipo": "coordenador_em", "email": "lucas@escola.com", "confianca": 85},
    ]

    ordenados = selecionar_contato_principal(contatos)

    # Coordenador de Ensino Médio tem prioridade máxima
    assert ordenados[0]["nome"] == "Prof. Lucas Coordenador"
    assert ordenados[0]["principal"] is True

    # Demais devem ter principal = False
    for c in ordenados[1:]:
        assert c["principal"] is False

    # Teste de desempate por e-mail no mesmo cargo
    dois_coordenadores = [
        {"nome": "Coord Sem Email", "tipo": "coordenador_em", "email": None, "confianca": 80},
        {"nome": "Coord Com Email", "tipo": "coordenador_em", "email": "coord@escola.com", "confianca": 80},
    ]
    ordenados_coord = selecionar_contato_principal(dois_coordenadores)
    assert ordenados_coord[0]["nome"] == "Coord Com Email"
    assert ordenados_coord[0]["principal"] is True

def test_robots_txt_bloqueia_download():
    """(f) Garante que robots.txt com restrição impede o rastreamento da URL."""
    robots_content = "User-agent: *\nDisallow: /"

    with patch("requests.get") as mock_get:
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.text = robots_content
        mock_get.return_value = mock_resp

        permitido = checar_robots_txt("https://escola-bloqueada.com.br/equipe", "LitteraBot/1.0")
        assert permitido is False


def test_secretaria_com_email_nao_vence_diretor_sem_email():
    """(g) Bug 2: Decisor Principal sempre segue hierarquia de cargo; canal usa institucional se sem e-mail."""
    contatos = [
        {"nome": "Secretaria Geral", "cargo": "Secretária", "tipo": "secretaria", "email": "secretaria@escola.com.br", "confianca": 90},
        {"nome": "Roberto Diretor", "cargo": "Diretor Geral", "tipo": "diretor_geral", "email": None, "confianca": 80},
        {"nome": "Marina Coordenadora", "cargo": "Coordenadora EM", "tipo": "coordenador_em", "email": None, "confianca": 85},
    ]
    ordenados = selecionar_contato_principal(contatos)
    assert ordenados[0]["nome"] == "Marina Coordenadora"
    assert ordenados[0]["principal"] is True
    assert ordenados[1]["nome"] == "Roberto Diretor"
    assert ordenados[2]["tipo"] == "secretaria"
    assert ordenados[2]["principal"] is False

    canal = definir_canal_envio(ordenados, "coordenacao@escola.com.br", whatsapp_escola="5561999998888")
    assert canal["email"] == "coordenacao@escola.com.br"
    assert canal["modo"] == "institucional_para_decisor"
    assert canal["decisor_nome"] == "Marina Coordenadora"
    assert canal["whatsapp"] == "5561999998888"


def test_ranking_emails_pedagogicos_acima_secretaria():
    """(h) Bug 3: coordenação/pedagógico/ensino/diretoria vencem contato e secretaria."""
    baguncados = [
        "secretaria@colegiomodelo.com.br",
        "financeiro@colegiomodelo.com.br",
        "contato@colegiomodelo.com.br",
        "pedagogico@gmail.com",
        "coordenacao@colegiomodelo.com.br",
        "diretoria@colegiomodelo.com.br",
    ]
    ordenados = rankear_emails_institucionais(baguncados, dominio_escola="colegiomodelo.com.br")
    assert ordenados[0] == "coordenacao@colegiomodelo.com.br"
    assert ordenados.index("diretoria@colegiomodelo.com.br") < ordenados.index("contato@colegiomodelo.com.br")
    assert ordenados.index("contato@colegiomodelo.com.br") < ordenados.index("secretaria@colegiomodelo.com.br")
    assert ordenados.index("secretaria@colegiomodelo.com.br") < ordenados.index("financeiro@colegiomodelo.com.br")


def test_cruzamento_nominal_emails_no_dominio():
    """(i) Bug 3: cruza e-mails nominais do site com decisores sem e-mail sem inventar nada."""
    contatos = [
        {"nome": "Gabriel Carvalho", "cargo": "Diretor Pedagógico", "tipo": "diretor_pedagogico", "email": None},
        {"nome": "Mariana Silva", "cargo": "Coordenadora EM", "tipo": "coordenador_em", "email": None},
        {"nome": "Pedro Costa", "cargo": "Sócio-Administrador", "tipo": "mantenedor", "email": None},
    ]
    emails_site = [
        "secretaria@sigmadf.com.br",
        "gabriel.carvalho@sigmadf.com.br",
        "msilva@sigmadf.com.br",
        "outro@gmail.com",
    ]
    res = cruzar_emails_nominais(contatos, emails_site, dominio_escola="sigmadf.com.br")
    assert res[0]["email"] == "gabriel.carvalho@sigmadf.com.br"
    assert res[1]["email"] == "msilva@sigmadf.com.br"
    assert res[2].get("email") is None


def test_crawler_extrai_whatsapp_rodape_e_instagram_valido():
    """(j) Extração robusta de WhatsApp (botões/rodapé), mailto, unicode JSON escapes e Instagram."""
    html = """
    <html>
      <body>
        <main><p>Bem-vindo ao Colégio Delta Ensino Médio</p></main>
        <script>{"contact":"\\u003eluiz.mendes@colegiodelta.com.br"}</script>
        <footer>
          <a href="https://api.whatsapp.com/send?phone=5561998887766&text=Oi">WhatsApp</a>
          <a href="https://wa.me/61988887755">WaMe</a>
          <a href="https://instagram.com/p/ABC123/">Post</a>
          <a href="https://instagram.com/reel/XYZ999/">Reel</a>
          <a href="https://instagram.com/colegio.delta/">Perfil</a>
          <a href="mailto:coordenacao%40colegiodelta.com.br">E-mail</a>
        </footer>
      </body>
    </html>
    """
    pag = processar_pagina(html, "https://colegiodelta.com.br/")
    assert "5561998887766" in pag["whatsapp_links"]
    assert "5561988887755" in pag["whatsapp_links"]
    assert pag["instagram_links"] == ["https://instagram.com/colegio.delta"]
    assert "coordenacao@colegiodelta.com.br" in pag["emails"]
    assert "luiz.mendes@colegiodelta.com.br" in pag["emails"]
    assert not any(e.startswith("u003e") for e in pag["emails"])
    assert extrair_handle_instagram("https://instagram.com/explore/tags/enem/") is None
    assert extrair_handle_instagram("https://instagram.com/stories/colegio.delta/") is None
    assert pontuar_link_relevante("Equipe Pedagógica", "/equipe") > pontuar_link_relevante("Início", "/")
    assert eh_html_spa_vazio('<div id="root"></div><script src="app.js"></script>', "") is True


def test_fallback_gemini_quando_anthropic_indisponivel_ou_falha():
    """(k) Fallback automático para Gemini mantendo validação anti-alucinação."""
    paginas = [
        {
            "url": "https://escolaficticia.com.br/equipe",
            "clean_text": "Equipe: Helena Ramos é Diretora Pedagógica no Ensino Médio.",
            "emails": ["pedagogico@escolaficticia.com.br"],
            "telefones": [],
        }
    ]
    resposta_gemini = (
        {
            "pessoas": [
                {
                    "nome": "Helena Ramos",
                    "cargo_como_escrito": "Diretora Pedagógica",
                    "tipo": "diretor_pedagogico",
                    "email": None,
                    "url_fonte": "https://escolaficticia.com.br/equipe",
                    "trecho_literal": "Helena Ramos é Diretora Pedagógica",
                }
            ],
            "emails_institucionais": [
                {
                    "email": "pedagogico@escolaficticia.com.br",
                    "funcao_indicada": "coordenacao",
                    "url_fonte": "https://escolaficticia.com.br/equipe",
                }
            ],
            "oferece_ensino_medio_no_site": True,
            "trecho_ensino_medio": "Diretora Pedagógica no Ensino Médio",
        },
        {"provedor": "gemini", "modelo": "gemini-3.5-flash-lite", "input_tokens": 100, "output_tokens": 50, "custo_usd": 0.0001},
    )

    with patch("scripts.lib.extrator_claude.gemini_disponivel", return_value=True), \
         patch("scripts.lib.extrator_claude.chamar_gemini_json", return_value=resposta_gemini), \
         patch("scripts.lib.extrator_claude.anthropic.Anthropic") as mock_anth:
        mock_anth.return_value.messages.create.side_effect = RuntimeError("Anthropic error 401")
        res, meta = extrair_decisores_com_claude(
            "Escola Fictícia", "escolaficticia.com.br", paginas, api_key="sk-fake"
        )
        assert meta["provedor"] == "gemini"
        assert len(res["pessoas"]) == 1
        assert res["pessoas"][0]["nome"] == "Helena Ramos"
        assert res["emails_institucionais"][0]["email"] == "pedagogico@escolaficticia.com.br"


def test_preserva_whatsapp_links_e_retenta_em_falha_rede():
    """(l) Bug 1 e Bug 4: não apaga whatsapp_links nem queima site_verificado_em em erro de rede."""
    escola_ok = {
        "id": "esc-wa",
        "nome": "Colégio Alpha",
        "cidade": "Brasília",
        "uf": "DF",
        "telefone": "(61) 3333-0000",
        "site": "https://alpha.edu.br",
        "dominio": "alpha.edu.br",
        "google_place_id": "place-1",
        "score_detalhes": {"rede": "Alpha"},
    }
    escola_falha = {
        "id": "esc-net",
        "nome": "Colégio Timeout",
        "cidade": "Brasília",
        "uf": "DF",
        "site": "https://timeout.edu.br",
        "dominio": "timeout.edu.br",
        "google_place_id": "place-2",
        "score_detalhes": {},
    }

    patches_enviados = []

    def fake_get(url_req, **kwargs):
        r = MagicMock()
        r.status_code = 200
        if "escolas?" in url_req:
            r.json.return_value = [escola_ok, escola_falha]
        else:
            r.json.return_value = []
        return r

    def fake_request(method, endpoint, **kwargs):
        if method == "PATCH" and "escolas?" in endpoint:
            patches_enviados.append((endpoint, kwargs.get("json")))
        r = MagicMock()
        r.status_code = 200
        r.json.return_value = [{"id": "exec-1"}]
        r.text = "[]"
        return r

    def fake_crawl(site_url, max_paginas=8):
        if "alpha.edu.br" in site_url:
            return (
                [
                    {
                        "url": "https://alpha.edu.br/equipe",
                        "clean_text": "Joana Prado Coordenadora Pedagógica coord@alpha.edu.br",
                        "emails": ["secretaria@alpha.edu.br", "coord@alpha.edu.br"],
                        "telefones": ["(61) 3333-0000"],
                        "instagram_links": ["https://instagram.com/colegioalpha"],
                        "whatsapp_links": ["5561991112233"],
                    }
                ],
                {"status": "sucesso", "erro": None},
            )
        return [], {"status": "falha_rede", "erro": "Read timed out"}

    llm_res = (
        {
            "pessoas": [
                {
                    "nome": "Joana Prado",
                    "cargo_como_escrito": "Coordenadora Pedagógica",
                    "tipo": "coordenador_em",
                    "email": None,
                    "url_fonte": "https://alpha.edu.br/equipe",
                    "trecho_literal": "Joana Prado Coordenadora Pedagógica",
                }
            ],
            "emails_institucionais": [
                {"email": "secretaria@alpha.edu.br", "funcao_indicada": "secretaria", "url_fonte": "https://alpha.edu.br/equipe"},
                {"email": "coord@alpha.edu.br", "funcao_indicada": "coordenacao", "url_fonte": "https://alpha.edu.br/equipe"},
            ],
        },
        {"provedor": "gemini", "modelo": "gemini-3.5-flash-lite", "input_tokens": 50, "output_tokens": 20, "custo_usd": 0.0},
    )

    with patch("scripts.descobrir_decisores.get_supabase_credentials", return_value=("https://sb.local", "key")), \
         patch("scripts.descobrir_decisores.requests.get", side_effect=fake_get), \
         patch("scripts.descobrir_decisores.requests.request", side_effect=fake_request), \
         patch("scripts.descobrir_decisores.crawl_escola_site_detalhado", side_effect=fake_crawl), \
         patch("scripts.descobrir_decisores.extrair_decisores_com_claude", return_value=llm_res), \
         patch("scripts.descobrir_decisores.gerar_pesquisa_personalizacao", return_value={"custo_usd": 0.0}):
        resumo = processar_decisores_escolas(limite=2, dry_run=False, registrar_execucao=False)

    assert resumo["escolas_processadas"] == 2
    assert len(patches_enviados) == 2

    _, patch_alpha = patches_enviados[0]
    assert patch_alpha["whatsapp"] == "5561991112233"
    assert patch_alpha["email_geral"] == "coord@alpha.edu.br"
    assert patch_alpha["score_detalhes"]["whatsapp_links"] == ["5561991112233"]
    assert patch_alpha["score_detalhes"]["emails_institucionais"] == ["secretaria@alpha.edu.br", "coord@alpha.edu.br"]
    assert patch_alpha["crawl_status"] == "ok"
    assert "site_verificado_em" in patch_alpha

    _, patch_timeout = patches_enviados[1]
    assert "site_verificado_em" not in patch_timeout
    assert patch_timeout["crawl_status"] == "retentar_falha_rede"
    assert patch_timeout["score_detalhes"]["crawl_tentativa"]["tentativas"] == 1
