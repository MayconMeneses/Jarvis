"""Cortesia e identidade ("quem é você", "obrigado", "tudo bem?") sem IA. Só vale se a frase INTEIRA for isso.

Mesma regra do celular (movel/js/cortesia.js), com os casos compartilhados em movel/testes/dados/basico.json.
"""

from __future__ import annotations

import re

from jarvis.local.websearch import fold

_REGRAS = [
    ("identidade", r"((e )?quem (e|eh) (voce|vc|tu)|quem (e|eh) (a |o )?jarvis|(o )?que (e|eh) (voce|vc)|qual (e |eh )?(o )?(seu|teu) nome|como (voce|vc) se chama)"),
    ("obrigado", r"(muito |mto )?((muito )?obrigad[oa]|brigad[oa]|valeu|vlw|agradecid[oa])( mesmo| demais| viu| por tudo| pela ajuda)*"),
    ("bem", r"(e (voce|vc) )?(tudo (bem|bom|certo|tranquilo)|como (voce|vc) (esta|ta|vai)|como vai( (voce|vc))?)( com (voce|vc))?( hoje)?"),
]
_RESPOSTAS = {
    "identidade": "Eu sou a **Jarvis**, sua assistente pessoal neste computador. Mesmo sem IA ligada eu faço contas, crio lembretes, "
                  "abro programas, digo a hora, o clima e as notícias e vejo sua agenda. Diga \"ajuda\" para ver exemplos.",
    "obrigado": "De nada! Quando precisar, é só chamar.",
    "bem": "Tudo certo por aqui! E com você? Se precisar de algo, é só dizer.",
}


def tipo(texto: str) -> str | None:
    base = " ".join(re.sub(r"[^a-z0-9\s]", " ", fold(texto)).split())
    sem_nome = re.sub(r" jarvis$", "", re.sub(r"^((ei|oi|ola) )?jarvis ", "", base))
    return next((nome for nome, regra in _REGRAS if re.fullmatch(regra, base) or re.fullmatch(regra, sem_nome)), None)


def responder(texto: str) -> str | None:
    return _RESPOSTAS.get(tipo(texto) or "")
