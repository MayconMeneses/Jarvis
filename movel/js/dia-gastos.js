// Gastos do dia a dia: uma nota por mês ("Gastos/2026-12"), uma linha por gasto. Contas em centavos. Mesma regra no PC (jarvis/local/dia/gastos.py).
import { lerNumero } from "./dia-conversao.js";
import { simples } from "./dia-datas.js";
import { trechoOriginal } from "./dia-listas.js";
import { MESES, fold, isoData } from "./util.js";

const VALOR = "(\\d+(?:[.,]\\d+)*)";
const PREP = "(?:no|na|nos|nas|em|com|de|do|da|pelo|pela)";
const GASTEI = new RegExp(`^(?:eu )?(gastei|paguei|comprei)(?: (hoje|ontem))? (r\\$ ?)?${VALOR}(?: ?(reais|real|conto|contos|pila))?(?: e (\\d{1,2}) centavos)?(?: (hoje|ontem))?(?: ${PREP} (.+?))?(?: (hoje|ontem))?$`);
const AO_CONTRARIO = new RegExp(`^(?:eu )?(?:gastei|paguei) (?:${PREP} |o |a |os |as )(.+?) (?:foi |foram |deu |por )?(?:(r\\$ ?)${VALOR}|${VALOR} ?(?:reais|real))(?: (hoje|ontem))?$`);
const PERIODO = "(hoje|ontem|(?:n?est[ae]|n?ess[ae]|na|da|a) semana|(?:n?est[ae]|n?ess[ae]|no|do|o) mes|(?:no |do )?mes passado|(?:n?est[ae]|n?ess[ae]|no|do|o) ano)";
const QUANTO = new RegExp(`^quanto (?:eu )?(?:ja )?(?:gastei|paguei|gasto)(?: ${PERIODO})?(?: ${PREP} (.+?))??(?: ${PERIODO})?$`);
const RESUMO = new RegExp(`^(?:(?:ver|mostr\\w+|me mostr\\w+|quais (?:sao )?|resumo (?:de|dos|do)|total (?:de|dos)|lista (?:de|dos)) )?(?:os )?(?:meus )?gastos(?: (?:de |do |da )?${PERIODO})?(?: ${PREP} (.+))?$`);
const DESFAZER = /^(?:apag\w+|remov\w+|desfa\w+|cancel\w+|exclu\w+|tir\w+) (?:o )?(?:meu )?ultimo gasto$/;
const DE_IA = /\b(?:ia|inteligencia|claude|gemini|nvidia|gpt|chatgpt|openai|tokens?|nuvem|modelos?|api|creditos?)\b/;

const periodoDe = (t) => (!t ? "mes" : /hoje|ontem/.test(t) ? t : /passado/.test(t) ? "passado" : /semana/.test(t) ? "semana" : /ano/.test(t) ? "ano" : "mes");

// null = não é sobre gastos; { acao: "anotar", centavos, onde, ontem } | { acao: "ver", periodo, onde } | { acao: "desfazer" }.
// `vago`: "quanto gastei este mês?" pode ser gasto da pessoa ou uso de IA; quem chama decide (ver dia-a-dia.js).
export function interpretarGasto(texto) {
  const t = simples(texto), trecho = (s) => trechoOriginal(texto, s, true).slice(0, 60);
  if (DESFAZER.test(t)) return { acao: "desfazer" };
  let m = GASTEI.exec(t);
  if (m && (m[1] === "gastei" || m[3] || m[5])) {
    const centavos = Math.round(lerNumero(m[4]) * 100) + Number(m[6] || 0);
    if (DE_IA.test(m[8] || "")) return null;
    return valido(centavos) && { acao: "anotar", centavos, onde: m[8] ? trecho(m[8]) : "", ontem: [m[2], m[7], m[9]].includes("ontem") };
  }
  if ((m = AO_CONTRARIO.exec(t)) && !DE_IA.test(m[1])) {
    const centavos = Math.round(lerNumero(m[3] || m[4]) * 100);
    return valido(centavos) && { acao: "anotar", centavos, onde: trecho(m[1]), ontem: m[5] === "ontem" };
  }
  if ((m = QUANTO.exec(t))) {
    const onde = m[2] || "";
    if (DE_IA.test(onde)) return null;
    return { acao: "ver", periodo: periodoDe(m[1] || m[3]), onde, ...(onde ? {} : { vago: true }) };
  }
  if ((m = RESUMO.exec(t)) && !DE_IA.test(m[2] || "")) return { acao: "ver", periodo: periodoDe(m[1]), onde: m[2] || "" };
  return null;
}
const valido = (c) => (Number.isFinite(c) && c > 0 && c <= 100_000_000_00 ? true : null);

