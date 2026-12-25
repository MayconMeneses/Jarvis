// Pedidos do dia a dia sem IA: timer, lembretes guardados, gastos, listas, datas, conversões e o resumo de hoje. Mesma ordem no PC (jarvis/local/dia/__init__.py).
import { interpretarConversao, responderConversao } from "./dia-conversao.js";
import { dataPorExtenso, isoData } from "./util.js";
import { interpretarData, responderData, simples } from "./dia-datas.js";
import { interpretarGasto, responderGasto, temGastos } from "./dia-gastos.js";
import { interpretarLista, lerLista, responderLista } from "./dia-listas.js";
import { interpretarTimer, responderTimer } from "./dia-timer.js";
import { interpretarGestao, lerLembretes, responderGestao } from "./lembretes.js";
import { horaTexto } from "./lembrete-frase.js";

const HOJE = /^(?:o que (?:eu )?tenho (?:(?:para|pra|de) (?:fazer )?)?hoje|o que tem (?:para|pra) (?:mim )?hoje|como (?:esta|e|vai ser|sera) (?:o )?meu dia|(?:o )?meu dia|resumo do (?:meu )?dia|(?:o )?que tenho (?:para|pra) hoje)$/;
// "quanto gastei este mês?" sozinho pode ser uso de IA: quem decide é motor-uso.js, que olha se há gastos anotados.
const TALVEZ_IA = /^quanto (?:eu )?gastei(?: (?:n?este|n?esse) mes)?$/;

// Gastos, listas e o resumo do dia: nem o pedido nem a resposta seguem para a IA na próxima pergunta.
export const particular = (texto) => ["gastos", "lista", "hoje"].includes(tipoDoDia(texto)) || Boolean(interpretarGasto(texto));

export function tipoDoDia(texto, agora) {
  if (HOJE.test(simples(texto))) return "hoje";
  if (interpretarTimer(texto, agora)) return "timer";
  if (interpretarGestao(texto)) return "lembretes";
  const gasto = interpretarGasto(texto);
  if (gasto && !(gasto.vago && TALVEZ_IA.test(simples(texto)))) return "gastos";
  if (interpretarLista(texto)) return "lista";
  if (interpretarData(texto, agora)) return "datas";
  return interpretarConversao(texto) ? "conversao" : null;
}

const HANDLERS = {
  _timer(texto) { return responderTimer(texto, this.memoria, this.agora(), (parar) => this.aoMudarTimer?.(parar)); },
  _lembretes(texto) { if (interpretarGestao(texto)?.alarme) this.aoMudarTimer?.(true); return responderGestao(texto, this.memoria, this.agora()); },
  _gastos(texto) { return responderGasto(texto, this.memoria, this.agora()); },
  _lista(texto) { return responderLista(texto, this.memoria); },
  _datas(texto) { return responderData(texto, this.agora()); },
  _conversao(texto) { return responderConversao(texto, this.buscar); },

  async _hoje() {
    const agora = this.agora(), hoje = isoData(agora), partes = [`**${dataPorExtenso(agora)}**`];
    const lembretes = (await lerLembretes(this.memoria)).filter((l) => isoData(l.quando) === hoje && (!l.temHora || l.quando >= agora));
    partes.push(lembretes.length ? "**Lembretes:**\n" + lembretes.map((l) => `- ${l.temHora ? horaTexto(l.quando) + ": " : ""}${l.texto}`).join("\n") : "Nenhum lembrete para o resto do dia.");
    const tarefas = await lerLista(this.memoria, "tarefas");
    partes.push(tarefas.length ? "**Tarefas:**\n" + tarefas.slice(0, 10).map((t) => `- ${t}`).join("\n") + (tarefas.length > 10 ? `\n- e mais ${tarefas.length - 10}` : "") : "Nenhuma tarefa anotada.");
    if (this.pc && await this.pc.pareado()) partes.push("**Agenda do PC:**\n" + await this._pc_agenda());  // PC desligado: a resposta explica, e o resto do dia continua aqui
    return partes.join("\n\n");
  },
};

// Gasto da pessoa quando ela já anota gastos; senão devolve null e vale o uso de IA.
export async function gastoSeHouver(texto, memoria, agora) {
  if (!interpretarGasto(texto)?.vago || !await temGastos(memoria)) return null;
  return `${await responderGasto(texto, memoria, agora)}\n\nPara ver o gasto com IA, diga: "uso de IA".`;
}

export function instalarDia(Motor) { Object.assign(Motor.prototype, HANDLERS); }
