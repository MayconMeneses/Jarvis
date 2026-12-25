// Timer e despertador. O timer mora na configuração "timers" (hora do fim em ms); o despertador é um lembrete com "tipo: alarme" (lembretes.js).
// Um site só toca com o app aberto: as respostas dizem isso. Mesma regra no PC (jarvis/local/dia/timer.py).
import { simples } from "./dia-datas.js";
import { trechoOriginal } from "./dia-listas.js";
import { interpretarLembrete, ERROS, notaDoLembrete } from "./lembrete-frase.js";
import { dois } from "./util.js";

const MAX_TIMERS = 10, MAX_S = 24 * 3600;
const N = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40 };
const NUM = `(?:\\d{1,4}|${Object.keys(N).join("|")})`;
const PARTE = `(?:meia hora|${NUM}\\s*(?:segundos?|seg|s|minutos?|min|m|horas?|h)\\b)`;
const DURACAO = `(${PARTE}(?:(?:\\s*,\\s*|\\s+e\\s+|\\s*)(?:${PARTE}|mei[ao]\\b|\\d{1,2}\\b))*)`;
const VERBO = "(?:(?:cri|coloc|poe|ponh|bot|inici|ativ|lig|marc|marqu|program|defin|faz|faca|comec)\\w*\\s+)?";
const TIMER = new RegExp(`^${VERBO}(?:um |o )?(?:timer|cronometro|temporizador|contagem(?: regressiva)?)\\s+(?:de |para |pra |em |com )?${DURACAO}(?:\\s+(?:para|pra|de|do|da)\\s+(?:o |a )?(.+))?$`);
const AVISA = new RegExp(`^me (?:avis\\w+|cham\\w+) (?:em|daqui a|dentro de) ${DURACAO}$`);
const VER = /^(?:quanto (?:tempo )?falta (?:no|do|para o|pro) (?:timer|cronometro|temporizador)|(?:ver |mostr\w+ |quais (?:sao )?)?(?:os )?(?:meus )?timers?(?: ativos)?|como (?:esta|ta) o timer)$/;
const PARAR = /^(?:par[ae]|parar|deslig\w+|cancel\w+|apag\w+|encerr\w+|remov\w+)\s+(?:o |os |todos os )?(?:timers?|cronometro|temporizador|contagem(?: regressiva)?)$/;
const SILENCIAR = /^(?:(?:par[ae]|parar|deslig\w+|silenci\w+|cal[ae]|cancel\w+|tir\w+)\s+(?:o |a |de tocar o )?(?:som|barulho|toque)|(?:par[ae]|parar|deslig\w+|silenci\w+)\s+(?:o |os |de tocar o )?(?:despertador|alarme))$/;
const ALARME = new RegExp(`^(?:me\\s+(?:acord|despert)\\w*|${VERBO}(?:um |o )?(?:despertador|alarme))\\b\\s*(.*)$`);

export function lerDuracao(t) {
  let total = 0, ultima = 0;
  for (const m of t.matchAll(new RegExp(`meia hora|(${NUM})\\s*(segundos?|seg|s|minutos?|min|m|horas?|h)\\b|\\bmei[ao]\\b|\\b\\d{1,2}\\b`, "g"))) {
    if (m[0] === "meia hora") { total += 1800; continue; }
    if (m[1]) { ultima = m[2].startsWith("h") ? 3600 : m[2].startsWith("m") ? 60 : 1; total += (N[m[1]] ?? Number(m[1])) * ultima; } else total += /^mei/.test(m[0]) ? ultima / 2 : Number(m[0]) * (ultima / 60);  // "1 hora e meia", "1h30"
  }
  return Math.round(total);
}

// null = não é timer nem despertador; { acao: "timer", segundos, texto } | { acao: "ver" } | { acao: "parar" } | { acao: "alarme", pedido }.
export function interpretarTimer(texto, agora = new Date()) {
  const t = simples(texto).replace(/(\d)h(\d{1,2})\b/g, "$1h $2");
  if (VER.test(t)) return { acao: "ver" };
  if (SILENCIAR.test(t)) return { acao: "silenciar" };
  if (PARAR.test(t)) return { acao: "parar" };
  const m = TIMER.exec(t) || AVISA.exec(t);
  if (m) return { acao: "timer", segundos: lerDuracao(m[1]), texto: m[2] ? trechoOriginal(texto, m[2], true).slice(0, 60) : "" };
  const a = ALARME.exec(simples(texto));
  if (!a) return null;
  if (!a[1] && !/^me /.test(simples(texto)) && !/^(?:cri|coloc|poe|ponh|bot|ativ|lig|marc|marqu|program)/.test(simples(texto))) return null;
  return { acao: "alarme", pedido: interpretarLembrete(`me lembre de acordar ${a[1]}`, agora) ?? { erro: "quando" } };
}

