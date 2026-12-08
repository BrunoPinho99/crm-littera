import io
import json
import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

os.environ["SUPABASE_URL"] = "https://mock-project.supabase.co"
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = "mock-service-role-key"

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from scripts.importar_censo import carregar_configuracoes, processar_csv_censo
from scripts.lib.google_places import (
    TERMOS_BUSCA_CURSINHOS,
    avancar_indice_cursor,
    captar_lote_cursinhos,
    carregar_destinos_cursinhos,
)
from scripts.agente_sdr import (
    avaliar_portao_qualidade,
    calcular_metas_segmento,
    executar_agente_sdr,
    selecionar_lote_com_mix,
)


UFS_BRASIL = {
    "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
    "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
}


def test_censo_config_nacional_27_ufs_e_ordem_decrescente():
    censo_cfg, regioes_cfg = carregar_configuracoes()
    assert censo_cfg["min_matriculas_em"] == 80
    assert censo_cfg["escopo_nacional"] is True

    ufs_cfg = {r["uf"] for r in regioes_cfg}
    assert ufs_cfg == UFS_BRASIL
    for r in regioes_cfg:
        assert r["municipios"] == []
        assert len(r["cidades_cursinhos"]) >= 1

    header = "CO_ENTIDADE;NO_ENTIDADE;TP_DEPENDENCIA;TP_SITUACAO_FUNCIONAMENTO;SG_UF;NO_MUNICIPIO;IN_MED;QT_MAT_MED\n"
    linhas = [
        "1001;COLEGIO ALFA SP;4;1;SP;São Paulo;1;320\n",
        "1002;ESCOLA PEQUENA DF;4;1;DF;Brasília;1;79\n",
        "1003;COLEGIO BETA RJ;4;1;RJ;Rio de Janeiro;1;150\n",
        "1004;INSTITUTO GAMA MG;4;1;MG;Belo Horizonte;1;500\n",
        "1005;ESCOLA PUBLICA CE;2;1;CE;Fortaleza;1;450\n",
    ]
    csv_io = io.StringIO(header + "".join(linhas))

    captured = {}

    def fake_upsert(table, rows, on_conflict=None):
        captured["rows"] = rows
        return {"inseridos": len(rows), "atualizados": 0, "falhas": 0}

    with patch("scripts.importar_censo.upsert", side_effect=fake_upsert):
        res = processar_csv_censo(
            csv_io,
            2024,
            regioes_cfg,
            min_matriculas_em=80,
            dry_run=False,
            apenas_qualificadas=True,
        )

    assert res["acima_porte"] == 3
    assert res["abaixo_porte"] == 1
    matriculas_ordenadas = [r["matriculas_em"] for r in captured["rows"]]
    assert matriculas_ordenadas == [500, 320, 150]
    assert all(r["tipo_icp"] == "escola_em" for r in captured["rows"])


def test_carregar_destinos_cursinhos_intercala_capitais_primeiro():
    destinos = carregar_destinos_cursinhos()
    assert len(destinos) >= 100
    primeiros_27_ufs = {d["uf"] for d in destinos[:27]}
    assert primeiros_27_ufs == UFS_BRASIL


def test_avancar_indice_cursor_gira_cidade_e_termo():
    c1, t1 = avancar_indice_cursor(0, 0, total_cidades=3, total_termos=3)
    assert (c1, t1) == (1, 0)
    c2, t2 = avancar_indice_cursor(2, 0, total_cidades=3, total_termos=3)
    assert (c2, t2) == (0, 1)
    c3, t3 = avancar_indice_cursor(2, 2, total_cidades=3, total_termos=3)
    assert (c3, t3) == (0, 0)


