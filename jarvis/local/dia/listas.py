"""Listas (compras, tarefas ou a que a pessoa criar): uma nota "Listas/<nome>" com um item por linha. Mesma regra no celular (movel/js/dia-listas.js)."""

from __future__ import annotations

import re
import unicodedata

from jarvis.local.dia.datas import simples
from jarvis.local.websearch import fold

MAX_ITENS, MAX_ITEM = 200, 120
_CONHECIDAS = "compras|mercado|supermercado|feira|tarefas|afazeres|pendencias|farmacia|presentes|desejos|viagem"
_APELIDOS = {"mercado": "compras", "supermercado": "compras", "feira": "compras", "afazeres": "tarefas", "pendencias": "tarefas"}
# Nomes que já querem dizer outra coisa para a Jarvis.
_RESERVADAS = re.compile(r"(?:projetos?|habilidades?|verificacao|vagas?|modelos?|comandos?|programas?|processos?|lembretes?|feriados?|noticias?|agentes?|arquivos?|contatos?|notas?|emails?|e-mails?|sessoes)\b")
_LISTA = r"(?:a |as |o |os |na |nas |da |das |de |em |minha |minhas |uma )*(?:lista(?: (?:de |do |da |dos |das |para (?:o |a )?)?([a-z0-9][a-z0-9 ]{1,29}))?|(tarefas|afazeres|pendencias))"
_ADICIONAR = re.compile(rf"(?:adicion\w+|coloc\w+|poe|ponha|bot[ae]\w*|inclu\w+|acrescent\w+|anot\w+)\s+(.+?)\s+(?:na|nas|a|as|em)\s+{_LISTA}")
_NA_LISTA = re.compile(rf"(?:na|para a) lista (?:de |do |da )?({_CONHECIDAS})\s*[:,]?\s*(?:adicion\w+|coloc\w+|poe|ponha|bot[ae]|inclu\w+|acrescent\w+)\s+(.+)")
_NOVA_TAREFA = re.compile(r"(?:nova tarefa|(?:adicion\w+|cri[ae]\w*|anot\w+|inclu\w+)\s+(?:a |uma |nova |uma nova )?tarefa)\s*[:,]?\s*(?:de |para )?(.+)")
_VER = re.compile(rf"(?:ver |mostr\w+ |me mostr\w+ |abr\w+ |le(?:ia|r)? |qual (?:e )?|quais (?:sao )?|o que (?:tem|ha|falta|esta) )?{_LISTA}")
_VER_NOMES = re.compile(r"(?:ver |mostr\w+ |quais (?:sao )?)?(?:as )?minhas listas")
_RISCAR = re.compile(rf"(?:risc\w+|tir\w+|remov\w+|apag\w+|exclu\w+|delet\w+)\s+(.+?)\s+(?:da|das|de|do)\s+{_LISTA}")
_FEITA = re.compile(r"(?:conclu\w+|termin\w+|risc\w+|remov\w+|apag\w+|exclu\w+|marc\w+ como feita)\s+(?:a |minha )?tarefa\s+(?:numero |de |da |do )?(.+)")
_COMPREI = re.compile(r"(?:eu )?ja comprei\s+(?:o |a |os |as )?(.+)")
_LIMPAR = re.compile(rf"(?:limp\w+|esvazi\w+|zer\w+|apag\w+|exclu\w+|delet\w+)\s+(?:toda |todas )?{_LISTA}")


def _nome(m: re.Match, i: int) -> str | None:
    n = re.sub(r"^(?:de|do|da)\s+", "", (m[i] or m[i + 1] or "compras").strip())
    return None if _RESERVADAS.match(n) else _APELIDOS.get(n, n)


def trecho_original(texto: str, parte: str, ultimo: bool = False) -> str:
    """O pedaço como a pessoa escreveu (com acento e maiúscula)."""
    original = " ".join(unicodedata.normalize("NFC", str(texto)).split())
    baixo = fold(original)
    i = (baixo.rfind(parte) if ultimo else baixo.find(parte)) if len(baixo) == len(original) else -1
    return parte if i < 0 else original[i:i + len(parte)]


