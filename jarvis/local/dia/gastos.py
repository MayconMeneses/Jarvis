"""Gastos do dia a dia: uma nota por mês ("Gastos/2026-12"), uma linha por gasto. Contas em centavos. Mesma regra no celular (movel/js/dia-gastos.js)."""

from __future__ import annotations

import math
import re
from datetime import date, datetime, timedelta

from jarvis.local.dia.conversao import ler_numero
from jarvis.local.dia.datas import MESES, simples
from jarvis.local.dia.listas import trecho_original
from jarvis.local.websearch import fold

MAX_NO_MES = 300
_VALOR = r"(\d+(?:[.,]\d+)*)"
_PREP = "(?:no|na|nos|nas|em|com|de|do|da|pelo|pela)"
_GASTEI = re.compile(rf"(?:eu )?(gastei|paguei|comprei)(?: (hoje|ontem))? (r\$ ?)?{_VALOR}(?: ?(reais|real|conto|contos|pila))?(?: e (\d{{1,2}}) centavos)?(?: (hoje|ontem))?(?: {_PREP} (.+?))?(?: (hoje|ontem))?")
_AO_CONTRARIO = re.compile(rf"(?:eu )?(?:gastei|paguei) (?:{_PREP} |o |a |os |as )(.+?) (?:foi |foram |deu |por )?(?:(r\$ ?){_VALOR}|{_VALOR} ?(?:reais|real))(?: (hoje|ontem))?")
_PERIODO = "(hoje|ontem|(?:n?est[ae]|n?ess[ae]|na|da|a) semana|(?:n?est[ae]|n?ess[ae]|no|do|o) mes|(?:no |do )?mes passado|(?:n?est[ae]|n?ess[ae]|no|do|o) ano)"
_QUANTO = re.compile(rf"quanto (?:eu )?(?:ja )?(?:gastei|paguei|gasto)(?: {_PERIODO})?(?: {_PREP} (.+?))??(?: {_PERIODO})?")
_RESUMO = re.compile(rf"(?:(?:ver|mostr\w+|me mostr\w+|quais (?:sao )?|resumo (?:de|dos|do)|total (?:de|dos)|lista (?:de|dos)) )?(?:os )?(?:meus )?gastos(?: (?:de |do |da )?{_PERIODO})?(?: {_PREP} (.+))?")
_DESFAZER = re.compile(r"(?:apag\w+|remov\w+|desfa\w+|cancel\w+|exclu\w+|tir\w+) (?:o )?(?:meu )?ultimo gasto")
_DE_IA = re.compile(r"\b(?:ia|inteligencia|claude|gemini|nvidia|gpt|chatgpt|openai|tokens?|nuvem|modelos?|api|creditos?)\b")
_LINHA = re.compile(r"- (\d{4}-\d{2}-\d{2}) R\$ ([\d.]+,\d{2})(?: (.*))?")


def _periodo(t: str | None) -> str:
    if not t or t in ("hoje", "ontem"):
        return t or "mes"
    return "passado" if "passado" in t else "semana" if "semana" in t else "ano" if "ano" in t else "mes"


def _centavos(t: str) -> int | None:
    v = ler_numero(t) * 100
    return math.floor(v + 0.5) if math.isfinite(v) and 0 < v <= 10_000_000_000 else None


def interpretar(texto: str) -> dict | None:
    """None = não é sobre gastos; {"acao": "anotar"|"ver"|"desfazer", ...}. "vago": pode ser gasto da pessoa ou uso de IA."""
    t = simples(texto)
    if _DESFAZER.fullmatch(t):
        return {"acao": "desfazer"}
    m = _GASTEI.fullmatch(t)
    if m and (m[1] == "gastei" or m[3] or m[5]):
        if _DE_IA.search(m[8] or "") or not (centavos := _centavos(m[4])):
            return None
        return {"acao": "anotar", "centavos": centavos + int(m[6] or 0), "onde": trecho_original(texto, m[8], True)[:60] if m[8] else "",
                "ontem": "ontem" in (m[2], m[7], m[9])}
    m = _AO_CONTRARIO.fullmatch(t)
    if m and not _DE_IA.search(m[1]):
        centavos = _centavos(m[3] or m[4])
        return {"acao": "anotar", "centavos": centavos, "onde": trecho_original(texto, m[1], True)[:60], "ontem": m[5] == "ontem"} if centavos else None
    if m := _QUANTO.fullmatch(t):
        onde = m[2] or ""
        return None if _DE_IA.search(onde) else {"acao": "ver", "periodo": _periodo(m[1] or m[3]), "onde": onde, "vago": not onde}
    m = _RESUMO.fullmatch(t)
    return {"acao": "ver", "periodo": _periodo(m[1]), "onde": m[2] or ""} if m and not _DE_IA.search(m[2] or "") else None