def test_captar_lote_cursinhos_dedup_cursor_e_operacional():
    places_payload = {
        "places": [
            {
                "id": "place-novo-1",
                "displayName": {"text": "Cursinho Bernoulli Vestibular"},
                "formattedAddress": "Av. Paulista, 1000, São Paulo - SP, 01310-100, Brasil",
                "websiteUri": "https://bernoullisp.com.br",
                "nationalPhoneNumber": "(11) 3333-4444",
                "rating": 4.8,
                "userRatingCount": 140,
                "businessStatus": "OPERATIONAL",
            },
            {
                "id": "place-ja-existe",
                "displayName": {"text": "Cursinho Etapa SP"},
                "formattedAddress": "Rua Vergueiro, 200, São Paulo - SP, Brasil",
                "websiteUri": "https://etapa.com.br",
                "nationalPhoneNumber": "(11) 2222-1111",
                "rating": 4.7,
                "userRatingCount": 210,
                "businessStatus": "OPERATIONAL",
            },
            {
                "id": "place-fechado",
                "displayName": {"text": "Cursinho Encerrado"},
                "formattedAddress": "Rua Teste, 10, São Paulo - SP, Brasil",
                "businessStatus": "CLOSED_PERMANENTLY",
            },
            {
                "id": "place-popular",
                "displayName": {"text": "Cursinho Popular Gratuito USP"},
                "formattedAddress": "Rua Cidade Universitária, 10, São Paulo - SP, Brasil",
                "businessStatus": "OPERATIONAL",
            },
        ]
    }

    mock_places_resp = MagicMock()
    mock_places_resp.status_code = 200
    mock_places_resp.json.return_value = places_payload

    upserted_rows = []
    saved_cursors = []

    def fake_upsert(table, rows, on_conflict=None):
        upserted_rows.extend(rows)
        return {"inseridos": len(rows), "atualizados": 0, "falhas": 0}

    with (
        patch("scripts.lib.google_places.requests.post", return_value=mock_places_resp),
        patch(
            "scripts.lib.google_places.obter_cursor_places",
            return_value={
                "chave": "google_places_cursinhos",
                "indice_cidade": 0,
                "indice_termo": 0,
                "paginas_consultadas": 5,
                "total_descobertos": 10,
            },
        ),
        patch(
            "scripts.lib.google_places._consultar_duplicatas_supabase",
            return_value=({"place-ja-existe"}, set()),
        ),
        patch("scripts.lib.supabase_client.upsert", side_effect=fake_upsert),
        patch(
            "scripts.lib.google_places.salvar_cursor_places",
            side_effect=lambda u, k, d: saved_cursors.append(d) or True,
        ),
    ):
        res = captar_lote_cursinhos(
            limite=10,
            max_buscas_places=1,
            dry_run=False,
            api_key="fake-places-key",
            url="https://mock-project.supabase.co",
            key="mock-service-role-key",
        )

    assert res["buscas_places"] == 1
    assert res["descobertos"] == 1
    assert len(upserted_rows) == 1
    cur = upserted_rows[0]
    assert cur["google_place_id"] == "place-novo-1"
    assert cur["tipo_icp"] == "cursinho"
    assert cur["situacao_cadastral"] == "ATIVA"
    assert cur["status_qualificacao"] == "enriquecido"
    assert saved_cursors[0]["indice_cidade"] == 1
    assert saved_cursors[0]["paginas_consultadas"] == 6
    assert saved_cursors[0]["total_descobertos"] == 11


def test_portao_qualidade_rejeita_falhas_e_aprova_completos():
    inativa = {
        "id": "e1",
        "nome": "Colégio Baixado",
        "tipo_icp": "escola_em",
        "situacao_cadastral": "BAIXADA",
        "score": 85,
        "contatos": [{"email": "dir@baixado.com.br", "email_status": "valido"}],
        "gancho_personalizacao": "Projeto de redação.",
    }
    ok1, m1 = avaliar_portao_qualidade(inativa)
    assert ok1 is False and any("cnpj_nao_ativo" in m for m in m1)

    score_baixo = {**inativa, "situacao_cadastral": "ATIVA", "score": 64}
    ok2, m2 = avaliar_portao_qualidade(score_baixo)
    assert ok2 is False and any("score_insuficiente" in m for m in m2)

    sem_canal = {
        **inativa,
        "situacao_cadastral": "ATIVA",
        "score": 78,
        "contatos": [{"email": "x@x.com", "email_status": "invalido"}],
        "email_geral": None,
        "whatsapp": None,
    }
    ok3, m3 = avaliar_portao_qualidade(sem_canal)
    assert ok3 is False and "sem_canal_valido" in m3

    sem_gancho = {**sem_canal, "whatsapp": "5511999998888", "gancho_personalizacao": None}
    ok4, m4 = avaliar_portao_qualidade(sem_gancho)
    assert ok4 is False and "sem_gancho_personalizacao" in m4

    escola_ok = {
        **inativa,
        "situacao_cadastral": "ATIVA",
        "score": 80,
        "gancho_personalizacao": "Acompanhamos o simulado semanal citado no portal.",
    }
    assert avaliar_portao_qualidade(escola_ok) == (True, [])

    cursinho_whatsapp_ok = {
        "id": "c1",
        "nome": "Cursinho Alpha ENEM",
        "tipo_icp": "cursinho",
        "google_place_id": "pl-1",
        "score": 68,
        "whatsapp": "5521988887777",
        "contatos": [],
        "gancho_personalizacao": "Turmas intensivas para medicina e ENEM.",
        "score_detalhes": {"places": {"business_status": "OPERATIONAL", "ativo": True}},
    }
    assert avaliar_portao_qualidade(cursinho_whatsapp_ok) == (True, [])


