"""Como chamar a pessoa ("me chame de Ana", "qual é o meu nome?", "esqueça meu nome") sem IA. Só vale se a frase INTEIRA for isso.

Mesma regra do celular (movel/js/nome-usuario.js), com os casos compartilhados em movel/testes/dados/basico.json.
"""

from __future__ import annotations

import re
import unicodedata

from jarvis import config as config_module
from jarvis.local.websearch import fold

_GUARDAR = re.compile(r"(?:(?:voce |vc )?pode |quero que (?:voce |vc ))?(?:me cham(?:a|e|ar) (?:so |apenas )?de|(?:o )?meu nome (?:e|eh)|(?:eu )?me chamo) (.+)")
_DIZER = re.compile(r"(?:(?:voce |vc )?(?:sabe |lembra )(?:qual (?:e |eh )?)?(?:o )?meu nome|qual (?:e |eh )?(?:o )?meu nome|como (?:e que )?(?:eu )?me chamo)")
_ESQUECER = re.compile(r"(?:esque(?:ca|ce|cer)|apag(?:a|ue|ar)) (?:o )?meu nome")
# "me chama de volta", "me chama de manhã", "meu nome é Ana e moro em Recife": não são (só) um nome.
_NAO_E_NOME = set("volta novo manha tarde noite madrugada hoje amanha quando qualquer nada nome que e eu voce vc nao mas moro um uma o a muito bem".split())
_LIGACAO = {"de", "da", "do", "das", "dos"}
_PALAVRA = re.compile(r"[^\W\d_](?:[^\W\d_]|['’-])*")


def _arrumar(palavras: list[str]) -> str:
    if any(p != p.lower() for p in palavras):
        return " ".join(palavras)
    return " ".join(p if i and p in _LIGACAO else p[0].upper() + p[1:] for i, p in enumerate(palavras))


def interpretar(texto: str) -> dict | None:
    limpo = " ".join(re.sub(r'[?!.,;:"“”]+', " ", unicodedata.normalize("NFC", texto or "")).split())
    limpo = re.sub(r"^(?:(?:ei|oi|ol[aá]) )?jarvis ", "", limpo, flags=re.I)
    limpo = re.sub(r"(?: por favor| jarvis)+$", "", limpo, flags=re.I)
    base = fold(limpo)
    if _DIZER.fullmatch(base):
        return {"acao": "dizer"}
    if _ESQUECER.fullmatch(base):
        return {"acao": "esquecer"}
    m = _GUARDAR.fullmatch(base)
    if not m:
        return None
    quantas = len(m[1].split(" "))
    palavras = limpo.split(" ")[-quantas:]
    if quantas > 4 or len(" ".join(palavras)) > 40 or any(not _PALAVRA.fullmatch(p) or fold(p) in _NAO_E_NOME for p in palavras):
        return None
    return {"acao": "guardar", "nome": _arrumar(palavras)}


def responder(texto: str, cfg) -> str | None:
    pedido = interpretar(texto)
    if not pedido:
        return None
    if pedido["acao"] == "dizer":
        return f"Você me pediu para te chamar de **{cfg.user_name}**." if cfg.user_name else 'Ainda não sei. Diga, por exemplo: "me chame de Ana".'
    cfg.user_name = pedido.get("nome", "")
    config_module.save(cfg)
    if not cfg.user_name:
        return "Pronto, não vou mais usar o seu nome."
    return f'Prazer, {cfg.user_name}! Vou te chamar assim. Para mudar, diga "me chame de" e o nome.'