export const reais = (c) => `R$ ${(c / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?=,))/g, ".")}`;
const LINHA = /^- (\d{4}-\d{2}-\d{2}) R\$ ([\d.]+,\d{2})(?: (.*))?$/;
const mes = (d) => isoData(d).slice(0, 7);

async function lerMes(memoria, chave) {
  return ((await memoria.ler(`Gastos/${chave}`))?.corpo ?? "").split("\n").map((l) => LINHA.exec(l.trim())).filter(Boolean)
    .map((m) => ({ dia: m[1], centavos: Math.round(Number(m[2].replace(/\./g, "").replace(",", ".")) * 100), onde: m[3] || "" }));
}
const gravarMes = (memoria, chave, lista) => (lista.length ? memoria.guardar(`Gastos/${chave}`, lista.map((g) => `- ${g.dia} ${reais(g.centavos)}${g.onde ? " " + g.onde : ""}`).join("\n"), "gasto") : memoria.apagar(`Gastos/${chave}`));
const soma = (lista) => lista.reduce((s, g) => s + g.centavos, 0);
export const temGastos = async (memoria) => (await memoria.listar("Gastos/")).length > 0;

export async function responderGasto(texto, memoria, agora = new Date()) {
  const p = interpretarGasto(texto);
  if (!p) return null;
  const voltar = (n) => new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - n);
  if (p.acao === "anotar") {
    const d = voltar(p.ontem ? 1 : 0), lista = await lerMes(memoria, mes(d));
    if (lista.length >= 300) return "Este mês já tem 300 gastos anotados, que é o limite da nota. Apague alguns na aba Memória (Gastos).";
    lista.push({ dia: isoData(d), centavos: p.centavos, onde: p.onde });
    await gravarMes(memoria, mes(d), lista);
    return `Anotei: ${reais(p.centavos)}${p.onde ? ` em ${p.onde}` : ""}${p.ontem ? " (ontem)" : ""}. Total de ${MESES[d.getMonth()]}: ${reais(soma(lista))}.`;
  }
  if (p.acao === "desfazer") {
    const nota = (await memoria.listar("Gastos/")).map((n) => n.ref.slice(7)).sort().at(-1);
    const lista = nota ? await lerMes(memoria, nota) : [], ultimo = lista.pop();
    if (!ultimo) return "Não há nenhum gasto anotado.";
    await gravarMes(memoria, nota, lista);
    return `Apaguei o último gasto anotado: ${reais(ultimo.centavos)}${ultimo.onde ? ` em ${ultimo.onde}` : ""} (${ultimo.dia.split("-").reverse().join("/")}).`;
  }
  const hoje = isoData(agora), ano = agora.getFullYear(), anterior = new Date(ano, agora.getMonth() - 1, 1);
  const segunda = voltar((agora.getDay() + 6) % 7);
  const [de, ate, rotulo] = { hoje: [hoje, hoje, "hoje"], ontem: [isoData(voltar(1)), isoData(voltar(1)), "ontem"], semana: [isoData(segunda), hoje, "nesta semana"], mes: [`${mes(agora)}-01`, `${mes(agora)}-31`, `em ${MESES[agora.getMonth()]}`],
    passado: [`${mes(anterior)}-01`, `${mes(anterior)}-31`, `em ${MESES[anterior.getMonth()]}`], ano: [`${ano}-01-01`, `${ano}-12-31`, `em ${ano}`] }[p.periodo];
  const notas = (await memoria.listar("Gastos/")).map((n) => n.ref.slice(7)).filter((c) => c >= de.slice(0, 7) && c <= ate.slice(0, 7)).sort();
  const lista = (await Promise.all(notas.map((c) => lerMes(memoria, c)))).flat().filter((g) => g.dia >= de && g.dia <= ate && fold(g.onde).includes(p.onde));
  const alvo = p.onde ? ` com ${p.onde}` : "";
  if (!lista.length) return `Não há gastos anotados${alvo} ${rotulo}. Para anotar, diga: "gastei 30 reais no mercado".`;
  const grupos = new Map();
  for (const g of lista) { const k = fold(g.onde) || "sem descrição", x = grupos.get(k) ?? { nome: g.onde || "sem descrição", total: 0 }; x.total += g.centavos; grupos.set(k, x); }
  const maiores = [...grupos.values()].sort((a, b) => b.total - a.total), resto = maiores.slice(8);
  const linhas = maiores.slice(0, 8).map((g) => `- ${g.nome}: ${reais(g.total)}`);
  if (resto.length) linhas.push(`- outros ${resto.length}: ${reais(resto.reduce((s, g) => s + g.total, 0))}`);
  return `Você gastou **${reais(soma(lista))}**${alvo} ${rotulo} (${lista.length} ${lista.length === 1 ? "anotação" : "anotações"}).${maiores.length > 1 ? "\n" + linhas.join("\n") : ""}`;
}
