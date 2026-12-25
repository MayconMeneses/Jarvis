// Entende o pedido de lembrete em português: tira da frase o QUÊ e o QUANDO (dia, dia da semana, data, hora, "em 10 minutos").
// Regra compartilhada com o PC (jarvis/local/lembrete_frase.py): testes/dados/basico.json.
import { MESES, dataPorExtenso, dois, fold, isoData } from "./util.js";
import { codigoRepeticao, lerRepeticao, proximaVez, repeticaoTexto } from "./lembrete-repetir.js";

const GATILHO = /^(?:(?:ei|oi|ola)[\s,]+)?(?:jarvis[\s,:!.]+)?(?:por favor[\s,]+)?(?:(?:(?:voce|vc)\s+)?(?:pode|poderia|consegue)\s+)?(?:me\s+(?:lembr(?:a|e|ar)|avis(?:a|e|ar))|(?:lembr(?:a|e|ar)|avis(?:a|e|ar))-me|(?:(?:cri(?:a|e|ar)|adicion(?:a|e|ar)|coloqu?(?:a|e|ar)|faca|novo)\s+)?(?:um\s+)?(?:novo\s+)?lembrete(?!\s+(?:semanal|do instagram|de instagram)))(?=[\s:,]|$)[\s:,]*/;
const FRACO = /^(?:lembr(?:a|e)|avis(?:a|e))\s+(?=.*\s(?:hoje|amanha|dia \d{1,2}|em \d+ dias?)[\s.!?]*$)/;  // "lembre de X amanhã" (sem o "me"), só com a data no fim
const NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30 };
const SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const PRE = "(?:(?:para|pra)\\s+)?";
const RELATIVO = new RegExp(`\\b${PRE}(?:em|daqui a|dentro de)\\s+(?:(meia hora)|(\\d{1,3}|${Object.keys(NUM).join("|")})\\s+(minutos?|min|horas?|h|dias?|semanas?))\\b`);
const DATA = [
  ["dias", new RegExp(`\\b${PRE}(depois de amanha|amanha|hoje)\\b`)],
  ["dmy", new RegExp(`\\b${PRE}(?:no\\s+)?(?:dia\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?\\b`)],
  ["mes", new RegExp(`\\b${PRE}(?:no\\s+)?(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${MESES.map(fold).join("|")})(?:\\s+de\\s+(\\d{4}))?\\b`)],
  ["dia", new RegExp(`\\b${PRE}(?:no\\s+)?dia\\s+(\\d{1,2})\\b`)],
  ["semana", new RegExp(`(?:\\b(?:para|pra|na|no|nesta|neste|nessa|nesse|esta|este|essa|esse)\\s+(?:a\\s+|o\\s+)?(?:proxim[ao]\\s+)?|\\bproxim[ao]\\s+|^)(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?(?:\\s+que vem)?\\b(?!\\s+(?:parcela|via|vez|etapa|fase|parte|prestacao|dose))`)],
  ["semana", /\b(segunda|terca|quarta|quinta|sexta)[- ]feira(?:\s+que vem)?\b/],
  ["semana", /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:\s+que vem)?(?=\s+as\s+\d|\s*$)/],
];
const TURNO = "(?:\\s+(?:da|de|a)\\s+(manha|madrugada|tarde|noite))?";
const HORA = [
  // "às 3" sem "h" só é hora se a frase acaba ali ou segue para outra parte do pedido: "buscar as 3 crianças" não é hora.
  new RegExp(`\\b${PRE}(?:as|a|pelas)\\s+(\\d{1,2})(?:\\s*(?:h|:)\\s*(\\d{2})(?:min)?|\\s*h(?:oras?)?\\b|\\s+horas?\\b|(?=\\s*$|\\s*,|\\s+(?:e meia|d[aeo]|para|pra|que|hoje|amanha|depois|n[ao]|dia|proxim[ao]|${SEMANA.join("|")})\\b))(\\s+e\\s+meia)?(?![\\d/%])${TURNO}`),
  new RegExp(`\\b(\\d{1,2})(?:h(\\d{2})?|:(\\d{2}))\\b${TURNO}`),
];
const PONTO = /\b(?:ao|a|as)\s+(meio[- ]dia|meia[- ]noite)\b/;
const PARTE = /\b(?:de|pela|a|na)\s+(manha|tarde|noite)\b/;
const PADRAO_PARTE = { manha: 9, tarde: 15, noite: 20 };

