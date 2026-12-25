// Datas, feriados e hora em outros lugares, sem internet. Mesma regra no PC (jarvis/local/dia/datas.py); casos em testes/dados/dia.json.
import { DIAS, MESES, dataPorExtenso, dois, fold } from "./util.js";

// Frase simples para casar com as regras do dia a dia: sem acento, sem "Jarvis", sem "por favor" e sem pontuação no fim.
export const simples = (texto) => fold(String(texto).normalize("NFC")).replace(/\s+/g, " ").trim()
  .replace(/^(?:(?:ei|ok|oi|ola)[\s,]+)?(?:jarvis[\s,:!.]+)?/, "").replace(/^por favor[\s,]+/, "").replace(/[\s.!?]+$/, "").replace(/[\s,]+por favor$/, "");

const dia = (a, m, d) => new Date(a, m - 1, d);
const somar = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const zerar = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const diasEntre = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);

export function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30, k = c % 4, l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return dia(ano, Math.floor(n / 31), (n % 31) + 1);
}
const domingo = (ano, mes, ordem) => { const p = dia(ano, mes, 1); return dia(ano, mes, 1 + ((7 - p.getDay()) % 7) + 7 * (ordem - 1)); };

// [nome mostrado, como a pessoa chama, data no ano, tipo]: "nacional" é feriado; "facultativo" depende da empresa ou da cidade; "comemorativa" não é feriado.
const DATAS = [
  ["Ano Novo", "ano novo|confraternizacao universal|primeiro dia do ano", (a) => dia(a, 1, 1), "nacional"],
  ["Carnaval", "carnaval|terca de carnaval", (a) => somar(pascoa(a), -47), "facultativo"],
  ["Sexta-feira Santa", "sexta-feira santa|sexta feira santa|sexta santa|paixao de cristo", (a) => somar(pascoa(a), -2), "nacional"],
  ["Páscoa", "pascoa|domingo de pascoa", pascoa, "comemorativa"],
  ["Tiradentes", "tiradentes|dia de tiradentes", (a) => dia(a, 4, 21), "nacional"],
  ["Dia do Trabalho", "dia do trabalho|dia do trabalhador", (a) => dia(a, 5, 1), "nacional"],
  ["Dia das Mães", "dia das maes", (a) => domingo(a, 5, 2), "comemorativa"],
  ["Corpus Christi", "corpus christi", (a) => somar(pascoa(a), 60), "facultativo"],
  ["Dia dos Namorados", "dia dos namorados", (a) => dia(a, 6, 12), "comemorativa"],
  ["Dia dos Pais", "dia dos pais", (a) => domingo(a, 8, 2), "comemorativa"],
  ["Independência do Brasil", "independencia|independencia do brasil|dia da independencia|sete de setembro", (a) => dia(a, 9, 7), "nacional"],
  ["Nossa Senhora Aparecida", "nossa senhora aparecida|dia de nossa senhora aparecida|dia das criancas", (a) => dia(a, 10, 12), "nacional"],
  ["Finados", "finados|dia de finados", (a) => dia(a, 11, 2), "nacional"],
  ["Proclamação da República", "proclamacao da republica", (a) => dia(a, 11, 15), "nacional"],
  ["Dia da Consciência Negra", "consciencia negra|dia da consciencia negra", (a) => dia(a, 11, 20), "nacional"],
  ["Véspera de Natal", "vespera de natal|vespera do natal", (a) => dia(a, 12, 24), "comemorativa"],
  ["Natal", "natal|dia de natal", (a) => dia(a, 12, 25), "nacional"],
  ["Véspera de Ano Novo", "vespera de ano novo|reveillon|virada do ano", (a) => dia(a, 12, 31), "comemorativa"],
];

export function feriadosDoAno(ano) {
  return DATAS.filter(([, , , tipo]) => tipo !== "comemorativa").map(([nome, , quando, tipo]) => ({ nome, data: quando(ano), tipo })).sort((x, y) => x.data - y.data);
}

