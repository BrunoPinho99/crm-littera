import os
import sys
from pathlib import Path
from unittest.mock import patch, MagicMock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from scripts.lib.personalizador import (
    contem_termo_proibido_lead,
    gerar_pesquisa_personalizacao,
)


def test_contem_termo_proibido_lead_detecta_apenas_termos_proibidos():
    assert contem_termo_proibido_lead("Nossa IA corrige redações") is True
    assert contem_termo_proibido_lead("Plataforma com Inteligência Artificial no ENEM") is True
    assert contem_termo_proibido_lead("Usamos algoritmo próprio de correção") is True
    assert contem_termo_proibido_lead("Sistema de I.A. pedagógica") is True

    # Não gera falso positivo para palavras comuns terminadas em 'ia'
    assert (
        contem_termo_proibido_lead(
            "Acompanhamos a melhoria na diretoria e secretaria para simulados diários do ENEM."
        )
        is False
    )


def test_personalizador_prompt_sem_termos_proibidos_e_descarta_gancho_inadequado():
    src = Path(__file__).resolve().parent.parent / "lib" / "personalizador.py"
    txt = src.read_text(encoding="utf-8")
    # Verifica somente a seção de prompts (system_prompt / user_prompt)
    inicio = txt.index("system_prompt = (")
    fim = txt.index("def _chamar_gemini_pers():")
    prompt_sec = txt[inicio:fim]
    assert contem_termo_proibido_lead(prompt_sec) is False

    escola = {
        "nome": "Colégio Horizonte",
        "cidade": "Curitiba",
        "uf": "PR",
        "site": "https://colegiohorizonte.com.br",
        "matriculas_em": 240,
    }
    paginas = [
        {
            "url": "https://colegiohorizonte.com.br/ensino-medio",
            "texto": "No Colégio Horizonte mantemos o projeto de redação semanal focado no ENEM e vestibulares.",
        }
    ]

    gemini_mock = (
        {
            "resumo_pesquisa": "Colégio com foco no Ensino Médio e redação semanal.",
            "gancho_personalizacao": "Vi que usam inteligência artificial no projeto de redação semanal.",
            "fato_literal_citado": "projeto de redação semanal focado no ENEM",
            "url_fonte": "https://colegiohorizonte.com.br/ensino-medio",
        },
        {"input_tokens": 100, "output_tokens": 40, "custo_usd": 0.001},
    )

    with (
        patch.dict(os.environ, {"ANTHROPIC_API_KEY": ""}, clear=False),
        patch("scripts.lib.personalizador.gemini_disponivel", return_value=True),
        patch("scripts.lib.personalizador.chamar_gemini_json", return_value=gemini_mock),
    ):
        res = gerar_pesquisa_personalizacao(escola, paginas=paginas, api_key=None)

    assert res["gancho_personalizacao"] is None
    assert res["resumo_pesquisa"] == "Colégio com foco no Ensino Médio e redação semanal."
