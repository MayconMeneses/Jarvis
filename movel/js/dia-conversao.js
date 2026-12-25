// Conversão de medidas, sem internet, e de moedas (cotação do Banco Central Europeu, pela internet). Mesma regra no PC (jarvis/local/dia/conversao.py).
import { formatarNumero } from "./calculo.js";
import { simples } from "./dia-datas.js";

// [grupo, nomes, quanto vale na unidade base do grupo, como mostrar]
const UNIDADES = [
  ["comprimento", "mm|milimetros?", 0.001, "mm"], ["comprimento", "cm|centimetros?", 0.01, "cm"], ["comprimento", "m|metros?", 1, "m"], ["comprimento", "km|quilometros?|kilometros?", 1000, "km"],
  ["comprimento", "milhas?", 1609.344, "milhas"], ["comprimento", "pes?", 0.3048, "pés"], ["comprimento", "polegadas?", 0.0254, "polegadas"], ["comprimento", "jardas?", 0.9144, "jardas"],
  ["massa", "mg|miligramas?", 0.001, "mg"], ["massa", "g|gramas?", 1, "g"], ["massa", "kg|quilos?|quilogramas?|kilos?", 1000, "kg"], ["massa", "toneladas?", 1e6, "toneladas"],
  ["massa", "libras?", 453.59237, "libras"], ["massa", "oncas?", 28.349523125, "onças"], ["massa", "arrobas?", 15000, "arrobas"],
  ["volume", "ml|mililitros?", 0.001, "ml"], ["volume", "l|litros?", 1, "litros"], ["volume", "metros? cubicos?|m3", 1000, "m³"], ["volume", "galao|galoes", 3.785411784, "galões americanos"],
  ["volume", "xicaras?", 0.24, "xícaras de 240 ml"], ["volume", "colher(?:es)? de sopa", 0.015, "colheres de sopa"], ["volume", "colher(?:es)? de cha", 0.005, "colheres de chá"],
  ["tempo", "segundos?", 1, "segundos"], ["tempo", "min|minutos?", 60, "minutos"], ["tempo", "h|horas?", 3600, "horas"], ["tempo", "dias?", 86400, "dias"], ["tempo", "semanas?", 604800, "semanas"],
  ["area", "metros? quadrados?|m2", 1, "m²"], ["area", "quilometros? quadrados?|km2", 1e6, "km²"], ["area", "hectares?", 10000, "hectares"], ["area", "acres?", 4046.8564224, "acres"],
  ["velocidade", "km/h|quilometros? por hora", 1, "km/h"], ["velocidade", "m/s|metros? por segundo", 3.6, "m/s"], ["velocidade", "mph|milhas? por hora", 1.609344, "milhas por hora"],
  ["dados", "kb|quilobytes?", 1, "KB"], ["dados", "mb|megas?|megabytes?", 1024, "MB"], ["dados", "gb|gigas?|gigabytes?", 1048576, "GB"], ["dados", "tb|teras?|terabytes?", 1073741824, "TB"],
  ["temperatura", "(?:graus? )?celsius|c", "c", "°C"], ["temperatura", "(?:graus? )?fahrenheit|f", "f", "°F"], ["temperatura", "(?:graus? )?kelvin|k", "k", "K"],
];
const MOEDAS = [["USD", "dolar(?:es)?(?: americanos?)?|usd|us\\$", "dólar", "dólares"], ["EUR", "euros?|eur", "euro", "euros"], ["BRL", "real|reais|brl|r\\$", "real", "reais"], ["GBP", "libras? esterlinas?|gbp", "libra esterlina", "libras esterlinas"],
  ["JPY", "ienes?|jpy", "iene", "ienes"], ["CHF", "francos? suicos?|chf", "franco suíço", "francos suíços"], ["CAD", "dolar(?:es)? canadenses?|cad", "dólar canadense", "dólares canadenses"]];
const casa = (nomes, t) => new RegExp(`^(?:${nomes})$`).test(t);
const unidade = (t) => UNIDADES.find((u) => casa(u[1], t));
const moeda = (t) => MOEDAS.find((m) => casa(m[1], t));

export function lerNumero(t) {
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t)) t = t.replace(/\./g, "");
  return Number(t.replace(",", "."));
}
const NUM = "(\\d+(?:[.,]\\d+)*|(?:uma|um|meia|meio)\\b)";
const valorDe = (t) => ({ um: 1, uma: 1, meio: 0.5, meia: 0.5 })[t] ?? lerNumero(t);
const DIRETO = new RegExp(`^(?:(?:quanto (?:e|sao|da|vale|valem|custa|custam)|convert\\w+|transform\\w+|pass\\w+)\\s+)?(us\\$|r\\$)?\\s*${NUM}\\s*(.*?)\\s+(?:em|para|pra)\\s+(.+)$`);
const INVERSO = new RegExp(`^(?:quantos?|quantas?)\\s+(.+?)\\s+(?:sao|tem|ha|e|da|dao|cabem|existem|equivalem?)\\s+(?:em\\s+)?${NUM}\\s*(.+)$`);
const COTACAO = /^(?:(?:qual (?:e )?|me (?:diga|diz|fala) |ver )?(?:a |o )?(?:cotacao|preco|valor) (?:do |da |de )?|(?:quanto|como|a quanto) (?:esta|ta|custa|vale|e) (?:o |a |um |uma )?|)(.+?)(?: (?:hoje|agora|em reais))?$/;

