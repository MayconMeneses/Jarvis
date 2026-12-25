"""Pedidos do dia a dia sem IA (jarvis/local/dia, lembrete_repetir e o relógio). Os casos são os MESMOS do celular: movel/testes/dados/dia.json."""

import json
import re
import threading
import time
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest

from jarvis import config, memory_db
from jarvis.llm import ferramentas_propostas as guarda
from jarvis.local import dia, lembrete_frase, lembrete_repetir
from jarvis.local.dia import conversao, datas, gastos, lembretes, listas, tabelas, timer
from jarvis.local.engine import LocalEngine
from jarvis.proativo import relogio
from jarvis.proativo.agendador import Agendador
from jarvis.pc import actions

RAIZ = Path(__file__).resolve().parents[1]
CASOS = json.loads((RAIZ / "movel/testes/dados/dia.json").read_text(encoding="utf-8"))
AGORA = datetime.fromisoformat(CASOS["agora"])


@pytest.fixture
def mem():
    return memory_db.open_memory(config.load())


def esperar(condicao, segundos=3.0) -> bool:
    fim = time.monotonic() + segundos
    while not condicao() and time.monotonic() < fim:
        time.sleep(0.01)
    return bool(condicao())


def _q(d: datetime, hora: bool = True) -> str:
    return f"{d:%Y-%m-%d %H:%M}" if hora else f"{d:%Y-%m-%d}"


def test_repeticao_frase_primeira_vez_e_seguintes():
    for frase, texto, quando, tem_hora, repete in CASOS["repete"]:
        r = lembrete_frase.interpretar(frase, AGORA)
        assert [r["texto"], _q(r["quando"], r["tem_hora"]), r["tem_hora"], r["repete"]] == [texto, quando, tem_hora, repete], frase
    for codigo, de, para in CASOS["proxima"]:
        d = datetime.fromisoformat(de)
        assert _q(lembrete_repetir.proxima(codigo, d, d.hour, d.minute)) == para, (codigo, de)
    assert not any(map(lembrete_repetir.valida, ("", "semanal:7", "mensal:32", "mensal:0", "diario\n", "semanal:", None)))


def test_timer_e_despertador():
    for frase, segundos, texto in CASOS["timers"]:
        assert timer.interpretar(frase, AGORA) == {"acao": "timer", "segundos": segundos, "texto": texto}, frase
    for frase, texto, quando, repete in CASOS["alarmes"]:
        r = timer.interpretar(frase, AGORA)
        assert (r["acao"], r["pedido"]["texto"], _q(r["pedido"]["quando"]), r["pedido"].get("repete", "")) == ("alarme", texto, quando, repete), frase


def test_respostas_iguais_as_do_celular(mem):
    fuso = AGORA.replace(tzinfo=ZoneInfo("America/Sao_Paulo"))
    for frase, resposta in CASOS["datas"]:
        assert datas.responder(frase, fuso) == resposta, frase
    for frase, resposta in CASOS["conversoes"]:
        assert conversao.responder(frase) == resposta, frase
    for frase, valor, de, para in CASOS["moedas"]:
        assert conversao.interpretar(frase) == {"moeda": True, "valor": valor, "de": de, "para": para}, frase
    for frase, resposta in CASOS["listas"]:
        assert listas.responder(frase, mem) == resposta, frase
    for frase, resposta in CASOS["gastos"]:
        assert gastos.responder(frase, mem, AGORA) == resposta, frase


def test_tabelas_iguais_as_do_celular():
    js = "".join((RAIZ / "movel/js" / f).read_text(encoding="utf-8") for f in ("dia-datas.js", "dia-conversao.js"))
    assert [list(x) for x in tabelas.LUGARES] == [list(x) for x in re.findall(r'\["([^"]+)", "([^"]+)", "([A-Z][A-Za-z_]+/[A-Za-z_/]+)"\]', js)]
    assert [x[1] for x in tabelas.UNIDADES] == [x[1] for x in re.findall(r'\["(\w+)", "([^"]+)", (?:[\d.e]+|"\w"), "[^"]+"\]', js)]
    assert [x[0] for x in tabelas.MOEDAS] == re.findall(r'\["([A-Z]{3})", "', js)
    for _, _, fuso in tabelas.LUGARES:
        ZoneInfo(fuso)