def reais(centavos: int) -> str:
    return "R$ " + f"{centavos / 100:,.2f}".translate(str.maketrans(",.", ".,"))


def _ler_mes(mem, chave: str) -> list[tuple[str, int, str]]:
    achados = (_LINHA.fullmatch(linha.strip()) for linha in (mem.get(f"Gastos/{chave}") or "").split("\n"))
    return [(m[1], round(float(m[2].replace(".", "").replace(",", ".")) * 100), m[3] or "") for m in achados if m]


def _gravar_mes(mem, chave: str, lista: list[tuple[str, int, str]]) -> None:
    if lista:
        mem.put(f"Gastos/{chave}", "\n".join(f"- {dia} {reais(c)}{' ' + onde if onde else ''}" for dia, c, onde in lista), "gasto")
    else:
        mem.delete(f"Gastos/{chave}")


def _meses(mem) -> list[str]:
    return sorted(n["ref"][7:] for n in mem.list_notes("Gastos/"))


def ha_gastos(mem) -> bool:
    return bool(_meses(mem))


def _soma(lista) -> int:
    return sum(c for _, c, _ in lista)


def _intervalo(periodo: str, hoje: date) -> tuple[str, str, str]:
    ontem, segunda, antes = hoje - timedelta(days=1), hoje - timedelta(days=hoje.weekday()), hoje.replace(day=1) - timedelta(days=1)
    return {"hoje": (f"{hoje}", f"{hoje}", "hoje"), "ontem": (f"{ontem}", f"{ontem}", "ontem"), "semana": (f"{segunda}", f"{hoje}", "nesta semana"),
            "mes": (f"{hoje:%Y-%m}-01", f"{hoje:%Y-%m}-31", f"em {MESES[hoje.month - 1]}"), "passado": (f"{antes:%Y-%m}-01", f"{antes:%Y-%m}-31", f"em {MESES[antes.month - 1]}"),
            "ano": (f"{hoje.year}-01-01", f"{hoje.year}-12-31", f"em {hoje.year}")}[periodo]


def responder(texto: str, mem, agora: datetime | None = None) -> str | None:
    p, hoje = interpretar(texto), (agora or datetime.now()).date()
    if p is None:
        return None
    if p["acao"] == "anotar":
        d = hoje - timedelta(days=1 if p["ontem"] else 0)
        lista = _ler_mes(mem, f"{d:%Y-%m}")
        if len(lista) >= MAX_NO_MES:
            return f"Este mês já tem {MAX_NO_MES} gastos anotados, que é o limite da nota. Apague alguns na aba Memória (Gastos)."
        lista.append((f"{d}", p["centavos"], p["onde"]))
        _gravar_mes(mem, f"{d:%Y-%m}", lista)
        onde = f" em {p['onde']}" if p["onde"] else ""
        return f"Anotei: {reais(p['centavos'])}{onde}{' (ontem)' if p['ontem'] else ''}. Total de {MESES[d.month - 1]}: {reais(_soma(lista))}."
    if p["acao"] == "desfazer":
        chave = (_meses(mem) or [""])[-1]
        lista = _ler_mes(mem, chave) if chave else []
        if not lista:
            return "Não há nenhum gasto anotado."
        dia, centavos, onde = lista.pop()
        _gravar_mes(mem, chave, lista)
        return f"Apaguei o último gasto anotado: {reais(centavos)}{f' em {onde}' if onde else ''} ({'/'.join(reversed(dia.split('-')))})."
    de, ate, rotulo = _intervalo(p["periodo"], hoje)
    lista = [g for c in _meses(mem) if de[:7] <= c <= ate[:7] for g in _ler_mes(mem, c) if de <= g[0] <= ate and p["onde"] in fold(g[2])]
    alvo = f" com {p['onde']}" if p["onde"] else ""
    if not lista:
        return f"Não há gastos anotados{alvo} {rotulo}. Para anotar, diga: \"gastei 30 reais no mercado\"."
    grupos: dict[str, list] = {}
    for _, centavos, onde in lista:
        grupos.setdefault(fold(onde) or "sem descrição", [onde or "sem descrição", 0])[1] += centavos
    maiores = sorted(grupos.values(), key=lambda g: -g[1])
    linhas = [f"- {nome}: {reais(total)}" for nome, total in maiores[:8]]
    if maiores[8:]:
        linhas.append(f"- outros {len(maiores[8:])}: {reais(sum(t for _, t in maiores[8:]))}")
    quantas = f"{len(lista)} {'anotação' if len(lista) == 1 else 'anotações'}"
    return f"Você gastou **{reais(_soma(lista))}**{alvo} {rotulo} ({quantas})." + ("\n" + "\n".join(linhas) if len(maiores) > 1 else "")