const nomeUnidade = (nome, v) => (v !== 1 ? nome : nome.replace(/^colheres/, "colher").replace(/^galões americanos/, "galão americano").replace(/^([a-zà-ÿ]{2,})s\b/i, "$1"));
const arredondar = (v) => (Math.abs(v) >= 1000 ? Math.round(v * 100) / 100 : Number(v.toPrecision(6)));

// null = não é conversão; { valor, de, para, resultado } em medidas; { moeda: true, valor, de, para } em dinheiro (falta buscar a cotação); { erro }.
export function interpretarConversao(texto) {
  const t = simples(texto);
  const direto = DIRETO.exec(t), inverso = direto ? null : INVERSO.exec(t);
  if (direto || inverso) {
    const valor = valorDe(direto ? direto[2] : inverso[2]);
    const de = (direto ? `${direto[1] || ""}${direto[3]}` : inverso[3]).trim(), para = (direto ? direto[4] : inverso[1]).trim();
    if (!Number.isFinite(valor)) return null;
    const md = moeda(de) || (de.startsWith("libra") && moeda(para) ? MOEDAS[3] : null), mp = moeda(para) || (para.startsWith("libra") && md ? MOEDAS[3] : null);
    if (md && mp) return { moeda: true, valor, de: md[0], para: mp[0] };
    const ud = unidade(de.replace(/^graus?$/, "celsius")), up = unidade(para);
    if (!ud || !up) return null;
    if (ud[0] !== up[0]) return { erro: `Não dá para converter ${ud[3]} em ${up[3]}: são medidas de coisas diferentes.` };
    return { valor, de: ud[3], para: up[3], resultado: arredondar(ud[0] === "temperatura" ? temperatura(valor, ud[2], up[2]) : (valor * ud[2]) / up[2]) };
  }
  const c = COTACAO.exec(t), m = c && moeda(c[1]);
  // "real" sozinho não é pedido de cotação; "dólar" ou "dólar hoje" é.
  return m && m[0] !== "BRL" ? { moeda: true, valor: 1, de: m[0], para: "BRL" } : null;
}

function temperatura(v, de, para) {
  const c = de === "c" ? v : de === "f" ? ((v - 32) * 5) / 9 : v - 273.15;
  return para === "c" ? c : para === "f" ? (c * 9) / 5 + 32 : c + 273.15;
}

export const SERVICO_COTACAO = "https://api.frankfurter.dev/v1/latest";
const dinheiro = (v) => v.toFixed(Math.abs(v) >= 0.1 || v === 0 ? 2 : 4).replace(".", ",").replace(/\B(?=(\d{3})+(?=,))/g, ".");
const nomeMoeda = (sigla, v) => MOEDAS.find((m) => m[0] === sigla)[v === 1 ? 2 : 3];

export async function responderConversao(texto, buscar) {
  const r = interpretarConversao(texto);
  if (!r) return null;
  if (r.erro) return r.erro;
  if (!r.moeda) return `${formatarNumero(r.valor)} ${nomeUnidade(r.de, r.valor)} = **${formatarNumero(r.resultado)} ${nomeUnidade(r.para, r.resultado)}**.`;
  if (r.de === r.para) return "É a mesma moeda.";
  let taxa, data;
  try {
    const resposta = await buscar(`${SERVICO_COTACAO}?base=${r.de}&symbols=${r.para}`);
    const corpo = resposta.ok ? await resposta.json() : null;
    taxa = corpo?.rates?.[r.para]; data = /^(\d{4})-(\d{2})-(\d{2})$/.exec(corpo?.date ?? "");
  } catch { taxa = null; }
  if (!(Number.isFinite(taxa) && taxa > 0) || !data) return "Não consegui ver a cotação agora (sem internet ou serviço fora do ar). Tente de novo daqui a pouco.";
  return `${formatarNumero(r.valor)} ${nomeMoeda(r.de, r.valor)} = **${dinheiro(r.valor * taxa)} ${nomeMoeda(r.para, 2)}**.\nCotação de referência de ${data[3]}/${data[2]}/${data[1]} (Banco Central Europeu). O banco ou a casa de câmbio cobra outro valor.`;
}
