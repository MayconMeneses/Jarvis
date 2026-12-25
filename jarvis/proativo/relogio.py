"""Relógio do timer e do despertador: espera até o segundo certo (o agendador passa só uma vez por minuto) e toca.

Foi a pessoa que pediu, então toca mesmo de noite e com os avisos proativos desligados. Lembretes comuns continuam no agendador.
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from datetime import datetime, timedelta

from jarvis.proativo import Aviso

log = logging.getLogger(__name__)
_novidade, _silencio, _tocando = threading.Event(), threading.Event(), threading.Event()
TOQUES = {"timer": 15, "alarme": 60}  # quantas vezes, uma por segundo e meio
ATRASO = timedelta(minutes=10)  # passou disso (PC desligado ou suspenso): avisa sem tocar


def acordar() -> None:
    """Há timer ou despertador novo: recalcula a espera."""
    _novidade.set()


def silenciar() -> bool:
    """Para o som. False = não havia nada tocando."""
    tocava = _tocando.is_set()
    _silencio.set()
    return tocava


def _bipe() -> None:
    import winsound

    winsound.Beep(880, 200)
    winsound.Beep(880, 200)


def tocar(vezes: int, bipe: Callable[[], None] = _bipe, pausa: float = 1.1) -> int:
    """Toca até `silenciar()` ou até o fim. Devolve quantas vezes tocou."""
    _silencio.clear()
    _tocando.set()
    try:
        for n in range(vezes):
            try:
                bipe()
            except Exception:  # sem placa de som, sem winsound: o aviso na tela sai do mesmo jeito
                log.info("não consegui tocar o som", exc_info=True)
                return n
            if _silencio.wait(pausa):
                return n + 1
        return vezes
    finally:
        _tocando.clear()


class Relogio:
    def __init__(self, entregar: Callable[[Aviso, bool], None], agora: Callable[[], datetime] = datetime.now, tocar=tocar) -> None:
        self._entregar, self._agora, self._tocar = entregar, agora, tocar
        self._parar = threading.Event()

    def tick(self) -> float:
        """Entrega o que venceu e devolve quantos segundos faltam para o próximo (no máximo 30)."""
        from jarvis.llm import ferramentas_propostas as guarda

        agora = self._agora()
        for item, quando in guarda.tirar_vencidos(agora, ("timer", "alarme")):
            tarde, alarme = agora - quando > ATRASO, item["tipo"] == "alarme"
            nome = item["texto"]
            texto = f"⏰ Despertador das {quando:%H:%M}: {nome}" if alarme else f"⏲️ Timer{'' if nome == 'timer' else ' de ' + nome} terminou"
            texto += f" (atrasado, era {quando:%d/%m às %H:%M})." if tarde else "."
            falar = texto.split(" ", 1)[1]
            if not tarde:  # o som primeiro e à parte: a fala ou uma resposta demorada não podem atrasar o despertador
                threading.Thread(target=self._tocar, args=(TOQUES[item["tipo"]],), daemon=True, name="jarvis-toque").start()
                texto += " Para parar o som, diga ou escreva \"parar o som\"."
            aviso = Aviso(f"relogio:{item['id']}:{quando.isoformat()}", texto, falar)
            threading.Thread(target=self._entregar, args=(aviso, not tarde), daemon=True, name="jarvis-aviso").start()
        faltas = [(datetime.fromisoformat(x["quando"]) - agora).total_seconds() for x in guarda.pendentes(guarda.ler_lembretes(), agora) if x.get("tipo")]
        return max(0.05, min([30.0, *faltas]))

    def start(self) -> None:
        def laco() -> None:
            espera = 1.0
            while not self._parar.is_set():
                _novidade.wait(espera)
                _novidade.clear()
                try:
                    espera = self.tick()
                except Exception:
                    log.warning("relógio falhou", exc_info=True)
                    espera = 30.0

        threading.Thread(target=laco, daemon=True, name="jarvis-relogio").start()

    def stop(self) -> None:
        self._parar.set()
        _novidade.set()
