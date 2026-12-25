"""Timer e despertador no PC. Moram no mesmo arquivo dos lembretes (com "tipo") e tocam pelo relógio de jarvis/proativo/relogio.py,
com a Jarvis aberta. Mesma regra de entendimento do celular (movel/js/dia-timer.js)."""

from __future__ import annotations

import math
import re
from datetime import datetime, timedelta

from jarvis.local import lembrete_frase, lembrete_repetir
from jarvis.local.dia.datas import por_extenso, simples
from jarvis.local.dia.listas import trecho_original

MAX_TIMERS, MAX_S = 10, 24 * 3600
_N = {"um": 1, "uma": 1, "dois": 2, "duas": 2, "tres": 3, "quatro": 4, "cinco": 5, "seis": 6, "sete": 7, "oito": 8, "nove": 9, "dez": 10,
      "quinze": 15, "vinte": 20, "trinta": 30, "quarenta": 40}
_NUM = rf"(?:\d{{1,4}}|{'|'.join(_N)})"
_PARTE = rf"(?:meia hora|{_NUM}\s*(?:segundos?|seg|s|minutos?|min|m|horas?|h)\b)"
_DURACAO = rf"({_PARTE}(?:(?:\s*,\s*|\s+e\s+|\s*)(?:{_PARTE}|mei[ao]\b|\d{{1,2}}\b))*)"
_VERBO = r"(?:(?:cri|coloc|poe|ponh|bot|inici|ativ|lig|marc|marqu|program|defin|faz|faca|comec)\w*\s+)?"
_TIMER = re.compile(rf"{_VERBO}(?:um |o )?(?:timer|cronometro|temporizador|contagem(?: regressiva)?)\s+(?:de |para |pra |em |com )?{_DURACAO}(?:\s+(?:para|pra|de|do|da)\s+(?:o |a )?(.+))?")
_AVISA = re.compile(rf"me (?:avis\w+|cham\w+) (?:em|daqui a|dentro de) {_DURACAO}")
_VER = re.compile(r"quanto (?:tempo )?falta (?:no|do|para o|pro) (?:timer|cronometro|temporizador)|(?:ver |mostr\w+ |quais (?:sao )?)?(?:os )?(?:meus )?timers?(?: ativos)?|como (?:esta|ta) o timer")
_PARAR = re.compile(r"(?:par[ae]|parar|deslig\w+|cancel\w+|apag\w+|encerr\w+|remov\w+)\s+(?:o |os |todos os )?(?:timers?|cronometro|temporizador|contagem(?: regressiva)?)")
_SILENCIAR = re.compile(r"(?:par[ae]|parar|deslig\w+|silenci\w+|cal[ae]|cancel\w+|tir\w+)\s+(?:o |a |de tocar o )?(?:som|barulho|toque)|(?:par[ae]|parar|deslig\w+|silenci\w+)\s+(?:o |os |de tocar o )?(?:despertador|alarme)")
_ALARME = re.compile(rf"(?:me\s+(?:acord|despert)\w*|{_VERBO}(?:um |o )?(?:despertador|alarme))\b\s*(.*)")
_PEDE = re.compile(r"me |(?:cri|coloc|poe|ponh|bot|ativ|lig|marc|marqu|program)")
_PEDACO = re.compile(rf"meia hora|({_NUM})\s*(segundos?|seg|s|minutos?|min|m|horas?|h)\b|\bmei[ao]\b|\b\d{{1,2}}\b")


def _duracao(t: str) -> int:
    total, ultima = 0.0, 0
    for m in _PEDACO.finditer(t):
        if m[0] == "meia hora":
            total += 1800
        elif m[1]:
            ultima = 3600 if m[2][0] == "h" else 60 if m[2][0] == "m" else 1
            total += (_N.get(m[1]) or int(m[1])) * ultima
        else:  # "1 hora e meia", "1h30"
            total += ultima / 2 if m[0].startswith("mei") else int(m[0]) * ultima / 60
    return math.floor(total + 0.5)