export const ERROS = {
  quando: "Para quando? Diga, por exemplo: \"me lembre de pagar a luz amanhã às 9h\" ou \"na sexta às 14h\".",
  texto: "De que eu devo lembrar você? Diga, por exemplo: \"me lembre de beber água amanhã às 9h\".",
  passou: "Esse dia ou horário já passou. Diga uma data no futuro.",
  invalida: "Essa data ou hora não existe. Confira e diga de novo.",
  longe: "Só consigo guardar lembretes para até um ano à frente.",
  repetir: "Sei repetir todo dia, em dias da semana ou todo mês. Diga, por exemplo: \"me lembre de tomar o remédio todo dia às 8h\" ou \"toda segunda às 19h\".",
};

const dataValida = (a, m, d) => { const x = new Date(a, m, d); return x.getFullYear() === a && x.getMonth() === m && x.getDate() === d ? x : null; };

// null = não é pedido de lembrete; { erro } ou { texto, quando: Date, temHora, repete? } (repete: ver lembrete-repetir.js).
export function interpretarLembrete(frase, agora = new Date()) {
  let original = String(frase).normalize("NFC").replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  let baixo = fold(original);
  if (baixo.length !== original.length) original = baixo;  // letra que muda de tamanho sem acento: trabalha só com a versão simples
  const forte = GATILHO.exec(baixo), inicio = forte || FRACO.exec(baixo);
  if (!inicio || (!forte && /\bque\b/.test(baixo.slice(0, inicio[0].length + 4)) && !/\s(?:hoje|amanha|dia \d{1,2}|em \d+ dias?)$/.test(baixo))) return null;
  const tirar = (de, tamanho) => { original = original.slice(0, de) + " " + original.slice(de + tamanho); baixo = baixo.slice(0, de) + " " + baixo.slice(de + tamanho); };
  tirar(0, inicio[0].length);
  original = original.slice(1); baixo = baixo.slice(1);
  const pegar = (regra) => { const m = regra.exec(baixo); if (m) tirar(m.index, m[0].length); return m; };

  let dia = null, hora = null, momento = null;
  let codigo = "";
  const repete = lerRepeticao(pegar);
  if (repete?.erro) return repete;
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const somar = (n) => new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n);
  const rel = pegar(RELATIVO);
  if (rel) {
    const n = rel[1] ? 30 : Number(rel[2]) || NUM[rel[2]] || 0, u = rel[1] ? "min" : rel[3];
    if (/^(dia|semana)/.test(u)) dia = somar(n * (u.startsWith("s") ? 7 : 1));
    else { momento = new Date(agora.getTime() + n * (u.startsWith("h") ? 3600000 : 60000)); momento.setSeconds(0, 0); }
  }
  if (!momento) {
    // Hora antes do dia: em "dia 5 às 15h" cada um tem a sua marca, e "7 e meia da noite" não pode sobrar no texto.
    const ponto = pegar(PONTO);
    if (ponto) hora = ponto[1].startsWith("meio") ? [12, 0] : [24, 0];
    else {
      const m = pegar(HORA[0]) || pegar(HORA[1]);
      if (m) {
        const primeira = m.length === 5 && /^\D/.test(m[0]);
        let h = Number(m[1]);
        const min = primeira && m[3] ? 30 : Number(m[2] ?? (primeira ? 0 : m[3]) ?? 0) || 0, turno = m[4];
        if (/tarde|noite/.test(turno || "") && h < 12) h += 12;
        else if (turno === "noite" && h === 12) h = 24;
        if (h > 24 || min > 59 || (h === 24 && min && turno !== "noite")) return { erro: "invalida" };
        hora = [h, min];
      }
    }
    for (const [tipo, regra] of dia ? [] : DATA) {
      const m = pegar(regra);
      if (!m) continue;
      if (tipo === "dias") { dia = somar({ hoje: 0, amanha: 1 }[m[1]] ?? 2); }
      else if (tipo === "semana") {  // "na sexta às 14h" dito numa sexta de manhã é hoje; "na próxima sexta", ou com a hora já passada, é a da outra semana
        const falta = (SEMANA.indexOf(m[1]) - hoje.getDay() + 7) % 7;
        const aindaHoje = hora && !/proxim|que vem/.test(m[0]) && hora[0] * 60 + hora[1] > agora.getHours() * 60 + agora.getMinutes();
        dia = somar(falta || (aindaHoje ? 0 : 7));
      }
      else {
        const d = Number(m[1]), mes = tipo === "dmy" ? Number(m[2]) - 1 : tipo === "mes" ? MESES.map(fold).indexOf(m[2]) : null;
        if (d < 1 || d > 31 || (mes !== null && (mes < 0 || mes > 11))) return { erro: "invalida" };
        if (mes === null) {  // "dia 5": o próximo dia 5 que existir
          for (let k = 0; k < 4 && !(dia && dia >= hoje); k++) dia = dataValida(hoje.getFullYear() + Math.floor((hoje.getMonth() + k) / 12), (hoje.getMonth() + k) % 12, d);
        } else {
          dia = dataValida(m[3] ? Number(m[3]) : hoje.getFullYear(), mes, d);
          if (!m[3] && (!dia || dia < hoje)) dia = dataValida(hoje.getFullYear() + 1, mes, d);
        }
        if (!dia) return { erro: "invalida" };
      }
      break;
    }
    if (!hora) { const p = pegar(PARTE); if (p) hora = [PADRAO_PARTE[p[1]], 0]; }
    hora ??= repete?.hora ?? null;
    if (repete) {  // a primeira vez: a partir do dia dito, ou de agora; sem hora, começa no próximo dia que valer
      const antes = dia && dia > hoje ? new Date(dia.getTime() - 1) : hora ? agora : new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 23, 59);
      codigo = codigoRepeticao(repete, dia ?? hoje);
      momento = proximaVez(codigo, antes, ...(hora ?? [0, 0]));
    } else if (dia || hora) {
      const base = dia ?? hoje, [h, min] = hora ?? [0, 0];
      momento = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, min);
      if (!dia && momento <= agora) momento = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1, h, min);
    }
  }
  const temHora = Boolean(hora) || Boolean(rel && !dia);
  const texto = original.replace(/\s+/g, " ").trim().replace(/^(?:[,:;-]\s*)?(?:(?:de|do|da|que|para|pra)\s+)?/i, "").replace(/(?:[\s,;:-]+(?:de|para|pra|na|no|em|as|às))?[\s,;:-]*$/i, "").replace(/\s+a partir$/i, "").trim();
  if (!texto) return { erro: "texto" };
  if (!momento) return !forte || !/^(?:(?:de|para|pra)\s+)?[a-z]+r\b/.test(baixo.trim()) ? null : { erro: "quando" };
  if (temHora ? momento <= agora : momento < hoje) return { erro: "passou" };
  if (momento - agora > 366 * 86400000) return { erro: "longe" };
  return { texto, quando: momento, temHora, ...(codigo ? { repete: codigo } : {}) };
}

