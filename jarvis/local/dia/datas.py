"""Datas, feriados e hora em outros lugares, sem internet. Mesma regra no celular (movel/js/dia-datas.js); casos em movel/testes/dados/dia.json."""

from __future__ import annotations

import re
import unicodedata
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from jarvis.local.dia.tabelas import LUGARES
from jarvis.local.websearch import fold

MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]
DIAS = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"]
_MES = [fold(m) for m in MESES]


def simples(texto: str) -> str:
    """Frase para casar com as regras: sem acento, sem "Jarvis", sem "por favor" e sem pontuação no fim."""
    t = " ".join(fold(unicodedata.normalize("NFC", str(texto))).split())
    t = re.sub(r"^por favor[\s,]+", "", re.sub(r"^(?:(?:ei|ok|oi|ola)[\s,]+)?(?:jarvis[\s,:!.]+)?", "", t))
    return re.sub(r"[\s,]+por favor$", "", re.sub(r"[\s.!?]+$", "", t))


def por_extenso(d: date) -> str:
    return f"{DIAS[d.weekday()]}, {d.day} de {MESES[d.month - 1]} de {d.year}"


def pascoa(ano: int) -> date:
    a, b, c = ano % 19, ano // 100, ano % 100
    h = (19 * a + b - b // 4 - (8 * b + 13) // 25 + 15) % 30
    l_ = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
    n = h + l_ - 7 * ((a + 11 * h + 22 * l_) // 451) + 114
    return date(ano, n // 31, n % 31 + 1)


def _domingo(ano: int, mes: int, ordem: int) -> date:
    p = date(ano, mes, 1)
    return p + timedelta(days=(6 - p.weekday()) % 7 + 7 * (ordem - 1))


def _fixo(mes: int, dia: int):
    return lambda a: date(a, mes, dia)


# (nome mostrado, como a pessoa chama, data no ano, tipo): "nacional" é feriado; "facultativo" depende da empresa ou da cidade; "comemorativa" não é feriado.
_DATAS = (
    ("Ano Novo", "ano novo|confraternizacao universal|primeiro dia do ano", _fixo(1, 1), "nacional"),
    ("Carnaval", "carnaval|terca de carnaval", lambda a: pascoa(a) - timedelta(days=47), "facultativo"),
    ("Sexta-feira Santa", "sexta-feira santa|sexta feira santa|sexta santa|paixao de cristo", lambda a: pascoa(a) - timedelta(days=2), "nacional"),
    ("Páscoa", "pascoa|domingo de pascoa", pascoa, "comemorativa"),
    ("Tiradentes", "tiradentes|dia de tiradentes", _fixo(4, 21), "nacional"),
    ("Dia do Trabalho", "dia do trabalho|dia do trabalhador", _fixo(5, 1), "nacional"),
    ("Dia das Mães", "dia das maes", lambda a: _domingo(a, 5, 2), "comemorativa"),
    ("Corpus Christi", "corpus christi", lambda a: pascoa(a) + timedelta(days=60), "facultativo"),
    ("Dia dos Namorados", "dia dos namorados", _fixo(6, 12), "comemorativa"),
    ("Dia dos Pais", "dia dos pais", lambda a: _domingo(a, 8, 2), "comemorativa"),
    ("Independência do Brasil", "independencia|independencia do brasil|dia da independencia|sete de setembro", _fixo(9, 7), "nacional"),
    ("Nossa Senhora Aparecida", "nossa senhora aparecida|dia de nossa senhora aparecida|dia das criancas", _fixo(10, 12), "nacional"),
    ("Finados", "finados|dia de finados", _fixo(11, 2), "nacional"),
    ("Proclamação da República", "proclamacao da republica", _fixo(11, 15), "nacional"),
    ("Dia da Consciência Negra", "consciencia negra|dia da consciencia negra", _fixo(11, 20), "nacional"),
    ("Véspera de Natal", "vespera de natal|vespera do natal", _fixo(12, 24), "comemorativa"),
    ("Natal", "natal|dia de natal", _fixo(12, 25), "nacional"),
    ("Véspera de Ano Novo", "vespera de ano novo|reveillon|virada do ano", _fixo(12, 31), "comemorativa"),
)


def feriados(ano: int) -> list[tuple[date, str, str]]:
    return sorted((quando(ano), nome, tipo) for nome, _, quando, tipo in _DATAS if tipo != "comemorativa")


def _existe(ano: int, mes: int, dia: int) -> date | None:
    try:
        return date(ano, mes, dia)
    except ValueError:
        return None


def ler_data(trecho: str, agora: datetime) -> dict | None:
    """ "o natal", "dia 10/01", "5 de maio de 2027", "amanha" => {"data", "nome"?}. Sem ano: a próxima vez (hoje conta). None = não é data."""
    t, hoje = re.sub(r"^(?:o|a|os|as)\s+", "", trecho.strip()), agora.date()
    solto = {"anteontem": -2, "ontem": -1, "hoje": 0, "amanha": 1, "depois de amanha": 2}
    if t in solto:
        return {"data": hoje + timedelta(days=solto[t])}
    m = re.fullmatch(r"(?:daqui a|em)\s+(\d{1,4})\s+(dias?|semanas?)", t)
    if m:
        return {"data": hoje + timedelta(days=int(m[1]) * (7 if m[2].startswith("s") else 1))}
    m = re.fullmatch(r"(?:dia\s+)?(\d{1,2})/(\d{1,2})(?:/(\d{4}))?", t) or re.fullmatch(
        rf"(?:dia\s+)?(\d{{1,2}})\s+de\s+({'|'.join(_MES)})(?:\s+(?:de\s+)?(\d{{4}}))?", t)
    if m:
        mes, dia = int(m[2]) if m[2].isdigit() else _MES.index(m[2]) + 1, int(m[1])
        if m[3]:
            return {"data": _existe(int(m[3]), mes, dia)}
        return {"data": next((x for k in range(9) if (x := _existe(hoje.year + k, mes, dia)) and x >= hoje), None)}
    m = re.fullmatch(r"(.+?)(?:\s+(?:de|em)\s+(\d{4})|\s+(?:deste|desse) ano)?", t)
    achado = next((d for d in _DATAS if m and m[1] in d[1].split("|")), None)
    if not achado:
        return None
    if m[2]:
        return {"data": achado[2](int(m[2])), "nome": achado[0]} if 1583 <= int(m[2]) <= 9998 else {"data": None}
    este = achado[2](hoje.year)
    if este < hoje and not (t.endswith("ano") and not re.search(r"do ano$", t)):
        este = achado[2](hoje.year + 1)
    return {"data": este, "nome": achado[0]}


def hora_no_lugar(lugar: str, agora: datetime) -> tuple[str, datetime] | None:
    achado = next((x for x in LUGARES if lugar in x[1].split("|")), None)
    try:
        return (achado[0], agora.astimezone(ZoneInfo(achado[2]))) if achado else None
    except ZoneInfoNotFoundError:
        return None


_HORA_LUGAR = re.compile(r"(?:que horas?(?: (?:sao|e|tem))?|horas?|hora atual|qual (?:e )?a hora(?: atual)?)(?: agora)? (?:em|no|na|nos|nas|la em|la no|la na) (.+?)(?: agora| neste momento)?")
_ATE = re.compile(r"(?:(?:quantos dias|quanto tempo) (?:que )?(?:faltam? )?(?:para|pra|pro|ate)|faltam? quantos dias (?:para|pra|pro|ate)|quanto (?:que )?falta (?:para|pra|pro)) (?:(?:chegar|chegarmos) (?:em |n?o |n?a )?)?(.+)")
_QUE_DIA = re.compile(r"(?:em )?que dia(?: da semana)? (?:e|eh|cai|sera|vai ser|vai cair|foi|caiu) (.+)|quando (?:e|eh|cai|sera|vai ser|vai cair|foi) (?:o |a )?(.+)")
_PROXIMO = re.compile(r"(?:(?:qual|quando) (?:e|sera|vai ser) o |qual o |quando tem |tem )?(?:proximos? )feriados?|(?:quais (?:sao )?)?os proximos feriados|quando (?:e|vai ser) feriado")
_LISTA = re.compile(r"(?:quais (?:sao )?(?:os )?|lista (?:de |dos )?|os )?feriados(?: nacionais)?(?: (?:de|em|do ano de) (\d{4})| (?:deste|desse|este) ano| do ano)?")
_E_FERIADO = re.compile(r"(hoje|amanha|depois de amanha) (?:e|eh|sera|vai ser) feriado|(?:e|tem) feriado (hoje|amanha|depois de amanha)")


def interpretar(texto: str, agora: datetime | None = None) -> dict | None:
    """None = não é pergunta de data; {"tipo", ...} já com tudo calculado."""
    agora, t = agora or datetime.now(), simples(texto)
    if m := _HORA_LUGAR.fullmatch(t):
        return {"tipo": "hora_lugar", "lugar": m[1].strip(), "achado": hora_no_lugar(m[1].strip(), agora)}
    if _PROXIMO.fullmatch(t):
        return {"tipo": "proximos"}
    if m := _LISTA.fullmatch(t):
        return {"tipo": "feriados", "ano": int(m[1] or agora.year)} if 1583 <= int(m[1] or agora.year) <= 9998 else None
    if m := _E_FERIADO.fullmatch(t):
        return {"tipo": "e_feriado", **ler_data(m[1] or m[2], agora)}
    if m := _ATE.fullmatch(t):
        r = ler_data(m[1], agora)
        return r and {"tipo": "ate", **r}
    m = _QUE_DIA.fullmatch(t)
    if not m or (m[1] or m[2]) == "hoje":
        return None
    r = ler_data(m[1] or m[2], agora)
    return r and {"tipo": "que_dia", **r}


_NOTA = {"facultativo": " (ponto facultativo: depende da empresa ou da cidade)", "nacional": ""}
_SO_NACIONAIS = "\nSó os nacionais: os da sua cidade e do seu estado não entram."


def _linha(f: tuple[date, str, str]) -> str:
    return f"- {f[0]:%d/%m/%Y}, {DIAS[f[0].weekday()]}: {f[1]}{_NOTA[f[2]]}"


def _distancia(n: int) -> str:
    return {0: "é hoje", 1: "é amanhã", -1: "foi ontem"}.get(n) or (f"faltam {n} dias" if n > 0 else f"foi há {-n} dias")


def responder(texto: str, agora: datetime | None = None) -> str | None:
    agora = agora or datetime.now()
    r, hoje = interpretar(texto, agora), agora.date()
    if r is None:
        return None
    if r["tipo"] == "hora_lugar":
        if not r["achado"]:
            return f"Não sei o fuso horário de \"{r['lugar']}\". Tente o país ou uma cidade grande, por exemplo: \"que horas são em Lisboa?\"."
        nome, la = r["achado"]
        n = (la.date() - hoje).days
        return f"Em {nome} são {la:%H:%M}" + (f" de {'amanhã' if n > 0 else 'ontem'}, {DIAS[la.weekday()]}" if n else "") + "."
    if r["tipo"] == "proximos":
        futuros = [f for f in feriados(hoje.year) + feriados(hoje.year + 1) if f[0] >= hoje][:5]
        return "**Próximos feriados:**\n" + "\n".join(map(_linha, futuros)) + _SO_NACIONAIS
    if r["tipo"] == "feriados":
        return f"**Feriados de {r['ano']}:**\n" + "\n".join(map(_linha, feriados(r["ano"]))) + _SO_NACIONAIS
    if not r["data"]:
        return "Essa data não existe. Confira e pergunte de novo."
    d, nome = r["data"], f"**{r['nome']}**: " if r.get("nome") else ""
    if r["tipo"] == "e_feriado":
        f = next((x for x in feriados(d.year) if x[0] == d), None)
        return (f"Sim: {por_extenso(d)} é {f[1]}{_NOTA[f[2]]}." if f else
                f"Não é feriado nacional ({por_extenso(d)}). Pode haver feriado da sua cidade ou do seu estado.")
    dist = _distancia((d - hoje).days)
    return f"{nome}{dist} ({por_extenso(d)})." if r["tipo"] == "ate" else f"{nome}{por_extenso(d)} ({dist})."
