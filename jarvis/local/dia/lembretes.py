"""Ver e apagar os lembretes e despertadores marcados no PC. Mesma regra do celular (movel/js/lembretes.js)."""

from __future__ import annotations

import re
from datetime import datetime

from jarvis.local import lembrete_repetir
from jarvis.local.dia.datas import DIAS, simples
from jarvis.local.websearch import fold

_VER = re.compile(r"(?:(?:quais (?:sao )?|me mostr\w+ |mostr\w+ |list\w+ |ver? |que )?(?:os )?(?:meus )?lembretes(?: (?:eu )?tenho| pendentes| marcados)?|(?:eu )?tenho (?:algum )?lembretes?|lista (?:de|dos) (?:meus )?lembretes)")
_APAGAR = re.compile(r"(?:apag\w+|cancel\w+|exclu\w+|remov\w+|desmar\w+|delet\w+|tir\w+)\s+(?:o |os |a |todos os |todos os meus |todos |meu |meus |o meu )*(lembretes?|despertador(?:es)?|alarmes?)\b\s*(?:numero )?(?:(?:de|do|da|das|para|pra) )?(.*)")


def interpretar(texto: str) -> dict | None:
    t = simples(texto)
    if _VER.fullmatch(t):
        return {"acao": "ver"}
    if t == "confirmo apagar todos os lembretes":
        return {"acao": "tudo"}
    m = _APAGAR.fullmatch(t)
    return m and {"acao": "apagar", "alvo": m[2].strip(), "alarme": not m[1].startswith("lem"), "todos": bool(re.search(r"\btodos\b", t[:m.start(1)]))}


def _linha(x: dict) -> str:
    q = datetime.fromisoformat(x["quando"])
    quando = lembrete_repetir.texto(x["repete"]) if x.get("repete") else f"{DIAS[q.weekday()]}, {q:%d/%m}"
    return f"{quando} às {q:%H:%M}: {x['texto']}{' (despertador)' if x.get('tipo') == 'alarme' else ''}"


def marcados(agora: datetime) -> list[dict]:
    from jarvis.llm import ferramentas_propostas as guarda

    return sorted((x for x in guarda.pendentes(guarda.ler_lembretes(), agora) if x.get("tipo") != "timer"), key=lambda x: x["quando"])


def responder(texto: str, agora: datetime | None = None) -> str:
    from jarvis.llm import ferramentas_propostas as guarda
    from jarvis.proativo import relogio

    p, lista = interpretar(texto), marcados(agora or datetime.now())
    numerada = "\n".join(f"{n}. {_linha(x)}" for n, x in enumerate(lista, 1))
    if not lista and not p.get("alarme"):
        return "Você não tem nenhum lembrete marcado. Para criar: \"me lembre de pagar a luz amanhã às 9h\" ou \"me lembre do remédio todo dia às 8h\"."
    if p["acao"] == "ver":
        return f"**Seus lembretes:**\n{numerada}\nPara tirar um, diga: \"apagar lembrete 1\"."
    if p["acao"] == "tudo":
        guarda.remover({x["id"] for x in lista})
        return f"Apaguei {'1 lembrete' if len(lista) == 1 else f'os {len(lista)} lembretes'}:\n{numerada}"
    if p["alarme"]:  # "cancela o despertador" nunca mexe num lembrete comum
        if not p["alvo"] and relogio.silenciar():
            return "Pronto, parei o som. O que se repete continua marcado; para tirar de vez, diga \"apagar despertador\" de novo."
        if not any(x.get("tipo") == "alarme" for x in lista):
            return "Não há nenhum despertador marcado."
    if p["todos"]:
        return f"Você tem {len(lista)} marcado{'s' if len(lista) > 1 else ''}:\n{numerada}\nPara apagar tudo de uma vez, diga: \"confirmo apagar todos os lembretes\"."
    alvo = p["alvo"]
    if alvo.isdigit() and int(alvo):
        achados = lista[int(alvo) - 1:int(alvo)]
    else:
        achados = [x for x in lista if alvo in fold(_linha(x)) and (x.get("tipo") == "alarme" or not p["alarme"])]
    if len(achados) != 1:
        return f"{'Qual deles?' if achados or not alvo else 'Não achei esse lembrete.'} Diga o número, por exemplo \"apagar lembrete 1\":\n{numerada}"
    guarda.remover({achados[0]["id"]})
    return f"Apaguei o lembrete: {_linha(achados[0])}."
