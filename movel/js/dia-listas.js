// Listas (compras, tarefas ou a que a pessoa criar): uma nota "Listas/<nome>" com um item por linha. Mesma regra no PC (jarvis/local/dia/listas.py).
import { simples } from "./dia-datas.js";
import { fold } from "./util.js";

/** O pedaço como a pessoa escreveu (com acento e maiúscula). */
export function trechoOriginal(texto, parte, ultimo = false) {
  const original = String(texto).normalize("NFC").replace(/\s+/g, " ").trim(), baixo = fold(original);
  const i = baixo.length !== original.length ? -1 : ultimo ? baixo.lastIndexOf(parte) : baixo.indexOf(parte);
  return i < 0 ? parte : original.slice(i, i + parte.length);
}

export const MAX_ITENS = 200;
const MAX_ITEM = 120;
const CONHECIDAS = "compras|mercado|supermercado|feira|tarefas|afazeres|pendencias|farmacia|presentes|desejos|viagem";
const APELIDOS = { mercado: "compras", supermercado: "compras", feira: "compras", afazeres: "tarefas", pendencias: "tarefas" };
// Nomes que já querem dizer outra coisa para a Jarvis.
const RESERVADAS = /^(?:projetos?|habilidades?|verificacao|vagas?|modelos?|comandos?|programas?|processos?|lembretes?|feriados?|noticias?|agentes?|arquivos?|contatos?|notas?|emails?|e-mails?|sessoes)\b/;
const LISTA = `(?:a |as |o |os |na |nas |da |das |de |em |minha |minhas |uma )*(?:lista(?: (?:de |do |da |dos |das |para (?:o |a )?)?([a-z0-9][a-z0-9 ]{1,29}))?|(tarefas|afazeres|pendencias))`;

const ADICIONAR = new RegExp(`^(?:adicion\\w+|coloc\\w+|poe|ponha|bot[ae]\\w*|inclu\\w+|acrescent\\w+|anot\\w+)\\s+(.+?)\\s+(?:na|nas|a|as|em)\\s+${LISTA}$`);
const NA_LISTA = new RegExp(`^(?:na|para a) lista (?:de |do |da )?(${CONHECIDAS})\\s*[:,]?\\s*(?:adicion\\w+|coloc\\w+|poe|ponha|bot[ae]|inclu\\w+|acrescent\\w+)\\s+(.+)$`);
const NOVA_TAREFA = /^(?:nova tarefa|(?:adicion\w+|cri[ae]\w*|anot\w+|inclu\w+)\s+(?:a |uma |nova |uma nova )?tarefa)\s*[:,]?\s*(?:de |para )?(.+)$/;
const VER = new RegExp(`^(?:ver |mostr\\w+ |me mostr\\w+ |abr\\w+ |le(?:ia|r)? |qual (?:e )?|quais (?:sao )?|o que (?:tem|ha|falta|esta) )?${LISTA}$`);
const VER_NOMES = /^(?:ver |mostr\w+ |quais (?:sao )?)?(?:as )?minhas listas$/;
const RISCAR = new RegExp(`^(?:risc\\w+|tir\\w+|remov\\w+|apag\\w+|exclu\\w+|delet\\w+)\\s+(.+?)\\s+(?:da|das|de|do)\\s+${LISTA}$`);
const FEITA = /^(?:conclu\w+|termin\w+|risc\w+|remov\w+|apag\w+|exclu\w+|marc\w+ como feita)\s+(?:a |minha )?tarefa\s+(?:numero |de |da |do )?(.+)$/;
const COMPREI = /^(?:eu )?ja comprei\s+(?:o |a |os |as )?(.+)$/;
const LIMPAR = new RegExp(`^(?:limp\\w+|esvazi\\w+|zer\\w+|apag\\w+|exclu\\w+|delet\\w+)\\s+(?:toda |todas )?${LISTA}$`);

const nomeDe = (m, i) => { const n = (m[i] || m[i + 1] || "compras").trim().replace(/^(?:de|do|da)\s+/, ""); return RESERVADAS.test(n) ? null : APELIDOS[n] ?? n; };

