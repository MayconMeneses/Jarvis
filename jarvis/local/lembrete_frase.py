"""Entende o pedido de lembrete em português: tira da frase o QUÊ e o QUANDO (dia, dia da semana, data, hora, "em 10 minutos").

Mesma regra do celular (movel/js/lembrete-frase.js), com os casos em movel/testes/dados/basico.json. Aqui o pedido vira um CARTÃO:
o lembrete só passa a existir depois do Aprovar (jarvis/llm/ferramentas_propostas.py).
"""

from __future__ import annotations

import re
import unicodedata
from datetime import date, datetime, timedelta

from jarvis.local import lembrete_repetir
from jarvis.local.websearch import fold

_MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]
_SEMANA = ["segunda", "terca", "quarta", "quinta", "sexta", "sabado", "domingo"]  # mesma ordem de date.weekday()
_NUM = {"um": 1, "uma": 1, "dois": 2, "duas": 2, "tres": 3, "quatro": 4, "cinco": 5, "dez": 10, "quinze": 15, "vinte": 20, "trinta": 30}
_DIAS = "|".join(_SEMANA)
_GATILHO = re.compile(
    r"^(?:(?:ei|oi|ola)[\s,]+)?(?:jarvis[\s,:!.]+)?(?:por favor[\s,]+)?(?:(?:(?:voce|vc)\s+)?(?:pode|poderia|consegue)\s+)?"
    r"(?:me\s+(?:lembr(?:a|e|ar)|avis(?:a|e|ar))|(?:lembr(?:a|e|ar)|avis(?:a|e|ar))-me|"
    r"(?:(?:cri(?:a|e|ar)|adicion(?:a|e|ar)|coloqu?(?:a|e|ar)|faca|novo)\s+)?(?:um\s+)?(?:novo\s+)?lembrete(?!\s+(?:semanal|do instagram|de instagram)))"
    r"(?=[\s:,]|$)[\s:,]*")
_PRE = r"(?:(?:para|pra)\s+)?"
_RELATIVO = re.compile(rf"\b{_PRE}(?:em|daqui a|dentro de)\s+(?:(meia hora)|(\d{{1,3}}|{'|'.join(_NUM)})\s+(minutos?|min|horas?|h|dias?|semanas?))\b")
_DATA = [
    ("dias", re.compile(rf"\b{_PRE}(depois de amanha|amanha|hoje)\b")),
    ("dmy", re.compile(rf"\b{_PRE}(?:no\s+)?(?:dia\s+)?(\d{{1,2}})/(\d{{1,2}})(?:/(\d{{4}}))?\b")),
    ("mes", re.compile(rf"\b{_PRE}(?:no\s+)?(?:dia\s+)?(\d{{1,2}})\s+de\s+({'|'.join(_MESES)})(?:\s+de\s+(\d{{4}}))?\b")),
    ("dia", re.compile(rf"\b{_PRE}(?:no\s+)?dia\s+(\d{{1,2}})\b")),
    ("semana", re.compile(rf"(?:\b(?:para|pra|na|no|nesta|neste|nessa|nesse|esta|este|essa|esse)\s+(?:a\s+|o\s+)?(?:proxim[ao]\s+)?|\bproxim[ao]\s+|^)({_DIAS})"
                          r"(?:[- ]feira)?(?:\s+que vem)?\b(?!\s+(?:parcela|via|vez|etapa|fase|parte|prestacao|dose))")),
    ("semana", re.compile(r"\b(segunda|terca|quarta|quinta|sexta)[- ]feira(?:\s+que vem)?\b")),
    ("semana", re.compile(rf"\b({_DIAS})(?:\s+que vem)?(?=\s+as\s+\d|\s*$)")),
]
_TURNO = r"(?:\s+(?:da|de|a)\s+(?P<turno>manha|madrugada|tarde|noite))?"
# "às 3" sem "h" só é hora se a frase acaba ali ou segue para outra parte do pedido: "buscar as 3 crianças" não é hora.
_HORA = [
    re.compile(rf"\b{_PRE}(?:as|a|pelas)\s+(?P<h>\d{{1,2}})(?:\s*(?:h|:)\s*(?P<min>\d{{2}})(?:min)?|\s*h(?:oras?)?\b|\s+horas?\b|"
               rf"(?=\s*$|\s*,|\s+(?:e meia|d[aeo]|para|pra|que|hoje|amanha|depois|n[ao]|dia|proxim[ao]|{_DIAS})\b))(?P<meia>\s+e\s+meia)?(?![\d/%]){_TURNO}"),
    re.compile(rf"\b(?P<h>\d{{1,2}})(?:h(?P<min>\d{{2}})?|:(?P<min2>\d{{2}}))\b{_TURNO}"),
]
_PONTO = re.compile(r"\b(?:ao|a|as)\s+(meio[- ]dia|meia[- ]noite)\b")
_PARTE = re.compile(r"\b(?:de|pela|a|na)\s+(manha|tarde|noite)\b")
_PADRAO_PARTE = {"manha": 9, "tarde": 15, "noite": 20}
_HORA_PADRAO = 9  # no PC todo lembrete tem hora: sem ela, vale 9h do dia (o cartão mostra antes de aprovar)