def test_selecionar_lote_com_mix_14_escolas_6_cursinhos_e_backfill():
    alvo_e, alvo_c = calcular_metas_segmento(20)
    assert (alvo_e, alvo_c) == (14, 6)

    escolas = [
        {
            "id": f"e-{i}",
            "nome": f"Colégio EM {i}",
            "tipo_icp": "escola_em",
            "situacao_cadastral": "ATIVA",
            "score": 90 - i,
            "matriculas_em": 200,
            "whatsapp": "5511999990000",
            "gancho_personalizacao": f"Gancho {i}",
            "contatos": [],
        }
        for i in range(20)
    ]
    cursinhos = [
        {
            "id": f"c-{i}",
            "nome": f"Cursinho ENEM {i}",
            "tipo_icp": "cursinho",
            "google_place_id": f"pl-{i}",
            "score": 80 - i,
            "matriculas_em": 0,
            "whatsapp": "5511988880000",
            "gancho_personalizacao": f"Gancho cursinho {i}",
            "contatos": [],
        }
        for i in range(10)
    ]

    selecionadas, rejeitadas = selecionar_lote_com_mix(escolas + cursinhos, meta=20, alvo_escolas=14, alvo_cursinhos=6)
    assert len(selecionadas) == 20
    assert len(rejeitadas) == 0
    assert sum(1 for x in selecionadas if x["tipo_icp"] == "escola_em") == 14
    assert sum(1 for x in selecionadas if x["tipo_icp"] == "cursinho") == 6

    # Backfill: apenas 2 cursinhos disponiveis -> completa 18 escolas + 2 cursinhos
    selecionadas_bf, _ = selecionar_lote_com_mix(escolas + cursinhos[:2], meta=20, alvo_escolas=14, alvo_cursinhos=6)
    assert len(selecionadas_bf) == 20
    assert sum(1 for x in selecionadas_bf if x["tipo_icp"] == "escola_em") == 18
    assert sum(1 for x in selecionadas_bf if x["tipo_icp"] == "cursinho") == 2


def test_agente_sdr_para_no_teto_80_tentativas():
    with (
        patch.dict(os.environ, {"GOOGLE_PLACES_API_KEY": ""}, clear=False),
        patch("scripts.agente_sdr.consultar_lote_hoje", return_value=None),
        patch("scripts.agente_sdr.buscar_melhores_qualificadas", return_value=[]),
        patch("scripts.agente_sdr.contar_qualificadas_disponiveis", return_value=0),
        patch("scripts.agente_sdr.contar_potencial_restante", return_value={"bruto": 100, "enriquecido_sem_site": 50, "qualificadas_nao_entregues": 0}),
        patch("scripts.agente_sdr.enriquecer_escolas", return_value={"consultadas": 15}),
        patch("scripts.agente_sdr.processar_decisores_escolas", return_value={"escolas_processadas": 15}),
        patch("scripts.agente_sdr.verificar_emails_pendentes", return_value={"total_processados": 10}),
    ):
        res = executar_agente_sdr(
            forcar=True,
            meta_diaria=20,
            max_tentativas=80,
            lote_tentativas=15,
            dry_run=True,
        )

    assert res["sucesso"] is True
    assert res["tentativas_realizadas"] >= 80
    assert res["motivo_incompleto"] == "teto_tentativas"
