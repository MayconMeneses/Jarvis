"""Pedidos do dia a dia sem IA: timer, lembretes guardados, gastos, listas, datas, conversões e o resumo de hoje.

`tipo` diz qual módulo cuida da frase (mesma ordem do celular, movel/js/dia-a-dia.js); MODULOS liga cada um ao motor local.
"""

from __future__ import annotations

import re
from datetime import datetime

from jarvis.local.dia import conversao, datas, gastos, lembretes, listas, timer

_HOJE = re.compile(r"o que (?:eu )?tenho (?:para|pra|de) (?:fazer )?hoje|o que tem (?:para|pra) (?:mim )?hoje|como (?:esta|e|vai ser|sera) (?:o )?meu dia|(?:o )?meu dia|resumo do (?:meu )?dia|(?:o )?que tenho (?:para|pra) hoje")
# "quanto gastei hoje?" sozinho pode ser uso de IA: quem decide é `uso_ou_gastos`, que olha se há gastos anotados.
_TALVEZ_IA = re.compile(r"quanto (?:eu )?(?:ja )?(?:gastei|gasto)(?: (?:hoje|(?:n?est[ae]|n?ess[ae]|na) semana|(?:n?este|n?esse|no) mes))?")
INTENCOES = ("hoje", "timer", "lembretes", "gastos", "lista", "datas", "conversao")


def tipo(texto: str) -> str | None:
    t = datas.simples(texto)
    if _HOJE.fullmatch(t):
        return "hoje"
    if timer.interpretar(texto):
        return "timer"
    if lembretes.interpretar(texto):
        return "lembretes"
    g = gastos.interpretar(texto)
    if g and not (g.get("vago") and _TALVEZ_IA.fullmatch(t)):
        return "gastos"
    if listas.interpretar(texto):
        return "lista"
    if datas.interpretar(texto):
        return "datas"
    return "conversao" if conversao.interpretar(texto) else None


def particular(texto: str) -> bool:
    """Gastos, listas e o resumo do dia: nem o pedido nem a resposta entram no diário ou no histórico que uma IA lê."""
    return tipo(texto) in ("gastos", "lista", "hoje") or gastos.interpretar(texto) is not None


def _memoria(cfg):
    from jarvis import memory_db

    return memory_db.open_memory(cfg)


def hoje(texto: str, cfg=None, agora: datetime | None = None) -> str:
    from jarvis.local import agenda_skills

    agora = agora or datetime.now()
    deste_dia = [x for x in lembretes.marcados(agora) if x["quando"][:10] == f"{agora:%Y-%m-%d}"]
    tarefas = listas.ler(_memoria(cfg), "tarefas")
    partes = [f"**{datas.por_extenso(agora.date())}**",
              "**Lembretes:**\n" + "\n".join(f"- {x['quando'][11:16]}: {x['texto']}" for x in deste_dia) if deste_dia else "Nenhum lembrete para o resto do dia.",
              "**Tarefas:**\n" + "\n".join(f"- {t}" for t in tarefas[:10]) + (f"\n- e mais {len(tarefas) - 10}" if len(tarefas) > 10 else "") if tarefas else "Nenhuma tarefa anotada."]
    try:
        partes.append("**Agenda:**\n" + agenda_skills.hoje(texto, cfg))
    except Exception as exc:  # agenda fora do ar não esconde o resto do dia
        partes.append(f"Não consegui ver a agenda agora: {exc}")
    return "\n\n".join(partes)


def uso_ou_gastos(texto: str, cfg=None) -> str:
    from jarvis.local import uso_skills

    g = gastos.interpretar(texto)
    if g and g.get("vago"):
        mem = _memoria(cfg)
        if gastos.ha_gastos(mem):
            return f"{gastos.responder(texto, mem)}\n\nPara ver o gasto com IA, diga: \"uso de IA\"."
    return uso_skills.responder(texto, cfg)


MODULOS = {"hoje": hoje, "timer": lambda t, c: timer.responder(t), "lembretes": lambda t, c: lembretes.responder(t), "gastos": lambda t, c: gastos.responder(t, _memoria(c)),
           "lista": lambda t, c: listas.responder(t, _memoria(c)), "datas": lambda t, c: datas.responder(t), "conversao": lambda t, c: conversao.responder(t), "uso_ia": uso_ou_gastos}
