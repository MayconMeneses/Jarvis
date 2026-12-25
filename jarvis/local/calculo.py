"""Contas em português, sem IA e sem internet: "15% de 240", "37 vezes 12", "raiz quadrada de 144", "200 menos 10%".

Leitor próprio (nunca eval). Mesma regra do celular (movel/js/calculo.js), com os casos em movel/testes/dados/basico.json.
"""

from __future__ import annotations

import math
import re

from jarvis.local.websearch import fold

_PREFIXO = re.compile(r"^(quantos? (e|eh|da|sao|fica|vale)|(me )?(calcul\w+|diga quanto (e|da))|qual (e |eh )?(o )?(resultado|valor) (de|da conta)|faca a conta( de)?)\s+")
_SINAL = re.compile(r"[*+^%×÷]|\d\s+x\s+\d|\b(vezes|mais|menos|dividido|raiz|elevado|ao quadrado|ao cubo|por cento)\b")
_PALAVRAS = [(re.compile(de), para) for de, para in (
    (r"\br\$\s*", " "), (r"\bpor cento\b", "%"), (r"\bao quadrado\b", "^2"), (r"\bao cubo\b", "^3"), (r"\belevado a\b", "^"),
    (r"\braiz( quadrada)? de\b", "r"), (r"\bdividido (por|para)\b", "/"), (r"\b(vezes|multiplicado por)\b", "*"), (r"\bmais\b", "+"), (r"\bmenos\b", "-"),
    (r"×", "*"), (r"÷", "/"), (r"\*\*", "^"), (r"(\d)\s*x\s*(?=[\d(])", r"\1*"), (r"%\s*d[eoa]\b", "%d"))]
_TOKEN = re.compile(r"\s*([0-9]+(?:\.[0-9]{3})+(?:,[0-9]+)?|[0-9]+(?:[.,][0-9]+)?|[-+*/^()%dr])")
_MILHAR = re.compile(r"[0-9]{1,3}(\.[0-9]{3})+(,[0-9]+)?")
LIMITE = 1e15


class _NaoEConta(Exception):
    pass


class _ContaInvalida(Exception):
    pass


def _numero(t: str) -> float:
    return float(t.replace(".", "").replace(",", ".") if _MILHAR.fullmatch(t) else t.replace(",", "."))


def _separar(expressao: str) -> list[str]:
    tokens, pos = [], 0
    while pos < len(expressao):
        m = _TOKEN.match(expressao, pos)
        if not m:
            raise _NaoEConta
        tokens.append(m[1])
        pos = m.end()
    return tokens


def _conferir(v) -> float:
    if isinstance(v, complex) or not math.isfinite(v) or abs(v) >= LIMITE:
        raise _ContaInvalida("Esse resultado é grande demais para eu calcular com segurança.")
    return v


class _Leitor:
    def __init__(self, tokens: list[str]) -> None:
        self.tokens, self.i = tokens, 0

    def _ver(self) -> str:
        return self.tokens[self.i] if self.i < len(self.tokens) else ""

    def _pegar(self) -> str:
        t = self._ver()
        self.i += 1
        return t

    def resolver(self) -> float:
        valor = self._soma()[0]
        if self.i != len(self.tokens):
            raise _NaoEConta
        return _conferir(valor)

    def _base(self) -> float:
        t = self._pegar()
        if t == "(":
            valor = self._soma()[0]
            if self._pegar() != ")":
                raise _NaoEConta
            return valor
        if t == "r":
            valor = self._sinal()
            if valor < 0:
                raise _ContaInvalida("Não existe raiz quadrada real de número negativo.")
            return math.sqrt(valor)
        if not t[:1].isdigit():
            raise _NaoEConta
        return _numero(t)

    def _sinal(self) -> float:
        if self._ver() == "-":
            self.i += 1
            return -self._sinal()
        return self._potencia()

    def _potencia(self) -> float:
        valor = self._base()
        if self._ver() != "^":
            return valor
        self.i += 1
        try:
            return _conferir(valor ** self._sinal())
        except (OverflowError, ZeroDivisionError):
            return _conferir(math.inf)

    def _porcento(self) -> tuple[float, bool]:
        """(valor, é porcentagem solta?): "15% de 240" vale 36; "15%" solto é marcado, para "200 menos 10%" descontar de 200."""
        valor = self._sinal()
        if self._ver() != "%":
            return valor, False
        self.i += 1
        if self._ver() != "d":
            return valor / 100, True
        self.i += 1
        return valor / 100 * self._porcento()[0], False

    def _produto(self) -> tuple[float, bool]:
        a = self._porcento()
        while self._ver() in ("*", "/"):
            op, b = self._pegar(), self._porcento()[0]
            if op == "/" and b == 0:
                raise _ContaInvalida("Não dá para dividir por zero.")
            a = _conferir(a[0] * b if op == "*" else a[0] / b), False
        return a

    def _soma(self) -> tuple[float, bool]:
        a = self._produto()
        while self._ver() in ("+", "-"):
            s, b = (1 if self._pegar() == "+" else -1), self._produto()
            a = _conferir(a[0] * (1 + s * b[0]) if b[1] and not a[1] else a[0] + s * b[0]), a[1] and b[1]
        return a


def formatar(v: float) -> str:
    inteiro, casas = f"{abs(v):.6f}".split(".")
    casas = casas.rstrip("0")
    texto = f"{int(inteiro):,}".replace(",", ".") + ("," + casas if casas else "")
    return "-" + texto if v < 0 and texto != "0" else texto


def calcular(texto: str) -> dict | None:
    """None = não é uma conta; {"valor": "36"} ou {"erro": "..."}."""
    t = re.sub(r"^((ei|oi|ola)[\s,]+)?jarvis[\s,:!.]+", "", fold(texto).strip())
    t = re.sub(r"[?!.=\s]+$", "", t)
    if not t or len(t) > 120:
        return None
    pedido = bool(_PREFIXO.match(t))
    t = _PREFIXO.sub("", t)
    # Sem "quanto é", "12/10" e "2026-12-24" são datas e "99999-8888" é telefone: só vale com sinal que não aparece neles.
    if not pedido and not _SINAL.search(t):
        return None
    for de, para in _PALAVRAS:
        t = de.sub(para, t)
    try:
        tokens = _separar(t.strip())
        if not any(x in "-+*/^%r" for x in tokens):
            return None
        return {"valor": formatar(_Leitor(tokens).resolver())}
    except _ContaInvalida as exc:
        return {"erro": str(exc)}
    except _NaoEConta:
        return None


def responder(texto: str) -> str | None:
    r = calcular(texto)
    return r and (r.get("erro") or f"O resultado é **{r['valor']}**.")
