// Repetição de lembretes: "todo dia", "toda segunda e quarta", "de segunda a sexta", "todo dia 5".
// Guardada como texto curto: "diario", "semanal:1,3" (0 = domingo) ou "mensal:5". Mesma regra no PC (jarvis/local/lembrete_repetir.py).
const SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const NOMES = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const UM = "(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)s?(?:[- ]feiras?)?";
const PADRAO_PARTE = { manha: 9, tarde: 15, noite: 20 };

const REGRAS = [
  ["cada", /\b(?:a\s+|de\s+)?cada\s+(?:\d+|uma?|duas?|dois|tres|meia)\b|\bde (?:\d+|hora) em (?:\d+|hora)\b/],
  ["mensal", /\btod[oa]\s+dia\s+(\d{1,2})\b(?!\s*(?:h\b|:|horas?))(?:\s+(?:do|de cada)\s+mes)?/],
  ["uteis", /\b(?:de\s+)?segunda(?:[- ]feira)?\s+a\s+sexta(?:[- ]feira)?\b|\b(?:tod[oa]s?\s+(?:os\s+)?|nos\s+)dias?\s+(?:uteis|util|de semana)\b/],
  ["fds", /\b(?:tod[oa]s?\s+(?:os\s+)?|nos\s+)(?:fins?|finais|final)\s+de\s+semana\b/],
  ["semanal", new RegExp(`\\btod[oa]s?\\s+(?:[oa]s?\\s+)?(${UM}(?:(?:\\s*,\\s*|\\s+e\\s+)(?:tod[oa]s?\\s+)?(?:[oa]s?\\s+)?${UM})*)`)],
  ["parte", /\btod[oa]s?\s+(?:[oa]s?\s+)?(manha|tarde|noite)s?\b/],
  ["semana", /\btod[oa]s?\s+(?:as\s+)?semanas?\b|\bsemanalmente\b/],
  ["mes", /\btod[oa]s?\s+(?:os\s+)?mes(?:es)?\b|\bmensalmente\b/],
  ["diario", /\btod[oa]s?\s+(?:os\s+)?(?:santos?\s+)?dias?\b|\bdiariamente\b/],
];

// `pegar(regra)` tira o trecho da frase e devolve o achado. null = não repete; { erro } ou { tipo, dias?, dia?, hora? }.
export function lerRepeticao(pegar) {
  for (const [tipo, regra] of REGRAS) {
    const m = pegar(regra);
    if (!m) continue;
    if (tipo === "cada") return { erro: "repetir" };
    if (tipo === "mensal") { const dia = Number(m[1]); return dia >= 1 && dia <= 31 ? { tipo, dia } : { erro: "invalida" }; }
    if (tipo === "uteis") return { tipo: "semanal", dias: [1, 2, 3, 4, 5] };
    if (tipo === "fds") return { tipo: "semanal", dias: [0, 6] };
    if (tipo === "semanal") return { tipo, dias: [...new Set((m[1].match(/domingo|segunda|terca|quarta|quinta|sexta|sabado/g) || []).map((d) => SEMANA.indexOf(d)))].sort() };
    if (tipo === "parte") return { tipo: "diario", hora: [PADRAO_PARTE[m[1]], 0] };
    return { tipo };
  }
  return null;
}

// Regra final: "toda semana" e "todo mês" usam o dia dito na frase ("toda semana na segunda") ou o de hoje.
export function codigoRepeticao(r, dia) {
  if (r.tipo === "diario") return "diario";
  if (r.tipo === "semanal") return `semanal:${r.dias.join(",")}`;
  return r.tipo === "semana" ? `semanal:${dia.getDay()}` : `mensal:${r.dia ?? dia.getDate()}`;
}

export const repeticaoValida = (codigo) => /^(?:diario|semanal:[0-6](?:,[0-6]){0,6}|mensal:(?:[1-9]|[12]\d|3[01]))$/.test(codigo);

// Primeira vez estritamente depois de `depois`, na hora pedida. "Dia 31" em mês curto vale o último dia do mês.
export function proximaVez(codigo, depois, hora = 0, minuto = 0) {
  const [tipo, extra = ""] = codigo.split(":");
  for (let n = 0; n < 63; n++) {
    const d = new Date(depois.getFullYear(), depois.getMonth(), depois.getDate() + n, hora, minuto);
    if (d <= depois) continue;
    if (tipo === "semanal" && !extra.split(",").includes(String(d.getDay()))) continue;
    if (tipo === "mensal" && d.getDate() !== Math.min(Number(extra), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())) continue;
    return d;
  }
  return null;
}

export function repeticaoTexto(codigo) {
  const [tipo, extra = ""] = codigo.split(":");
  if (tipo === "diario") return "todo dia";
  if (tipo === "mensal") return `todo dia ${extra} do mês`;
  if (extra === "1,2,3,4,5") return "de segunda a sexta";
  if (extra === "0,6") return "todo fim de semana";
  const nomes = extra.split(",").map((d) => NOMES[Number(d)]);
  return `${/^[06]/.test(extra) ? "todo" : "toda"} ${nomes.length > 1 ? nomes.slice(0, -1).join(", ") + " e " + nomes.at(-1) : nomes[0]}`;
}
