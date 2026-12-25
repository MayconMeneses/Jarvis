"""Repetição de lembretes: "todo dia", "toda segunda e quarta", "de segunda a sexta", "todo dia 5".

Guardada como texto curto: "diario", "semanal:1,3" (0 = domingo) ou "mensal:5". Mesma regra no celular (movel/js/lembrete-repetir.js).
"""

from __future__ import annotations

import re
from calendar import monthrange
from datetime import date, datetime, timedelta

_SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"]
_NOMES = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"]
_UM = r"(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)s?(?:[- ]feiras?)?"
_PADRAO_PARTE = {"manha": 9, "tarde": 15, "noite": 20}
_REGRAS = [(tipo, re.compile(regra)) for tipo, regra in (
    ("cada", r"\b(?:a\s+|de\s+)?cada\s+(?:\d+|uma?|duas?|dois|tres|meia)\b|\bde (?:\d+|hora) em (?:\d+|hora)\b"),
    ("mensal", r"\btod[oa]\s+dia\s+(\d{1,2})\b(?!\s*(?:h\b|:|horas?))(?:\s+(?:do|de cada)\s+mes)?"),
    ("uteis", r"\b(?:de\s+)?segunda(?:[- ]feira)?\s+a\s+sexta(?:[- ]feira)?\b|\b(?:tod[oa]s?\s+(?:os\s+)?|nos\s+)dias?\s+(?:uteis|util|de semana)\b"),
    ("fds", r"\b(?:tod[oa]s?\s+(?:os\s+)?|nos\s+)(?:fins?|finais|final)\s+de\s+semana\b"),
    ("semanal", rf"\btod[oa]s?\s+(?:[oa]s?\s+)?({_UM}(?:(?:\s*,\s*|\s+e\s+)(?:tod[oa]s?\s+)?(?:[oa]s?\s+)?{_UM})*)"),
    ("parte", r"\btod[oa]s?\s+(?:[oa]s?\s+)?(manha|tarde|noite)s?\b"),
    ("semana", r"\btod[oa]s?\s+(?:as\s+)?semanas?\b|\bsemanalmente\b"),
    ("mes", r"\btod[oa]s?\s+(?:os\s+)?mes(?:es)?\b|\bmensalmente\b"),
    ("diario", r"\btod[oa]s?\s+(?:os\s+)?(?:santos?\s+)?dias?\b|\bdiariamente\b"),
)]
_VALIDA = re.compile(r"diario|semanal:[0-6](?:,[0-6]){0,6}|mensal:(?:[1-9]|[12]\d|3[01])")


def ler(pegar) -> dict | None:
    """`pegar(regra)` tira o trecho da frase e devolve o achado. None = não repete; {"erro"} ou {"tipo", "dias"?, "dia"?, "hora"?}."""
    for tipo, regra in _REGRAS:
        m = pegar(regra)
        if not m:
            continue
        if tipo == "cada":
            return {"erro": "repetir"}
        if tipo == "mensal":
            return {"tipo": tipo, "dia": int(m[1])} if 1 <= int(m[1]) <= 31 else {"erro": "invalida"}
        if tipo == "uteis":
            return {"tipo": "semanal", "dias": [1, 2, 3, 4, 5]}
        if tipo == "fds":
            return {"tipo": "semanal", "dias": [0, 6]}
        if tipo == "semanal":
            return {"tipo": tipo, "dias": sorted({_SEMANA.index(d) for d in re.findall("|".join(_SEMANA), m[1])})}
        if tipo == "parte":
            return {"tipo": "diario", "hora": (_PADRAO_PARTE[m[1]], 0)}
        return {"tipo": tipo}
    return None


def dia_semana(d: date) -> int:
    return d.isoweekday() % 7  # 0 = domingo, como no celular


def codigo(r: dict, dia: date) -> str:
    """ "Toda semana" e "todo mês" usam o dia dito na frase ou o de hoje."""
    if r["tipo"] == "diario":
        return "diario"
    if r["tipo"] == "semanal":
        return "semanal:" + ",".join(map(str, r["dias"]))
    return f"semanal:{dia_semana(dia)}" if r["tipo"] == "semana" else f"mensal:{r.get('dia', dia.day)}"


def valida(texto: object) -> bool:
    return isinstance(texto, str) and bool(_VALIDA.fullmatch(texto))


def proxima(cod: str, depois: datetime, hora: int = 0, minuto: int = 0) -> datetime | None:
    """Primeira vez estritamente depois de `depois`. "Dia 31" em mês curto vale o último dia do mês."""
    tipo, _, extra = cod.partition(":")
    for n in range(63):
        d = datetime.combine(depois.date() + timedelta(days=n), datetime.min.time()) + timedelta(hours=hora, minutes=minuto)
        if d <= depois or (tipo == "semanal" and str(dia_semana(d)) not in extra.split(",")):
            continue
        if tipo == "mensal" and d.day != min(int(extra), monthrange(d.year, d.month)[1]):
            continue
        return d
    return None


def texto(cod: str) -> str:
    tipo, _, extra = cod.partition(":")
    if tipo == "diario":
        return "todo dia"
    if tipo == "mensal":
        return f"todo dia {extra} do mês"
    if extra in ("1,2,3,4,5", "0,6"):
        return "de segunda a sexta" if extra[0] == "1" else "todo fim de semana"
    nomes = [_NOMES[int(d)] for d in extra.split(",")]
    lista = ", ".join(nomes[:-1]) + " e " + nomes[-1] if len(nomes) > 1 else nomes[0]
    return ("todo " if extra[0] in "06" else "toda ") + lista