// "o natal", "dia 10/01", "5 de maio de 2027", "amanhã", "daqui a 10 dias" => { data, nome? }. Sem ano: a próxima vez (hoje conta). null = não é data.
export function lerData(trecho, agora) {
  const t = trecho.trim().replace(/^(?:o|a|os|as)\s+/, ""), hoje = zerar(agora);
  const solto = { anteontem: -2, ontem: -1, hoje: 0, amanha: 1, "depois de amanha": 2 };
  if (Object.hasOwn(solto, t)) return { data: somar(hoje, solto[t]) };
  let m = /^(?:daqui a|em)\s+(\d{1,4})\s+(dias?|semanas?)$/.exec(t);
  if (m) return { data: somar(hoje, Number(m[1]) * (m[2].startsWith("s") ? 7 : 1)) };
  const existe = (a, mes, d) => { const x = new Date(a, mes, d); return x.getMonth() === mes && x.getDate() === d ? x : null; };
  m = /^(?:dia\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(t) || new RegExp(`^(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${MESES.map(fold).join("|")})(?:\\s+(?:de\\s+)?(\\d{4}))?$`).exec(t);
  if (m) {
    const mes = /^\d/.test(m[2]) ? Number(m[2]) - 1 : MESES.map(fold).indexOf(m[2]), d = Number(m[1]);
    if (m[3]) return { data: existe(Number(m[3]), mes, d) };
    for (let k = 0; k < 9; k++) { const x = existe(hoje.getFullYear() + k, mes, d); if (x && x >= hoje) return { data: x }; }
    return { data: null };
  }
  m = /^(.+?)(?:\s+(?:de|em)\s+(\d{4})|\s+(?:deste|desse) ano)?$/.exec(t);
  const achado = DATAS.find(([, nomes]) => nomes.split("|").includes(m[1]));
  if (!achado) return null;
  const doAno = (a) => ({ data: achado[2](a), nome: achado[0] });
  if (m[2]) return doAno(Number(m[2]));
  const este = doAno(hoje.getFullYear());
  return este.data >= hoje || /ano$/.test(t) && !/novo$|do ano$/.test(t) ? este : doAno(hoje.getFullYear() + 1);
}

// Lugar => fuso. Só o que a Jarvis sabe com certeza; país com vários fusos responde por uma cidade, que a resposta cita.
const LUGARES = [
  ["Tóquio (Japão)", "japao|toquio|tokyo", "Asia/Tokyo"], ["Lisboa (Portugal)", "portugal|lisboa|porto", "Europe/Lisbon"],
  ["Nova York (Estados Unidos)", "estados unidos|eua|nova york|nova iorque|new york|miami|orlando|washington|boston", "America/New_York"],
  ["Los Angeles (Estados Unidos)", "los angeles|california|san francisco|sao francisco|las vegas", "America/Los_Angeles"], ["Chicago (Estados Unidos)", "chicago|texas|houston|dallas", "America/Chicago"],
  ["Londres (Inglaterra)", "inglaterra|londres|reino unido|escocia", "Europe/London"], ["Dublin (Irlanda)", "irlanda|dublin", "Europe/Dublin"],
  ["Paris (França)", "franca|paris", "Europe/Paris"], ["Madri (Espanha)", "espanha|madri|madrid|barcelona", "Europe/Madrid"], ["Roma (Itália)", "italia|roma|milao", "Europe/Rome"],
  ["Berlim (Alemanha)", "alemanha|berlim|munique|frankfurt", "Europe/Berlin"], ["Zurique (Suíça)", "suica|zurique|genebra", "Europe/Zurich"], ["Amsterdã (Holanda)", "holanda|paises baixos|amsterda", "Europe/Amsterdam"],
  ["Bruxelas (Bélgica)", "belgica|bruxelas", "Europe/Brussels"], ["Atenas (Grécia)", "grecia|atenas", "Europe/Athens"], ["Moscou (Rússia)", "russia|moscou", "Europe/Moscow"], ["Kiev (Ucrânia)", "ucrania|kiev", "Europe/Kiev"],
  ["Istambul (Turquia)", "turquia|istambul", "Europe/Istanbul"], ["Jerusalém (Israel)", "israel|jerusalem|tel aviv", "Asia/Jerusalem"], ["Dubai (Emirados Árabes)", "dubai|emirados|emirados arabes|abu dhabi", "Asia/Dubai"],
  ["Nova Délhi (Índia)", "india|nova delhi|mumbai", "Asia/Kolkata"], ["Pequim (China)", "china|pequim|xangai", "Asia/Shanghai"], ["Hong Kong", "hong kong", "Asia/Hong_Kong"], ["Seul (Coreia do Sul)", "coreia|coreia do sul|seul", "Asia/Seoul"],
  ["Singapura", "singapura", "Asia/Singapore"], ["Bangkok (Tailândia)", "tailandia|bangkok", "Asia/Bangkok"], ["Sydney (Austrália)", "australia|sydney|sidney|melbourne", "Australia/Sydney"], ["Auckland (Nova Zelândia)", "nova zelandia|auckland", "Pacific/Auckland"],
  ["Toronto (Canadá)", "canada|toronto|montreal", "America/Toronto"], ["Vancouver (Canadá)", "vancouver", "America/Vancouver"], ["Cidade do México (México)", "mexico|cidade do mexico", "America/Mexico_City"],
  ["Buenos Aires (Argentina)", "argentina|buenos aires", "America/Argentina/Buenos_Aires"], ["Santiago (Chile)", "chile|santiago", "America/Santiago"], ["Montevidéu (Uruguai)", "uruguai|montevideu", "America/Montevideo"],
  ["Assunção (Paraguai)", "paraguai|assuncao", "America/Asuncion"], ["Bogotá (Colômbia)", "colombia|bogota", "America/Bogota"], ["Lima (Peru)", "peru|lima", "America/Lima"], ["La Paz (Bolívia)", "bolivia|la paz", "America/La_Paz"],
  ["Joanesburgo (África do Sul)", "africa do sul|joanesburgo|cidade do cabo", "Africa/Johannesburg"], ["Luanda (Angola)", "angola|luanda", "Africa/Luanda"], ["Maputo (Moçambique)", "mocambique|maputo", "Africa/Maputo"], ["Cairo (Egito)", "egito|cairo", "Africa/Cairo"],
  ["Brasília", "brasil|brasilia|sao paulo|rio de janeiro|rio|belo horizonte|curitiba|porto alegre|florianopolis|goiania|vitoria", "America/Sao_Paulo"], ["Salvador", "salvador|bahia", "America/Bahia"],
  ["Fortaleza", "fortaleza|ceara|natal|joao pessoa|teresina|sao luis", "America/Fortaleza"], ["Recife", "recife|pernambuco", "America/Recife"], ["Belém", "belem|para", "America/Belem"],
  ["Manaus", "manaus|amazonas", "America/Manaus"], ["Cuiabá", "cuiaba|mato grosso", "America/Cuiaba"], ["Campo Grande", "campo grande|mato grosso do sul", "America/Campo_Grande"], ["Porto Velho", "porto velho|rondonia", "America/Porto_Velho"],
  ["Boa Vista", "boa vista|roraima", "America/Boa_Vista"], ["Rio Branco", "rio branco|acre", "America/Rio_Branco"], ["Fernando de Noronha", "fernando de noronha|noronha", "America/Noronha"],
];
const HORA_LUGAR = /^(?:que horas?(?: (?:sao|e|tem))?|horas?|hora atual|qual (?:e )?a hora(?: atual)?)(?: agora)? (?:em|no|na|nos|nas|la em|la no|la na) (.+?)(?: agora| neste momento)?$/;

export function horaNoLugar(lugar, agora) {
  const achado = LUGARES.find(([, nomes]) => nomes.split("|").includes(lugar));
  if (!achado) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: achado[2], year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(agora).map((x) => [x.type, x.value]));
  return { nome: achado[0], hora: `${p.hour}:${p.minute}`, data: dia(Number(p.year), Number(p.month), Number(p.day)) };
}