ERROS = {
    "quando": "Para quando? Diga, por exemplo: \"me lembre de pagar a luz amanhã às 9h\" ou \"na sexta às 14h\".",
    "texto": "De que eu devo lembrar você? Diga, por exemplo: \"me lembre de beber água amanhã às 9h\".",
    "passou": "Esse dia ou horário já passou. Diga uma data no futuro.",
    "invalida": "Essa data ou hora não existe. Confira e diga de novo.",
    "longe": "Só consigo guardar lembretes para até um ano à frente.",
    "repetir": "Sei repetir todo dia, em dias da semana ou todo mês. Diga, por exemplo: \"me lembre de tomar o remédio todo dia às 8h\" ou \"toda segunda às 19h\".",
}


class _Frase:
    """A frase original e a versão sem acento andam juntas: o que se reconhece numa é retirado das duas."""

    def __init__(self, frase: str) -> None:
        self.original = re.sub(r"[.!?]+$", "", " ".join(unicodedata.normalize("NFC", frase).split()))
        self.baixo = fold(self.original)
        if len(self.baixo) != len(self.original):
            self.original = self.baixo

    def tirar(self, m: re.Match, por: str = " ") -> None:
        self.original = self.original[:m.start()] + por + self.original[m.end():]
        self.baixo = self.baixo[:m.start()] + por + self.baixo[m.end():]

    def pegar(self, regra: re.Pattern) -> re.Match | None:
        m = regra.search(self.baixo)
        if m:
            self.tirar(m)
        return m


def _data(ano: int, mes: int, dia: int) -> date | None:
    try:
        return date(ano, mes, dia)
    except ValueError:
        return None


def _ler_hora(f: _Frase) -> tuple[int, int] | str | None:
    ponto = f.pegar(_PONTO)
    if ponto:
        return (12, 0) if ponto[1].startswith("meio") else (24, 0)
    m = f.pegar(_HORA[0]) or f.pegar(_HORA[1])
    if not m:
        return None
    g = m.groupdict()
    h, minuto, turno = int(g["h"]), 30 if g.get("meia") else int(g["min"] or g.get("min2") or 0), g["turno"]
    if turno in ("tarde", "noite") and h < 12:
        h += 12
    elif turno == "noite" and h == 12:
        h = 24
    return "invalida" if h > 24 or minuto > 59 or (h == 24 and minuto and turno != "noite") else (h, minuto)


