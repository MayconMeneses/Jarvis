// Lembretes guardados: ler, ver a lista, apagar e avisar na hora. Uma nota "Lembretes/..." por lembrete (formato em lembrete-frase.js).
import { cabecalho, horaTexto } from "./lembrete-frase.js";
import { proximaVez, repeticaoTexto, repeticaoValida } from "./lembrete-repetir.js";
import { simples } from "./dia-datas.js";
import { DIAS, dois, fold, isoData } from "./util.js";

// null = a nota não é um lembrete bem formado.
export function lerLembrete(nota) {
  const corpo = String(nota?.corpo ?? ""), m = /^Para: (\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?([^\n]*)/m.exec(corpo);
  if (!m) return null;
  const repete = /\| repete: ([\w:,]+)/.exec(m[6])?.[1] ?? "", tipo = /\| tipo: (\w+)/.exec(m[6])?.[1] ?? "";
  return { ref: nota.ref, quando: new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)), temHora: Boolean(m[4]), repete: repeticaoValida(repete) ? repete : "", tipo,
    texto: corpo.split("\n").slice(1).join(" ").trim() || String(nota.titulo || "Lembrete") };
}

export async function lerLembretes(memoria) {
  return (await memoria.listar("Lembretes/")).map(lerLembrete).filter(Boolean).sort((a, b) => a.quando - b.quando);
}
const fimDoDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
const pendentes = (lista, agora) => lista.filter((l) => l.repete || (l.temHora ? l.quando : fimDoDia(l.quando)) >= agora);

async function umaVez(memoria, chave) {
  if (await memoria.meta("aviso:" + chave)) return false;
  await memoria.definirMeta("aviso:" + chave, true);
  return true;
}

// O que repete: a última vez que já passou vale o aviso (só um, mesmo que o app tenha ficado dias fechado) e a nota vai para a próxima.
async function avancar(memoria, l, agora) {
  let vez = l.quando;
  const h = l.quando.getHours(), min = l.quando.getMinutes(), corte = l.temHora ? agora : fimDoDia(agora);
  let proxima = proximaVez(l.repete, vez, h, min);
  while (proxima && proxima <= corte) { vez = proxima; proxima = proximaVez(l.repete, vez, h, min); }
  if (proxima) await memoria.guardar(l.ref, `${cabecalho(proxima, l.temHora, l.repete, l.tipo)}\n${l.texto}`, "lembrete");
  return vez;
}

// Lembretes que já podem ser mostrados: { texto, tipo }. Com hora marcada: na hora (ou depois dela); `abrindo` também antecipa os de hoje que ainda vão chegar.
export async function vencidos(memoria, agora = new Date(), abrindo = false) {
  const lista = [], hoje = isoData(agora);
  for (const l of await lerLembretes(memoria)) {
    let dia = isoData(l.quando), hora = l.temHora ? horaTexto(l.quando) : "";
    if (dia > hoje) continue;
    if (l.temHora && l.quando > agora) {
      if (abrindo && await umaVez(memoria, `lembretedia:${l.repete ? dia + ":" : ""}${l.ref}`)) lista.push({ texto: `🔔 Hoje às ${hora}: ${l.texto}`, tipo: "" });
      continue;
    }
    if (l.repete) { dia = isoData(await avancar(memoria, l, agora)); }
    else if (!await umaVez(memoria, "lembrete:" + l.ref)) continue;
    const atrasado = dia < hoje || (l.tipo === "alarme" && agora - l.quando > 10 * 60000 && !l.repete);
    lista.push({ texto: `${l.tipo === "alarme" ? "⏰ Despertador" : "🔔 Lembrete"}${atrasado ? " (atrasado)" : ""}${hora ? ` das ${hora}` : ""}: ${l.texto}`, tipo: atrasado ? "" : l.tipo });
  }
  return lista;
}

const VER = /^(?:(?:quais (?:sao )?|me mostr\w+ |mostr\w+ |list\w+ |ver? |que )?(?:os )?(?:meus )?lembretes(?: (?:eu )?tenho| pendentes| marcados)?|(?:eu )?tenho (?:algum )?lembretes?|lista (?:de|dos) (?:meus )?lembretes)$/;
const APAGAR = /^(?:apag\w+|cancel\w+|exclu\w+|remov\w+|desmar\w+|delet\w+|tir\w+)\s+(?:o |os |a |todos os |todos os meus |todos |meu |meus |o meu )*(lembretes?|despertador(?:es)?|alarmes?)\b\s*(?:numero )?(?:(?:de|do|da|das|para|pra) )?(.*)$/;
const TUDO = /^confirmo apagar todos os lembretes$/;

export function interpretarGestao(texto) {
  const t = simples(texto);
  if (VER.test(t)) return { acao: "ver" };
  if (TUDO.test(t)) return { acao: "tudo" };
  const m = APAGAR.exec(t);
  return m && { acao: "apagar", alvo: m[2].trim(), alarme: !m[1].startsWith("lem"), todos: /\btodos\b/.test(t.slice(0, t.length - m[2].length)) };
}

const linha = (l) => {
  const hora = l.temHora ? ` às ${horaTexto(l.quando)}` : "", q = l.quando;
  const quando = l.repete ? `${repeticaoTexto(l.repete)}${hora}` : `${DIAS[q.getDay()]}, ${dois(q.getDate())}/${dois(q.getMonth() + 1)}${hora}`;
  return `${quando}: ${l.texto}${l.tipo === "alarme" ? " (despertador)" : ""}`;
};
const numerada = (lista) => lista.map((l, i) => `${i + 1}. ${linha(l)}`).join("\n");

export async function responderGestao(texto, memoria, agora = new Date()) {
  const pedido = interpretarGestao(texto), lista = pendentes(await lerLembretes(memoria), agora);
  if (pedido.alarme && !lista.some((l) => l.tipo === "alarme")) return "Não há nenhum despertador marcado.";
  if (!lista.length) return "Você não tem nenhum lembrete marcado. Para criar: \"me lembre de pagar a luz amanhã às 9h\" ou \"me lembre do remédio todo dia às 8h\".";
  if (pedido.acao === "ver") return `**Seus lembretes:**\n${numerada(lista)}\nPara tirar um, diga: "apagar lembrete 1".`;
  if (pedido.acao === "tudo") {
    for (const l of lista) await memoria.apagar(l.ref);
    return `Apaguei ${lista.length === 1 ? "1 lembrete" : `os ${lista.length} lembretes`}:\n${numerada(lista)}`;
  }
  if (pedido.todos) return `Você tem ${lista.length} marcado${lista.length > 1 ? "s" : ""}:\n${numerada(lista)}\nPara apagar tudo de uma vez, diga: "confirmo apagar todos os lembretes".`;
  const serve = (l) => l.tipo === "alarme" || !pedido.alarme;  // "cancela o despertador" nunca mexe num lembrete comum
  const n = /^\d+$/.test(pedido.alvo) ? Number(pedido.alvo) : 0;
  const achados = n ? lista.slice(n - 1, n) : pedido.alvo ? lista.filter((l) => serve(l) && fold(linha(l)).includes(pedido.alvo)) : lista.filter(serve);
  if (achados.length !== 1) return `${achados.length || !pedido.alvo ? "Qual deles?" : "Não achei esse lembrete."} Diga o número, por exemplo "apagar lembrete 1":\n${numerada(lista)}`;
  await memoria.apagar(achados[0].ref);
  return `Apaguei o lembrete: ${linha(achados[0])}.`;
}