export const horaTexto = (d) => `${dois(d.getHours())}:${dois(d.getMinutes())}`;

// Nota guardada na memória: a primeira linha "Para: AAAA-MM-DD" (com HH:MM se houver hora, e " | repete: ..." se repetir) é lida por
// lembretes.js e hud-briefing.js. O resto da nota é o texto do lembrete.
export const cabecalho = (quando, temHora, repete = "", tipo = "") => `Para: ${isoData(quando)}${temHora ? " " + horaTexto(quando) : ""}${repete ? ` | repete: ${repete}` : ""}${tipo ? ` | tipo: ${tipo}` : ""}`;

export function notaDoLembrete({ texto, quando, temHora, repete = "", tipo = "" }) {
  const hora = temHora ? horaTexto(quando) : "", h = hora ? hora.replace(":", "h") + " " : "";
  const dia = `${dataPorExtenso(quando)}${hora ? `, às ${hora}` : ""}`, nome = tipo === "alarme" ? "Despertador" : "Lembrete";
  const quandoAvisa = hora ? "O aviso sai na hora se a Jarvis estiver aberta; se não, quando você abrir." : "Aparece quando você abrir a Jarvis nesse dia.";
  return { ref: `Lembretes/${repete ? repeticaoTexto(repete).replace(/,/g, "") : isoData(quando)} ${h}${texto.slice(0, 40)}`, corpo: `${cabecalho(quando, temHora, repete, tipo)}\n${texto}`,
    resposta: repete
      ? `Combinado! ${nome} de "${texto}" ${repeticaoTexto(repete)}${hora ? `, às ${hora}` : ""}. A primeira vez é ${dia}. ${quandoAvisa}`
      : `Combinado! ${nome} de "${texto}" para ${dia}. ${quandoAvisa}` };
}