def _ler_dia(f: _Frase, agora: datetime, hora: tuple[int, int] | None) -> date | str | None:
    hoje = agora.date()
    for tipo, regra in _DATA:
        m = f.pegar(regra)
        if not m:
            continue
        if tipo == "dias":
            return hoje + timedelta(days={"hoje": 0, "amanha": 1}.get(m[1], 2))
        if tipo == "semana":
            # "na sexta às 14h" dito numa sexta de manhã é hoje; "na próxima sexta", ou com a hora já passada, é a da outra semana
            ainda_hoje = hora and not re.search("proxim|que vem", m[0]) and hora > (agora.hour, agora.minute)
            return hoje + timedelta(days=(_SEMANA.index(m[1]) - hoje.weekday()) % 7 or (0 if ainda_hoje else 7))
        if tipo == "dia":  # "dia 5": o próximo dia 5 que existir
            for k in range(4):
                achado = _data(hoje.year + (hoje.month - 1 + k) // 12, (hoje.month - 1 + k) % 12 + 1, int(m[1]))
                if achado and achado >= hoje:
                    return achado
            return "invalida"
        mes = int(m[2]) if tipo == "dmy" else _MESES.index(m[2]) + 1
        achado = _data(int(m[3]) if m[3] else hoje.year, mes, int(m[1]))
        if not m[3] and (not achado or achado < hoje):
            achado = _data(hoje.year + 1, mes, int(m[1]))
        return achado or "invalida"
    return None


def interpretar(frase: str, agora: datetime | None = None) -> dict | None:
    """None = não é pedido de lembrete; {"erro": ...} ou {"texto", "quando": datetime, "tem_hora", "repete"?} (ver lembrete_repetir.py)."""
    agora = agora or datetime.now()
    f = _Frase(str(frase))
    inicio = _GATILHO.match(f.baixo)
    if not inicio:
        return None
    f.tirar(inicio, "")
    repete, codigo = lembrete_repetir.ler(f.pegar), ""
    if repete and "erro" in repete:
        return repete
    hoje, dia, hora, momento = agora.date(), None, None, None
    rel = f.pegar(_RELATIVO)
    if rel:
        n, unidade = (30, "min") if rel[1] else (int(rel[2]) if rel[2].isdigit() else _NUM[rel[2]], rel[3])
        if unidade.startswith(("dia", "semana")):
            dia = hoje + timedelta(days=n * (7 if unidade.startswith("s") else 1))
        else:
            momento = (agora + timedelta(minutes=n * (60 if unidade.startswith("h") else 1))).replace(second=0, microsecond=0)
    if momento is None:
        hora = _ler_hora(f)
        if hora == "invalida":
            return {"erro": "invalida"}
        dia = dia or _ler_dia(f, agora, hora)
        if dia == "invalida":
            return {"erro": "invalida"}
        parte = None if hora else f.pegar(_PARTE)
        if parte:
            hora = (_PADRAO_PARTE[parte[1]], 0)
        hora = hora or (repete or {}).get("hora")
        if repete:  # a primeira vez: a partir do dia dito, ou de agora; sem hora, começa no próximo dia que valer
            codigo = lembrete_repetir.codigo(repete, dia or hoje)
            if dia and dia > hoje:
                antes = datetime.combine(dia, datetime.min.time()) - timedelta(milliseconds=1)
            else:
                antes = agora if hora else datetime.combine(hoje, datetime.min.time()) + timedelta(hours=23, minutes=59)
            momento = lembrete_repetir.proxima(codigo, antes, *(hora or (0, 0)))
        elif dia or hora:
            h, minuto = hora or (0, 0)
            momento = datetime.combine(dia or hoje, datetime.min.time()) + timedelta(hours=h, minutes=minuto)
            if not dia and momento <= agora:
                momento += timedelta(days=1)
    tem_hora = bool(hora) or bool(rel and not dia)
    texto = re.sub(r"^(?:[,:;-]\s*)?(?:(?:de|do|da|que|para|pra)\s+)?", "", " ".join(f.original.split()), flags=re.I)
    texto = re.sub(r"(?:[\s,;:-]+(?:de|para|pra|na|no|em|as|às))?[\s,;:-]*$", "", texto, flags=re.I)
    texto = re.sub(r"\s+a partir$", "", texto, flags=re.I).strip()
    if not texto:
        return {"erro": "texto"}
    if momento is None:
        return {"erro": "quando"} if re.match(r"(?:(?:de|para|pra)\s+)?[a-z]+r\b", f.baixo.strip()) else None
    if (momento <= agora) if tem_hora else (momento.date() < hoje):
        return {"erro": "passou"}
    if momento - agora > timedelta(days=366):
        return {"erro": "longe"}
    return {"texto": texto, "quando": momento, "tem_hora": tem_hora, **({"repete": codigo} if codigo else {})}


def responder(texto: str, agora: datetime | None = None) -> str:
    """Cria o cartão do lembrete (nada é salvo antes do Aprovar) e explica o que falta fazer."""
    from jarvis.llm import ferramentas_propostas as propostas

    agora = agora or datetime.now()
    pedido = interpretar(texto, agora)
    if pedido is None or "erro" in pedido:
        return ERROS[(pedido or {}).get("erro", "quando")]
    quando = pedido["quando"]
    repete = pedido.get("repete", "")
    if not pedido["tem_hora"]:
        quando = lembrete_repetir.proxima(repete, agora, _HORA_PADRAO) if repete else quando.replace(hour=_HORA_PADRAO)
        if quando <= agora:
            return "A que horas de hoje? Diga, por exemplo: \"me lembre de pagar a luz hoje às 18h\"."
    try:
        propostas.propor_lembrete(pedido["texto"], f"{quando:%Y-%m-%d %H:%M}", repete=repete)
    except ValueError as exc:
        return f"Não consegui preparar o lembrete: {exc}."
    padrao = "" if pedido["tem_hora"] else " (você não disse a hora, então coloquei 9h)"
    if repete:
        return (f"Deixei um cartão para você aprovar: lembrar de \"{pedido['texto']}\" {lembrete_repetir.texto(repete)} às {quando:%H:%M}{padrao}, "
                f"a partir de {quando:%d/%m/%Y}. O lembrete só vale depois do Aprovar.")
    return f"Deixei um cartão para você aprovar: lembrar de \"{pedido['texto']}\" em {quando:%d/%m/%Y às %H:%M}{padrao}. O lembrete só vale depois do Aprovar."