def test_o_que_nao_e_do_dia_a_dia_fica_de_fora():
    for frase in CASOS["nao"]:
        assert dia.tipo(frase) is None, frase


def test_cotacao_mostra_a_data_e_admite_falha():
    certa = {"date": "2026-12-24", "rates": {"BRL": 5.6492}}
    assert "**56,49 reais**" in (r := conversao.responder("quanto é 10 dólares em reais", lambda de, para: certa)) and "24/12/2026" in r

    def cai(de, para):
        raise OSError("sem rede")
    for ruim in (cai, lambda de, para: {}, lambda de, para: {"date": "2026-12-24", "rates": {"BRL": -1}}, lambda de, para: {"date": "x", "rates": {"BRL": 5}}):
        assert "Não consegui ver a cotação" in conversao.responder("dólar hoje", ruim)


def _agendador(mem, relogio_, proativo=True):
    entregues = []
    cfg = SimpleNamespace(proativo=proativo, proativo_voz=False, proativo_hora=7, projetos={})
    return Agendador(lambda: cfg, mem, lambda a, falar: entregues.append((a.texto, falar)), lambda: 10, agora=lambda: relogio_["agora"]), entregues


def test_dois_lembretes_vencidos_saem_os_dois_e_nao_repetem(mem):
    guarda.adicionar("primeiro", AGORA - timedelta(minutes=5), agora=AGORA)
    guarda.adicionar("segundo", AGORA - timedelta(minutes=1), agora=AGORA)
    rel = {"agora": AGORA}
    ag, saiu = _agendador(mem, rel)
    ag.tick(); ag.tick()
    assert [t for t, _ in saiu] == ["⏰ Lembrete: primeiro", "⏰ Lembrete: segundo"]
    assert guarda.pendentes(guarda.ler_lembretes(), AGORA) == []  # avisado não ocupa vaga


def test_lembrete_antigo_ja_avisado_pela_versao_anterior_nao_prende_os_outros(mem):
    guarda.gravar_lembretes([{"id": "velho", "texto": "velho", "quando": "2026-12-24T19:00", "avisado": False}, {"id": "novo", "texto": "novo", "quando": "2026-12-24T19:59", "avisado": False}])
    mem.set_meta("proativo:lembrete:velho", "2026-12-24T19:00:10")
    ag, saiu = _agendador(mem, {"agora": AGORA})
    ag.tick()
    assert [t for t, _ in saiu] == ["⏰ Lembrete: novo"]


def test_lembrete_que_repete_avisa_uma_vez_por_dia_mesmo_com_os_avisos_desligados(mem):
    guarda.adicionar("tomar remédio", datetime(2026, 12, 25, 8), repete="diario", agora=AGORA)
    rel = {"agora": datetime(2026, 12, 25, 8, 0, 30)}
    ag, saiu = _agendador(mem, rel, proativo=False)
    ag.tick(); ag.tick()
    assert len(saiu) == 1 and guarda.ler_lembretes()[0]["quando"] == "2026-12-26T08:00"
    rel["agora"] = datetime(2026, 12, 30, 9)  # PC desligado quatro dias: um aviso só
    ag.tick(); ag.tick()
    assert len(saiu) == 2 and guarda.ler_lembretes()[0]["quando"] == "2026-12-31T08:00"


def test_cartao_do_lembrete_que_repete(mem):
    r = lembrete_frase.responder("me lembre de tomar remédio todo dia às 8h")
    assert "todo dia às 08:00" in r and "Aprovar" in r and guarda.ler_lembretes() == []
    (cartao,) = [a for a in actions.ActionStore().pending_since(0) if a.kind == "criar_lembrete"]
    assert cartao.params["repete"] == "diario" and "todo dia" in cartao.descricao
    assert "todo dia" in guarda.executar_cartao(cartao) and guarda.ler_lembretes()[0]["repete"] == "diario"
    cartao.params["repete"] = "sempre"  # arquivo da ação alterado por fora
    with pytest.raises(ValueError):
        guarda.executar_cartao(cartao)