const ATE = /^(?:(?:quantos dias|quanto tempo) (?:que )?(?:faltam? )?(?:para|pra|pro|ate)|faltam? quantos dias (?:para|pra|pro|ate)|quanto (?:que )?falta (?:para|pra|pro)) (?:(?:chegar|chegarmos) (?:em |n?o |n?a )?)?(.+)$/;
const QUE_DIA = /^(?:em )?que dia(?: da semana)? (?:e|eh|cai|sera|vai ser|vai cair|foi|caiu) (.+)$|^quando (?:e|eh|cai|sera|vai ser|vai cair|foi) (?:o |a )?(.+)$/;
const PROXIMO = /^(?:(?:qual|quando) (?:e|sera|vai ser) o |qual o |quando tem |tem )?(?:proximos? )feriados?$|^(?:quais (?:sao )?)?os proximos feriados$|^quando (?:e|vai ser) feriado$/;
const LISTA_FERIADOS = /^(?:quais (?:sao )?(?:os )?|lista (?:de |dos )?|os )?feriados(?: nacionais)?(?: (?:de|em|do ano de) (\d{4})| (?:deste|desse|este) ano| do ano)?$/;
const E_FERIADO = /^(hoje|amanha|depois de amanha) (?:e|eh|sera|vai ser) feriado$|^(?:e|tem) feriado (hoje|amanha|depois de amanha)$/;

