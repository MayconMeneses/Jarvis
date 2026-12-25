"""Cortesia, identidade, contas e lembretes sem IA: os mesmos casos do celular (movel/testes/dados/basico.json)."""

import json
from datetime import datetime
from pathlib import Path

import pytest

from jarvis.local import calculo, cortesia, lembrete_frase
from jarvis.local.engine import LocalEngine

CASOS = json.loads((Path(__file__).parents[1] / "movel/testes/dados/basico.json").read_text(encoding="utf-8"))
AGORA = datetime.fromisoformat(CASOS["agora"])


@pytest.mark.parametrize("tipo,frase", [(t, f) for t, fs in CASOS["cortesia"].items() for f in fs])
def test_cortesia(tipo, frase):
    assert cortesia.tipo(frase) == (None if tipo == "nenhuma" else tipo)


@pytest.mark.parametrize("frase,esperado", CASOS["contas"])
def test_contas(frase, esperado):
    assert calculo.calcular(frase) == {"valor": esperado}


def test_contas_com_erro_e_o_que_nao_e_conta():
    for frase in CASOS["contas_erro"]:
        assert calculo.calcular(frase)["erro"], frase
    for frase in CASOS["contas_nao"]:
        assert calculo.calcular(frase) is None, frase


@pytest.mark.parametrize("frase,texto,quando,tem_hora", CASOS["lembretes"])
def test_lembretes(frase, texto, quando, tem_hora):
    r = lembrete_frase.interpretar(frase, AGORA)
    assert (r["texto"], f"{r['quando']:%Y-%m-%d %H:%M}"[:16 if r["tem_hora"] else 10], r["tem_hora"]) == (texto, quando, tem_hora)


def test_lembretes_com_erro_e_o_que_nao_e_lembrete():
    for erro, frases in CASOS["lembretes_erro"].items():
        for frase in frases:
            assert lembrete_frase.interpretar(frase, AGORA) == {"erro": erro}, frase
    for frase in CASOS["lembretes_nao"]:
        assert lembrete_frase.interpretar(frase, AGORA) is None, frase


def test_o_motor_responde_e_o_lembrete_so_vira_cartao(monkeypatch, tmp_path):
    from jarvis.llm import ferramentas_propostas as propostas
    from jarvis.pc import actions

    salvos = []
    monkeypatch.setattr(actions.ActionStore, "save", lambda self, acao: salvos.append(acao))
    monkeypatch.setattr(propostas, "arquivo_lembretes", lambda: tmp_path / "lembretes.json")
    motor = LocalEngine()
    assert "Eu sou a **Jarvis**" in motor.handle("quem é você?") and "De nada" in motor.handle("obrigado")
    assert motor.handle("quanto é 15% de 240") == "O resultado é **36**."
    assert motor.is_direct_command("quanto é 37 vezes 12") and motor.is_direct_command("me lembra de beber água amanhã às 9h")
    assert not motor.is_direct_command("obrigado")  # com IA ligada, a conversa continua com ela
    resposta = motor.handle("me lembra de beber água amanhã às 9h")
    assert "cartão" in resposta and "às 09:00" in resposta and "depois do Aprovar" in resposta
    assert [(a.kind, a.params["texto"], a.params["quando"][-5:]) for a in salvos] == [("criar_lembrete", "beber água", "09:00")]
    assert not (tmp_path / "lembretes.json").exists()  # nada é criado sem o Aprovar
    assert "coloquei 9h" in motor.handle("me lembre de pagar a luz amanhã")
    assert motor.classify("lembre que a entrega é na sexta")[0] == "lembrar"  # continua sendo memória


def test_nome_guarda_o_que_a_pessoa_disser():
    from jarvis.local import nome_usuario

    for frase, nome in CASOS["nomes"]:
        assert nome_usuario.interpretar(frase) == {"acao": "guardar", "nome": nome}, frase
    for acao in ("dizer", "esquecer"):
        for frase in CASOS[f"nomes_{acao}"]:
            assert nome_usuario.interpretar(frase) == {"acao": acao}, frase
    for frase in CASOS["nomes_nao"]:
        assert nome_usuario.interpretar(frase) is None, frase


def test_sem_nome_ninguem_e_chamado_por_nome():
    from datetime import timezone

    from jarvis import config
    from jarvis.briefing import salutation
    from jarvis.conversa import perfil, persona
    from jarvis.mobile import leitura

    cfg = config.load()
    assert cfg.user_name == ""
    assert salutation("", AGORA) == "Boa noite!"
    assert "Maycon" not in persona.texto(True, "") + persona.texto(False, "") and "quem está usando" in persona.texto(True, "")
    vazio = {"sem_agendas": True, "hoje": [], "itens": [], "sem_contas": True, "baldes": {}, "contagem": {"acao": 0, "suspeito": 0}}
    assert leitura.briefing_publico("", AGORA.replace(tzinfo=timezone.utc), vazio, vazio)["texto"].startswith("Boa noite!")
    assert "quem" not in perfil.deduzido(None, cfg)
    motor = LocalEngine()
    assert "Ainda não sei" in motor.handle("qual é o meu nome?")
    assert motor.is_direct_command("meu nome é Ana") and "Prazer, Ana!" in motor.handle("meu nome é Ana")
    assert config.load().user_name == "Ana" and "**Ana**" in LocalEngine().handle("como eu me chamo?")
    motor.handle("esqueça meu nome")
    assert config.load().user_name == ""