// null = não é pedido de lista; { acao, lista, itens? | alvo? }. `trecho` recupera o texto como a pessoa escreveu (com acento e maiúscula).
export function interpretarLista(texto) {
  const t = simples(texto), trecho = (s) => trechoOriginal(texto, s);
  const itens = (s) => trecho(s).split(/\s*[,;]\s*(?:e\s+)?|\s+e\s+/).map((x) => x.trim().slice(0, MAX_ITEM)).filter(Boolean);
  let m;
  if (VER_NOMES.test(t)) return { acao: "nomes" };
  if ((m = NOVA_TAREFA.exec(t))) return { acao: "adicionar", lista: "tarefas", itens: [trecho(m[1]).slice(0, MAX_ITEM)] };
  if ((m = FEITA.exec(t))) return { acao: "riscar", lista: "tarefas", alvo: m[1] };
  if ((m = NA_LISTA.exec(t))) { const lista = APELIDOS[m[1]] ?? m[1]; return { acao: "adicionar", lista, itens: lista === "tarefas" ? [trecho(m[2]).slice(0, MAX_ITEM)] : itens(m[2]) }; }
  if ((m = ADICIONAR.exec(t))) { const lista = nomeDe(m, 2); return lista && { acao: "adicionar", lista, itens: lista === "tarefas" ? [trecho(m[1]).slice(0, MAX_ITEM)] : itens(m[1]) }; }
  if ((m = LIMPAR.exec(t))) { const lista = nomeDe(m, 1); return lista && { acao: "limpar", lista }; }
  if ((m = RISCAR.exec(t))) { const lista = nomeDe(m, 2); return lista && { acao: "riscar", lista, alvo: m[1].replace(/^(?:o|a|os|as)\s+/, "") }; }
  if ((m = COMPREI.exec(t))) return { acao: "riscar", lista: "compras", alvo: m[1] };
  if ((m = VER.exec(t)) && (m[1] || m[2])) {  // "lista de X" solta só vale para listas conhecidas ou "minha lista de X"
    const lista = nomeDe(m, 1);
    return lista && (new RegExp(`^(?:${CONHECIDAS})$`).test(lista) || /\bminha lista\b/.test(t) || /^o que (?:tem|ha|falta|esta) na lista\b/.test(t)) ? { acao: "ver", lista } : null;
  }
  return null;
}

export async function lerLista(memoria, lista) {
  return ((await memoria.ler(`Listas/${lista}`))?.corpo ?? "").split("\n").filter((l) => /^- /.test(l)).map((l) => l.slice(2).trim()).filter(Boolean);
}
const gravar = (memoria, lista, itens) => (itens.length ? memoria.guardar(`Listas/${lista}`, itens.map((i) => `- ${i}`).join("\n"), "lista") : memoria.apagar(`Listas/${lista}`));
const numerada = (itens) => itens.map((i, n) => `${n + 1}. ${i}`).join("\n");
const titulo = (lista) => (lista === "tarefas" ? "Suas tarefas" : `Lista de ${lista}`);

export async function responderLista(texto, memoria) {
  const p = interpretarLista(texto);
  if (!p) return null;
  if (p.acao === "nomes") {
    const notas = await memoria.listar("Listas/");
    return notas.length ? "**Suas listas:** " + notas.map((n) => n.ref.slice(7)).join(", ") + "." : "Você ainda não tem listas. Diga, por exemplo: \"adiciona leite na lista de compras\".";
  }
  const itens = await lerLista(memoria, p.lista);
  const exemplo = p.lista === "tarefas" ? "nova tarefa: pagar o boleto" : `adiciona leite na lista de ${p.lista}`;
  if (p.acao === "adicionar") {
    const novos = p.itens.filter((i, n) => !itens.some((x) => fold(x) === fold(i)) && p.itens.findIndex((y) => fold(y) === fold(i)) === n);
    if (!novos.length) return `Já está na lista: ${p.itens.join(", ")}.`;
    if (itens.length + novos.length > MAX_ITENS) return `A lista chegou ao limite de ${MAX_ITENS} itens. Tire alguns antes de pôr mais.`;
    await gravar(memoria, p.lista, [...itens, ...novos]);
    return `Anotei em **${p.lista}**: ${novos.join(", ")}. ${itens.length + novos.length === 1 ? "É o único item" : `Agora são ${itens.length + novos.length} itens`}.`;
  }
  if (!itens.length) return `${p.lista === "tarefas" ? "Você não tem tarefas anotadas" : `A lista de ${p.lista} está vazia`}. Para pôr algo, diga: "${exemplo}".`;
  if (p.acao === "ver") return `**${titulo(p.lista)}:**\n${numerada(itens)}\nPara tirar um item, diga: "${p.lista === "tarefas" ? "concluir tarefa 1" : `tira ${itens[0]} da lista de ${p.lista}`}".`;
  if (p.acao === "limpar") { await gravar(memoria, p.lista, []); return `Esvaziei a lista de ${p.lista}. O que estava nela: ${itens.join(", ")}.`; }
  const n = /^(?:item )?(\d+)$/.exec(p.alvo)?.[1], iguais = itens.filter((i) => fold(i) === p.alvo);
  const achados = n ? itens.slice(n - 1, n) : iguais.length ? iguais : itens.filter((i) => fold(i).includes(p.alvo));
  if (achados.length !== 1) return `${achados.length ? "Qual deles?" : `Não achei "${p.alvo}" em ${p.lista}.`} O que está anotado:\n${numerada(itens)}`;
  await gravar(memoria, p.lista, itens.filter((i) => i !== achados[0]));
  const resta = itens.length - 1;
  return `${p.lista === "tarefas" ? "Tarefa concluída" : "Tirei da lista"}: ${achados[0]}. ${resta ? `Falta${resta > 1 ? "m" : ""} ${resta}.` : "Não falta mais nada."}`;
}
