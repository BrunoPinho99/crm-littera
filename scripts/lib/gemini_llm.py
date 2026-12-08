"""
Cliente leve para a API do Google Gemini (REST) com saída JSON estruturada.
Usado como provedor alternativo ao Anthropic Claude quando apenas GEMINI_API_KEY está configurada.
"""

import os
import json
import logging
from typing import Any, Dict, Optional, Tuple

import requests

GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"

# Preços estimados (USD por milhão de tokens) para modelos Flash-Lite
DEFAULT_GEMINI_PRICE_INPUT_PER_M = 0.10
DEFAULT_GEMINI_PRICE_OUTPUT_PER_M = 0.40


def gemini_disponivel() -> bool:
    return bool(os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_GENERATIVE_AI_API_KEY"))


def anthropic_disponivel() -> bool:
    return bool(os.getenv("ANTHROPIC_API_KEY"))


def _extrair_json(texto: str) -> Dict[str, Any]:
    texto = (texto or "").strip()
    if texto.startswith("```"):
        texto = texto.strip("`")
        if texto.lower().startswith("json"):
            texto = texto[4:]
    inicio = texto.find("{")
    fim = texto.rfind("}")
    if inicio == -1 or fim == -1:
        return {}
    try:
        return json.loads(texto[inicio:fim + 1])
    except json.JSONDecodeError:
        return {}


def chamar_gemini_json(
    system_prompt: str,
    user_prompt: str,
    formato_json: str,
    max_tokens: int = 2048,
    temperature: float = 0.0,
    modelo: Optional[str] = None,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """
    Chama o Gemini exigindo resposta em JSON puro no formato descrito em `formato_json`.
    Retorna (dados_json, metadados_custo).
    """
    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_GENERATIVE_AI_API_KEY") or "").strip().strip('"').strip("'")
    model_name = (modelo or os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip().strip('"').strip("'")
    meta_vazia = {"modelo": model_name, "input_tokens": 0, "output_tokens": 0, "custo_usd": 0.0}

    if not api_key:
        logging.warning("GEMINI_API_KEY não configurada. Chamada ao Gemini ignorada.")
        return {}, meta_vazia

    payload = {
        "systemInstruction": {
            "parts": [{
                "text": (
                    f"{system_prompt}\n\n"
                    "Responda SOMENTE com um objeto JSON válido (sem markdown), exatamente neste formato:\n"
                    f"{formato_json}"
                )
            }]
        },
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_tokens,
            "responseMimeType": "application/json",
        },
    }

    for tentativa in range(3):
        try:
            resp = requests.post(
                GEMINI_ENDPOINT.format(model=model_name),
                headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
                json=payload,
                timeout=60,
            )
            if resp.status_code in (429, 500, 502, 503, 504) and tentativa < 2:
                import time
                time.sleep(2 * (tentativa + 1))
                continue
            if resp.status_code != 200:
                logging.error(f"Gemini API retornou {resp.status_code}: {resp.text[:300]}")
                return {}, meta_vazia

            body = resp.json()
            partes = (body.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
            texto = "".join(p.get("text", "") for p in partes)
            dados = _extrair_json(texto)

            usage = body.get("usageMetadata") or {}
            in_tok = int(usage.get("promptTokenCount") or 0)
            out_tok = int(usage.get("candidatesTokenCount") or 0)
            price_in = float(os.getenv("GEMINI_PRICE_INPUT_PER_M", DEFAULT_GEMINI_PRICE_INPUT_PER_M))
            price_out = float(os.getenv("GEMINI_PRICE_OUTPUT_PER_M", DEFAULT_GEMINI_PRICE_OUTPUT_PER_M))
            custo = (in_tok * price_in + out_tok * price_out) / 1_000_000.0

            return dados, {
                "modelo": model_name,
                "input_tokens": in_tok,
                "output_tokens": out_tok,
                "custo_usd": round(custo, 6),
            }
        except Exception as ex:
            if tentativa < 2:
                import time
                time.sleep(2 * (tentativa + 1))
                continue
            logging.error(f"Erro ao chamar Gemini API: {ex}")
            return {}, meta_vazia
    return {}, meta_vazia
