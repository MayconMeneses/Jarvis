"""Regra dos lembretes criados por cartão aprovado (jarvis/llm/ferramentas_propostas.py): avisa quando chega a hora.

Timer e despertador não passam por aqui: precisam do segundo certo e tocam (ver relogio.py).
"""

from __future__ import annotations

from jarvis.proativo import Aviso, Contexto


def lembretes_vencidos(c: Contexto) -> Aviso | None:
    """O primeiro que venceu. `depois` o conclui, e o agendador pergunta de novo até não sobrar nenhum."""
    from jarvis.llm import ferramentas_propostas as propostas

    agora = c.agora.replace(tzinfo=None)
    for item in propostas.pendentes(propostas.ler_lembretes(), agora):
        quando, proxima = propostas.ultima_vez(item, agora)
        if item.get("tipo") or quando > agora:
            continue
        texto, id_ = str(item["texto"])[:propostas.MAX_TEXTO_LEMBRETE], str(item["id"])
        chave = f"lembrete:{id_}" + (f":{quando:%Y-%m-%dT%H:%M}" if proxima else "")  # o que repete tem uma chave por vez
        return Aviso(chave, f"⏰ Lembrete: {texto}", f"Lembrete: {texto}", voz=True, depois=lambda: propostas.concluir(id_, agora))
    return None