def test_ver_e_apagar_na_duvida_pergunta():
    def marcar():
        for texto, d, rep in (("pagar a luz", 25, ""), ("pagar a água", 28, ""), ("remédio", 25, "diario")):
            guarda.adicionar(texto, datetime(2026, 12, d, 9), repete=rep, agora=AGORA)
    assert "nenhum lembrete" in lembretes.responder("meus lembretes", AGORA)
    marcar()
    assert re.search(r"1\. .*luz\n2\. todo dia às 09:00: remédio\n3\. .*água", lembretes.responder("quais são meus lembretes?", AGORA))
    for frase in ("apagar lembrete de pagar", "apaga o lembrete", "apagar lembrete 9", "apagar lembrete 0", "apaga todos os lembretes"):
        lembretes.responder(frase, AGORA)
    assert len(guarda.ler_lembretes()) == 3
    assert "pagar a luz" in lembretes.responder("cancela o lembrete da luz", AGORA)
    assert "Apaguei os 2" in lembretes.responder("confirmo apagar todos os lembretes", AGORA) and guarda.ler_lembretes() == []


def test_relogio_toca_no_segundo_certo_e_de_noite():
    entregues, tocou = [], threading.Event()
    rel = {"agora": datetime(2026, 12, 24, 23, 0, 0, 500_000)}
    r = relogio.Relogio(lambda a, falar: entregues.append((a.texto, falar)), lambda: rel["agora"], tocar=lambda vezes: tocou.set())
    timer.responder("timer de 10 segundos para o ovo", rel["agora"])
    timer.responder("me acorda às 6h", rel["agora"])
    assert 9.9 < r.tick() <= 10 and entregues == []
    rel["agora"] += timedelta(seconds=10)
    r.tick(); r.tick()
    assert tocou.wait(2) and esperar(lambda: entregues)
    assert len(entregues) == 1 and entregues[0][0].startswith("⏲️ Timer de ovo terminou.") and "parar o som" in entregues[0][0] and entregues[0][1]
    rel["agora"] = datetime(2026, 12, 25, 6, 0, 1)
    r.tick()
    assert esperar(lambda: len(entregues) == 2) and entregues[-1][0].startswith("⏰ Despertador das 06:00: acordar.")
    tocou.clear()
    timer.responder("me acorda às 7h", rel["agora"])
    rel["agora"] = datetime(2026, 12, 25, 9)  # PC suspenso: avisa, sem tocar
    r.tick()
    assert esperar(lambda: len(entregues) == 3) and "atrasado" in entregues[-1][0] and entregues[-1][1] is False and not tocou.wait(0.2)


def test_toque_para_quando_pedem():
    bipes = []
    assert relogio.tocar(5, lambda: bipes.append(1) or (len(bipes) == 2 and relogio.silenciar()), 0.01) == 2
    timer.responder("timer de 5 minutos", AGORA)
    assert "Cancelei o timer" in timer.responder("cancelar timer", AGORA) and guarda.ler_lembretes() == []


def test_motor_responde_sem_ia_e_sem_roubar_outros_pedidos(mem):
    motor = LocalEngine()
    assert "leite" in motor.handle("adiciona leite na lista de compras") and motor.is_direct_command("gastei 30 no mercado e na feira")
    assert motor.classify("me avisa em 10 minutos")[0] == "timer" and motor.classify("me avisa em 10 minutos de tirar o bolo")[0] == "lembrete"
    antes = motor.handle("quanto gastei este mês?")
    motor.handle("gastei 30 no mercado")
    depois = motor.handle("quanto gastei este mês?")
    assert "R$ 30,00" not in antes and "R$ 30,00" in depois and "uso de IA" in depois
    motor.handle("nova tarefa: lavar o carro")
    assert "lavar o carro" in motor.handle("o que tenho para hoje?")