export const duracaoTexto = (s) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), seg = s % 60;
  const partes = [[h, "hora"], [m, "minuto"], [seg, "segundo"]].filter(([n]) => n).map(([n, u]) => `${n} ${u}${n > 1 ? "s" : ""}`);
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : partes[0] ?? "0 segundos";
};

export const lerTimers = async (memoria) => ((await memoria.meta("timers")) ?? []).filter((t) => Number.isFinite(t?.fim));

export async function responderTimer(texto, memoria, agora = new Date(), aoMudar = () => {}) {
  const p = interpretarTimer(texto, agora);
  if (!p) return null;
  if (p.acao === "alarme") {
    const l = p.pedido;
    if (l.erro) return l.erro === "quando" || l.erro === "texto" ? "A que horas? Diga, por exemplo: \"me acorda às 7h\" ou \"despertador às 6h30 de segunda a sexta\"." : ERROS[l.erro];
    if (!l.temHora) return "A que horas? Diga, por exemplo: \"me acorda amanhã às 7h\".";
    const { ref, corpo, resposta } = notaDoLembrete({ ...l, tipo: "alarme" });
    await memoria.guardar(ref, corpo, "lembrete");
    aoMudar();
    return resposta.replace(/ O aviso sai na hora.*$/, "") + "\nAtenção: ele só toca com a Jarvis aberta e a tela ligada. Para acordar sem risco, use também o despertador do celular.";
  }
  const timers = await lerTimers(memoria), agoraMs = agora.getTime(), ativos = timers.filter((t) => t.fim > agoraMs);
  const linha = (t) => `faltam ${duracaoTexto(Math.ceil((t.fim - agoraMs) / 1000))}${t.texto ? ` (${t.texto})` : ""}`;
  if (p.acao === "ver") return ativos.length ? `**Timers:** ${ativos.map(linha).join("; ")}.` : "Nenhum timer ligado. Diga, por exemplo: \"timer de 5 minutos\".";
  if (p.acao === "silenciar") {
    aoMudar(true);
    return "Pronto, nada tocando. O que se repete continua marcado; para tirar de vez, diga: \"apagar despertador\" ou \"cancelar timer\".";
  }
  if (p.acao === "parar") {
    await memoria.definirMeta("timers", []);
    aoMudar(true);
    return ativos.length ? `Cancelei ${ativos.length > 1 ? `os ${ativos.length} timers` : "o timer"}.` : "Nenhum timer ligado.";
  }
  if (p.segundos < 1 || p.segundos > MAX_S) return "O timer pode ir de 1 segundo a 24 horas.";
  if (ativos.length >= MAX_TIMERS) return `Já há ${MAX_TIMERS} timers ligados. Diga "cancelar timer" para recomeçar.`;
  const fim = agoraMs + p.segundos * 1000, d = new Date(fim);
  await memoria.definirMeta("timers", [...ativos, { fim, texto: p.texto }]);
  aoMudar();
  return `Timer de ${duracaoTexto(p.segundos)}${p.texto ? ` (${p.texto})` : ""} ligado: toca às ${dois(d.getHours())}:${dois(d.getMinutes())}. Deixe a Jarvis aberta, com a tela ligada.`;
}

// Tira da lista os timers que terminaram e devolve os avisos. Terminou há mais de um minuto (app fechado): avisa sem tocar.
export async function timersVencidos(memoria, agora = new Date()) {
  const timers = await lerTimers(memoria), agoraMs = agora.getTime(), prontos = timers.filter((t) => t.fim <= agoraMs);
  if (prontos.length) await memoria.definirMeta("timers", timers.filter((t) => t.fim > agoraMs));
  return prontos.map((t) => {
    const atraso = agoraMs - t.fim > 60000, h = new Date(t.fim);
    return { texto: `⏲️ Timer${t.texto ? ` de ${t.texto}` : ""} terminou${atraso ? ` às ${dois(h.getHours())}:${dois(h.getMinutes())}, com a Jarvis fechada` : ""}.`, tipo: atraso ? "" : "timer" };
  });
}