def interpretar(texto: str, agora: datetime | None = None) -> dict | None:
    """None = não é timer nem despertador; {"acao": "timer", "segundos", "texto"} | "ver" | "parar" | {"acao": "alarme", "pedido"}."""
    s = simples(texto)
    t = re.sub(r"(\d)h(\d{1,2})\b", r"\1h \2", s)
    if _VER.fullmatch(t):
        return {"acao": "ver"}
    if _SILENCIAR.fullmatch(t):
        return {"acao": "silenciar"}
    if _PARAR.fullmatch(t):
        return {"acao": "parar"}
    m = _TIMER.fullmatch(t)
    if m or (a := _AVISA.fullmatch(t)):
        return {"acao": "timer", "segundos": _duracao((m or a)[1]), "texto": trecho_original(texto, m[2], True)[:60] if m and m[2] else ""}
    a = _ALARME.fullmatch(s)
    if not a or (not a[1] and not _PEDE.match(s)):
        return None
    return {"acao": "alarme", "pedido": lembrete_frase.interpretar(f"me lembre de acordar {a[1]}", agora) or {"erro": "quando"}}


def duracao_texto(s: int) -> str:
    partes = [f"{n} {u}{'s' if n > 1 else ''}" for n, u in ((s // 3600, "hora"), (s % 3600 // 60, "minuto"), (s % 60, "segundo")) if n]
    return ", ".join(partes[:-1]) + " e " + partes[-1] if len(partes) > 1 else (partes or ["0 segundos"])[0]


_QUE_HORAS = "A que horas? Diga, por exemplo: \"me acorda às 7h\" ou \"despertador às 6h30 de segunda a sexta\"."


SEM_SOM = "Não há nada tocando agora. Para tirar um despertador marcado, diga: \"apagar despertador\". Para um timer: \"cancelar timer\"."


def responder(texto: str, agora: datetime | None = None) -> str | None:
    from jarvis.llm import ferramentas_propostas as guarda
    from jarvis.proativo import relogio

    agora = agora or datetime.now()
    p = interpretar(texto, agora)
    if p is None:
        return None
    if p["acao"] == "silenciar":
        return "Pronto, parei o som." if relogio.silenciar() else SEM_SOM
    if p["acao"] == "alarme":
        pedido = p["pedido"]
        if "erro" in pedido or not pedido["tem_hora"]:
            return _QUE_HORAS if pedido.get("erro", "quando") in ("quando", "texto") else lembrete_frase.ERROS[pedido["erro"]]
        try:
            guarda.adicionar(pedido["texto"][:guarda.MAX_TEXTO_LEMBRETE], pedido["quando"], tipo="alarme", repete=pedido.get("repete", ""), agora=agora)
        except ValueError as exc:
            return f"Não consegui: {exc}."
        relogio.acordar()
        vez = f"{por_extenso(pedido['quando'].date())}, às {pedido['quando']:%H:%M}"
        quando = f" {lembrete_repetir.texto(pedido['repete'])}. A primeira vez é {vez}" if pedido.get("repete") else f" para {vez}"
        return f"Combinado! Despertador{quando}. Ele toca no PC com a Jarvis aberta e o computador ligado (não em suspensão)."
    ativos = [x for x in guarda.pendentes(guarda.ler_lembretes(), agora) if x.get("tipo") == "timer"]
    if p["acao"] == "ver":
        def linha(x: dict) -> str:
            resta = max(1, math.ceil((datetime.fromisoformat(x["quando"]) - agora).total_seconds()))
            return f"faltam {duracao_texto(resta)}" + (f" ({x['texto']})" if x["texto"] != "timer" else "")
        return f"**Timers:** {'; '.join(map(linha, ativos))}." if ativos else "Nenhum timer ligado. Diga, por exemplo: \"timer de 5 minutos\"."
    if p["acao"] == "parar":
        guarda.remover({x["id"] for x in ativos})
        relogio.silenciar()
        return f"Cancelei {f'os {len(ativos)} timers' if len(ativos) > 1 else 'o timer'}." if ativos else "Nenhum timer ligado."
    if not 1 <= p["segundos"] <= MAX_S:
        return "O timer pode ir de 1 segundo a 24 horas."
    if len(ativos) >= MAX_TIMERS:
        return f"Já há {MAX_TIMERS} timers ligados. Diga \"cancelar timer\" para recomeçar."
    fim = agora + timedelta(seconds=p["segundos"])
    guarda.adicionar(p["texto"] or "timer", fim, tipo="timer", agora=agora)
    relogio.acordar()
    return f"Timer de {duracao_texto(p['segundos'])}{' (' + p['texto'] + ')' if p['texto'] else ''} ligado: toca às {fim:%H:%M}. Deixe a Jarvis aberta."
