"""Conversão de medidas, sem internet, e de moedas (cotação do Banco Central Europeu, pela internet). Mesma regra no celular (movel/js/dia-conversao.js)."""

from __future__ import annotations

import json
import math
import re
import urllib.request

from jarvis.local.calculo import formatar
from jarvis.local.dia.datas import simples
from jarvis.local.dia.tabelas import MOEDAS, UNIDADES

SERVICO = "https://api.frankfurter.dev/v1/latest"
_NUM = r"(\d+(?:[.,]\d+)*|(?:uma|um|meia|meio)\b)"
_DIRETO = re.compile(rf"(?:(?:quanto (?:e|sao|da|vale|valem|custa|custam)|convert\w+|transform\w+|pass\w+)\s+)?(us\$|r\$)?\s*{_NUM}\s*(.*?)\s+(?:em|para|pra)\s+(.+)")
_INVERSO = re.compile(rf"(?:quantos?|quantas?)\s+(.+?)\s+(?:sao|tem|ha|e|da|dao|cabem|existem|equivalem?)\s+(?:em\s+)?{_NUM}\s*(.+)")
_COTACAO = re.compile(r"(?:(?:qual (?:e )?|me (?:diga|diz|fala) |ver )?(?:a |o )?(?:cotacao|preco|valor) (?:do |da |de )?|(?:quanto|como|a quanto) (?:esta|ta|custa|vale|e) (?:o |a |um |uma )?|)(.+?)(?: (?:hoje|agora|em reais))?")


def ler_numero(t: str) -> float:
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+(?:,\d+)?", t):
        t = t.replace(".", "")
    try:
        return float(t.replace(",", ".", 1))
    except ValueError:
        return math.nan


def _achar(tabela: tuple, t: str) -> tuple | None:
    return next((x for x in tabela if re.fullmatch(x[1], t)), None)


def _temperatura(v: float, de: str, para: str) -> float:
    c = v if de == "c" else (v - 32) * 5 / 9 if de == "f" else v - 273.15
    return c if para == "c" else c * 9 / 5 + 32 if para == "f" else c + 273.15


def _arredondar(v: float) -> float:
    return math.floor(v * 100 + 0.5) / 100 if abs(v) >= 1000 else float(f"{v:.6g}")


def interpretar(texto: str) -> dict | None:
    """None = não é conversão; {"valor","de","para","resultado"} em medidas; {"moeda", ...} em dinheiro (falta a cotação); {"erro"}."""
    t = simples(texto)
    direto = _DIRETO.fullmatch(t)
    inverso = None if direto else _INVERSO.fullmatch(t)
    libra = next(m for m in MOEDAS if m[0] == "GBP")
    if direto or inverso:
        bruto = direto[2] if direto else inverso[2]
        valor = {"um": 1.0, "uma": 1.0, "meio": 0.5, "meia": 0.5}.get(bruto) or ler_numero(bruto)
        de, para = ((direto[1] or "") + direto[3], direto[4]) if direto else (inverso[3], inverso[1])
        de, para = de.strip(), para.strip()
        if not math.isfinite(valor):
            return None
        md = _achar(MOEDAS, de) or (libra if de.startswith("libra") and _achar(MOEDAS, para) else None)
        mp = _achar(MOEDAS, para) or (libra if para.startswith("libra") and md else None)
        if md and mp:
            return {"moeda": True, "valor": valor, "de": md[0], "para": mp[0]}
        ud, up = _achar(UNIDADES, re.sub(r"^graus?$", "celsius", de)), _achar(UNIDADES, para)
        if not ud or not up:
            return None
        if ud[0] != up[0]:
            return {"erro": f"Não dá para converter {ud[3]} em {up[3]}: são medidas de coisas diferentes."}
        v = _temperatura(valor, ud[2], up[2]) if ud[0] == "temperatura" else valor * ud[2] / up[2]
        return {"valor": valor, "de": ud[3], "para": up[3], "resultado": _arredondar(v)}
    c = _COTACAO.fullmatch(t)
    m = c and _achar(MOEDAS, c[1])
    return {"moeda": True, "valor": 1.0, "de": m[0], "para": "BRL"} if m and m[0] != "BRL" else None  # "real" sozinho não é pedido de cotação


def _unidade(nome: str, v: float) -> str:
    if v != 1:
        return nome
    nome = re.sub(r"^galões americanos", "galão americano", re.sub(r"^colheres", "colher", nome))
    return re.sub(r"^([a-zà-ÿ]{2,})s\b", r"\1", nome, flags=re.I)


def _moeda(sigla: str, v: float) -> str:
    m = next(x for x in MOEDAS if x[0] == sigla)
    return m[2] if v == 1 else m[3]


def _cotacao(de: str, para: str) -> dict:
    pedido = urllib.request.Request(f"{SERVICO}?base={de}&symbols={para}", headers={"User-Agent": "Jarvis"})
    with urllib.request.urlopen(pedido, timeout=8) as r:  # noqa: S310  (endereço fixo https)
        return json.loads(r.read(20_000).decode("utf-8"))


def responder(texto: str, cotacao=None) -> str | None:
    r = interpretar(texto)
    if r is None:
        return None
    if "erro" in r:
        return r["erro"]
    if not r.get("moeda"):
        return f"{formatar(r['valor'])} {_unidade(r['de'], r['valor'])} = **{formatar(r['resultado'])} {_unidade(r['para'], r['resultado'])}**."
    if r["de"] == r["para"]:
        return "É a mesma moeda."
    try:
        corpo = (cotacao or _cotacao)(r["de"], r["para"])
        taxa, data = float(corpo["rates"][r["para"]]), re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", str(corpo["date"]))
    except (OSError, ValueError, KeyError, TypeError):
        taxa, data = 0.0, None
    if not data or not math.isfinite(taxa) or taxa <= 0:
        return "Não consegui ver a cotação agora (sem internet ou serviço fora do ar). Tente de novo daqui a pouco."
    total = r["valor"] * taxa
    dinheiro = f"{total:,.{2 if abs(total) >= 0.1 or total == 0 else 4}f}".translate(str.maketrans(",.", ".,"))
    return (f"{formatar(r['valor'])} {_moeda(r['de'], r['valor'])} = **{dinheiro} {_moeda(r['para'], 2)}**.\n"
            f"Cotação de referência de {data[3]}/{data[2]}/{data[1]} (Banco Central Europeu). O banco ou a casa de câmbio cobra outro valor.")