def interpretar(texto: str) -> dict | None:
    """None = não é pedido de lista; {"acao", "lista", "itens"? | "alvo"?}."""
    t = simples(texto)

    def adicionar(lista: str | None, parte: str) -> dict | None:
        original = trecho_original(texto, parte)
        itens = [original] if lista == "tarefas" else [x.strip() for x in re.split(r"\s*[,;]\s*(?:e\s+)?|\s+e\s+", original)]
        return {"acao": "adicionar", "lista": lista, "itens": [i[:MAX_ITEM] for i in itens if i]} if lista else None

    if _VER_NOMES.fullmatch(t):
        return {"acao": "nomes"}
    if m := _NOVA_TAREFA.fullmatch(t):
        return adicionar("tarefas", m[1])
    if m := _FEITA.fullmatch(t):
        return {"acao": "riscar", "lista": "tarefas", "alvo": m[1]}
    if m := _NA_LISTA.fullmatch(t):
        return adicionar(_APELIDOS.get(m[1], m[1]), m[2])
    if m := _ADICIONAR.fullmatch(t):
        return adicionar(_nome(m, 2), m[1])
    if m := _LIMPAR.fullmatch(t):
        return {"acao": "limpar", "lista": lista} if (lista := _nome(m, 1)) else None
    if m := _RISCAR.fullmatch(t):
        return {"acao": "riscar", "lista": lista, "alvo": re.sub(r"^(?:o|a|os|as)\s+", "", m[1])} if (lista := _nome(m, 2)) else None
    if m := _COMPREI.fullmatch(t):
        return {"acao": "riscar", "lista": "compras", "alvo": m[1]}
    m = _VER.fullmatch(t)
    if not m or not (m[1] or m[2]):
        return None
    lista = _nome(m, 1)  # "lista de X" solta só vale para listas conhecidas ou "minha lista de X"
    vale = lista and (re.fullmatch(_CONHECIDAS, lista) or re.search(r"\bminha lista\b", t) or re.match(r"o que (?:tem|ha|falta|esta) na lista\b", t))
    return {"acao": "ver", "lista": lista} if vale else None


def ler(mem, lista: str) -> list[str]:
    return [linha[2:].strip() for linha in (mem.get(f"Listas/{lista}") or "").split("\n") if linha.startswith("- ") and linha[2:].strip()]


def _gravar(mem, lista: str, itens: list[str]) -> None:
    if itens:
        mem.put(f"Listas/{lista}", "\n".join(f"- {i}" for i in itens), "lista")
    else:
        mem.delete(f"Listas/{lista}")


def _numerada(itens: list[str]) -> str:
    return "\n".join(f"{n}. {i}" for n, i in enumerate(itens, 1))


def responder(texto: str, mem) -> str | None:
    p = interpretar(texto)
    if p is None:
        return None
    if p["acao"] == "nomes":
        nomes = [n["ref"][7:] for n in mem.list_notes("Listas/")]
        return "**Suas listas:** " + ", ".join(nomes) + "." if nomes else "Você ainda não tem listas. Diga, por exemplo: \"adiciona leite na lista de compras\"."
    lista, itens = p["lista"], ler(mem, p["lista"])
    tarefas = lista == "tarefas"
    if p["acao"] == "adicionar":
        vistos, novos = {fold(i) for i in itens}, []
        for i in p["itens"]:
            if fold(i) not in vistos:
                vistos.add(fold(i))
                novos.append(i)
        if not novos:
            return f"Já está na lista: {', '.join(p['itens'])}."
        total = len(itens) + len(novos)
        if total > MAX_ITENS:
            return f"A lista chegou ao limite de {MAX_ITENS} itens. Tire alguns antes de pôr mais."
        _gravar(mem, lista, itens + novos)
        return f"Anotei em **{lista}**: {', '.join(novos)}. {'É o único item' if total == 1 else f'Agora são {total} itens'}."
    if not itens:
        exemplo = "nova tarefa: pagar o boleto" if tarefas else f"adiciona leite na lista de {lista}"
        return f"{'Você não tem tarefas anotadas' if tarefas else f'A lista de {lista} está vazia'}. Para pôr algo, diga: \"{exemplo}\"."
    if p["acao"] == "ver":
        dica = "concluir tarefa 1" if tarefas else f"tira {itens[0]} da lista de {lista}"
        return f"**{'Suas tarefas' if tarefas else f'Lista de {lista}'}:**\n{_numerada(itens)}\nPara tirar um item, diga: \"{dica}\"."
    if p["acao"] == "limpar":
        _gravar(mem, lista, [])
        return f"Esvaziei a lista de {lista}. O que estava nela: {', '.join(itens)}."
    numero = re.fullmatch(r"(?:item )?(\d+)", p["alvo"])
    if numero:
        achados = itens[int(numero[1]) - 1:int(numero[1])] if int(numero[1]) else []
    else:
        achados = [i for i in itens if fold(i) == p["alvo"]] or [i for i in itens if p["alvo"] in fold(i)]
    if len(achados) != 1:
        nao_achei = f"Não achei \"{p['alvo']}\" em {lista}."
        return f"{'Qual deles?' if achados else nao_achei} O que está anotado:\n{_numerada(itens)}"
    _gravar(mem, lista, [i for i in itens if i != achados[0]])
    resta = len(itens) - 1
    fim = f"Falta{'m' if resta > 1 else ''} {resta}." if resta else "Não falta mais nada."
    return f"{'Tarefa concluída' if tarefas else 'Tirei da lista'}: {achados[0]}. {fim}"