def test_gastos_e_listas_nao_vao_para_a_ia(mem):
    from jarvis.conversa import rag
    from jarvis.llm import contexto, ferramentas_dados
    from jarvis.mcp_tools import notes_tools

    mem.put("Gastos/2026-12", "- 2026-12-24 R$ 30,00 mercado", "gasto")
    mem.put("Lembranças/mercado", "gosto do mercado do bairro", "lembranca")
    do_mcp = str(notes_tools.buscar_notas("mercado")) + "".join(str(notes_tools.ler_nota(r)) for r in ("Gastos/2026-12", "/Gastos/2026-12", " Gastos/2026-12.md"))
    tudo = "".join(rag.notas(mem, "mercado", False) + contexto.memoria("mercado", config.load())) + ferramentas_dados.buscar_notas("mercado") + do_mcp
    assert "30,00" not in tudo and mem.search("mercado")[0]["nota"]  # a própria Jarvis continua achando
    assert "bairro" in ferramentas_dados.buscar_notas("mercado")


def test_cancelar_despertador_nunca_apaga_lembrete_comum():
    guarda.adicionar("remédio", datetime(2026, 12, 25, 8), repete="diario", agora=AGORA)
    for frase in ("cancela o despertador", "apagar alarme", "apaga o despertador do remédio"):
        assert "nenhum despertador" in lembretes.responder(frase, AGORA)
    timer.responder("me acorda às 6h", AGORA)
    assert "acordar" in lembretes.responder("cancela o despertador", AGORA)
    assert [x["texto"] for x in guarda.ler_lembretes()] == ["remédio"]


def test_parar_o_som_nao_mexe_nos_timers_nem_na_repeticao():
    timer.responder("timer de 5 minutos", AGORA)
    timer.responder("me acorda às 6h todo dia", AGORA)
    for frase in ("parar o som", "desliga o despertador", "para o despertador", "parar alarme"):
        assert timer.interpretar(frase) == {"acao": "silenciar"} and "nada tocando" in timer.responder(frase, AGORA), frase
    for frase in ("desliga o despertador", "cancela o despertador"):  # tocando: só cala
        t = threading.Thread(target=relogio.tocar, args=(200, lambda: None, 0.05))
        t.start()
        assert esperar(relogio._tocando.is_set)
        resposta = (timer if "desliga" in frase else lembretes).responder(frase, AGORA)
        t.join(2)
        assert "parei o som" in resposta and not t.is_alive()
    assert len(guarda.ler_lembretes()) == 2


def test_agendador_liga_o_relogio_e_o_desliga(mem, monkeypatch):
    toques = []
    monkeypatch.setattr(relogio, "_bipe", lambda: None)
    ag, saiu = _agendador(mem, {"agora": None})
    ag._agora = datetime.now
    ag._relogio = relogio.Relogio(ag._entregar, tocar=toques.append)
    ag.start()
    try:
        timer.responder("timer de 1 segundo")
        assert esperar(lambda: saiu and toques, 6) and "Timer" in saiu[0][0]
    finally:
        ag.stop()
    assert esperar(lambda: not any(t.name == "jarvis-relogio" for t in threading.enumerate()))


def test_gasto_nao_chega_a_ia_pela_conversa_nem_pelo_diario(mem):
    from jarvis.brains.base import Answer
    from jarvis.chat import Conversation

    recebido = []

    class Roteador:
        def ask(self, mensagens, sistema=""):
            recebido.append(json.dumps(mensagens, ensure_ascii=False))
            return Answer(LocalEngine().handle(mensagens[-1]["content"]), "teste")
    c = Conversation(Roteador(), "sistema")
    assert "987,65" in c.ask("gastei 987,65 na clínica Zeta").text
    c.ask("adiciona pomada Zeta na lista de compras")
    c.ask("quanto gastei este mês?")
    c.ask("me conta uma curiosidade")
    assert "987" not in recebido[-1] and "Zeta" not in recebido[-1] and "curiosidade" in recebido[-1]
    fonte = (RAIZ / "jarvis/ui/api.py").read_text(encoding="utf-8")
    assert 'if dia.particular(text) else f"Pedido:' in fonte