// null = não é pergunta de data; { tipo, ... } já com tudo calculado.
export function interpretarData(texto, agora = new Date()) {
  const t = simples(texto);
  let m = HORA_LUGAR.exec(t);
  if (m) return { tipo: "hora_lugar", lugar: m[1].trim(), achado: horaNoLugar(m[1].trim(), agora) };
  if (PROXIMO.test(t)) return { tipo: "proximos" };
  if ((m = LISTA_FERIADOS.exec(t))) return { tipo: "feriados", ano: Number(m[1]) || agora.getFullYear() };
  if ((m = E_FERIADO.exec(t))) return { tipo: "e_feriado", ...lerData(m[1] || m[2], agora) };
  if ((m = ATE.exec(t))) { const r = lerData(m[1], agora); return r && { tipo: "ate", ...r }; }
  if ((m = QUE_DIA.exec(t))) { const alvo = m[1] || m[2]; if (alvo === "hoje") return null; const r = lerData(alvo, agora); return r && { tipo: "que_dia", ...r }; }
  return null;
}

const NOTA = { facultativo: " (ponto facultativo: depende da empresa ou da cidade)", nacional: "" };
const linha = (f) => `- ${dois(f.data.getDate())}/${dois(f.data.getMonth() + 1)}/${f.data.getFullYear()}, ${DIAS[f.data.getDay()]}: ${f.nome}${NOTA[f.tipo]}`;
const distancia = (n) => (n === 0 ? "é hoje" : n === 1 ? "é amanhã" : n === -1 ? "foi ontem" : n > 0 ? `faltam ${n} dias` : `foi há ${-n} dias`);

export function responderData(texto, agora = new Date()) {
  const r = interpretarData(texto, agora);
  if (!r) return null;
  const hoje = zerar(agora);
  if (r.tipo === "hora_lugar") {
    if (!r.achado) return `Não sei o fuso horário de "${r.lugar}". Tente o país ou uma cidade grande, por exemplo: "que horas são em Lisboa?".`;
    const n = diasEntre(hoje, r.achado.data);
    return `Em ${r.achado.nome} são ${r.achado.hora}${n ? ` de ${n > 0 ? "amanhã" : "ontem"}, ${DIAS[r.achado.data.getDay()]}` : ""}.`;
  }
  if (r.tipo === "proximos") return "**Próximos feriados:**\n" + [...feriadosDoAno(agora.getFullYear()), ...feriadosDoAno(agora.getFullYear() + 1)].filter((f) => f.data >= hoje).slice(0, 5).map(linha).join("\n") + "\nSó os nacionais: os da sua cidade e do seu estado não entram.";
  if (r.tipo === "feriados") return `**Feriados de ${r.ano}:**\n${feriadosDoAno(r.ano).map(linha).join("\n")}\nSó os nacionais: os da sua cidade e do seu estado não entram.`;
  if (!r.data) return "Essa data não existe. Confira e pergunte de novo.";
  const n = diasEntre(hoje, r.data), nome = r.nome ? `**${r.nome}**: ` : "";
  if (r.tipo === "e_feriado") {
    const f = feriadosDoAno(r.data.getFullYear()).find((x) => +x.data === +r.data);
    return f ? `Sim: ${dataPorExtenso(r.data)} é ${f.nome}${NOTA[f.tipo]}.` : `Não é feriado nacional (${dataPorExtenso(r.data)}). Pode haver feriado da sua cidade ou do seu estado.`;
  }
  return r.tipo === "ate" ? `${nome}${distancia(n)} (${dataPorExtenso(r.data)}).` : `${nome}${dataPorExtenso(r.data)} (${distancia(n)}).`;
}
