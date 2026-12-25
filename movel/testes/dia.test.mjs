import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { historico } from "../js/contexto.js";
import { tipoDoDia } from "../js/dia-a-dia.js";
import { interpretarConversao, responderConversao } from "../js/dia-conversao.js";
import { responderData } from "../js/dia-datas.js";
import { responderGasto } from "../js/dia-gastos.js";
import { responderLista } from "../js/dia-listas.js";
import { melhorFrase, responderPergunta, temaDaPergunta } from "../js/dia-perguntas.js";
import { ligarRelogio } from "../js/dia-relogio.js";
import { interpretarTimer, responderTimer, timersVencidos } from "../js/dia-timer.js";
import { horaTexto, interpretarLembrete, notaDoLembrete } from "../js/lembrete-frase.js";
import { proximaVez } from "../js/lembrete-repetir.js";
import { responderGestao, vencidos } from "../js/lembretes.js";
import { sistema } from "../js/contexto.js";
import { Memoria } from "../js/memoria.js";
import { Motor } from "../js/motor.js";
import { Saber } from "../js/saber.js";
import { isoData } from "../js/util.js";

process.env.TZ = "America/Sao_Paulo";  // "que horas são no Japão?" depende do fuso de quem pergunta; os casos (dados/dia.json) são de Brasília

const casos = JSON.parse(readFileSync(new URL("./dados/dia.json", import.meta.url), "utf8"));
const agora = new Date(casos.agora);
const quando = (d, h = true) => isoData(d) + (h ? " " + horaTexto(d) : "");
const cotacao = async () => ({ ok: true, json: async () => ({ date: "2026-12-24", rates: { BRL: 5.6492 } }) });
const motorCom = (memoria, extra = {}) => Object.assign(new Motor({ saber: { tecnologias: [], tipos: [], habilidades: [], explicar: () => null, linguagem: () => "" }, memoria, buscar: cotacao, agora: () => agora }), extra);

test("repetição: a frase, a primeira vez e as seguintes", () => {
  for (const [f, texto, q, temHora, repete] of casos.repete) {
    const r = interpretarLembrete(f, agora);
    assert.deepEqual([r.texto, quando(r.quando, r.temHora), r.temHora, r.repete], [texto, q, temHora, repete], f);
  }
  for (const [codigo, de, para] of casos.proxima) { const d = new Date(de.replace(" ", "T")); assert.equal(quando(proximaVez(codigo, d, d.getHours(), d.getMinutes())), para, codigo + " " + de); }
});

test("timer e despertador: duração, hora e repetição", () => {
  for (const [f, segundos, texto] of casos.timers) assert.deepEqual(interpretarTimer(f, agora), { acao: "timer", segundos, texto }, f);
  for (const [f, texto, q, repete] of casos.alarmes) { const r = interpretarTimer(f, agora); assert.deepEqual([r.acao, r.pedido.texto, quando(r.pedido.quando), r.pedido.repete ?? ""], ["alarme", texto, q, repete], f); }
});

test("datas, conversões, listas e gastos: resposta exata, a mesma do PC", async () => {
  for (const [f, resposta] of casos.datas) assert.equal(responderData(f, agora), resposta, f);
  for (const [f, resposta] of casos.conversoes) assert.equal(await responderConversao(f), resposta, f);
  for (const [f, valor, de, para] of casos.moedas) assert.deepEqual(interpretarConversao(f), { moeda: true, valor, de, para }, f);
  const memoria = new Memoria();
  for (const [f, resposta] of casos.listas) assert.equal(await responderLista(f, memoria), resposta, f);
  for (const [f, resposta] of casos.gastos) assert.equal(await responderGasto(f, memoria, agora), resposta, f);
});

test("o que não é pedido do dia a dia fica de fora", () => {
  for (const f of casos.nao) assert.equal(tipoDoDia(f, agora), null, f);
  for (const f of casos.perguntas_nao) assert.equal(temaDaPergunta(f), null, f);
  for (const [f, chaves] of casos.perguntas) assert.equal(temaDaPergunta(f).join(" "), chaves, f);
});

test("cotação: mostra a data e, sem internet, admite", async () => {
  let url = "";
  assert.match(await responderConversao("quanto é 10 dólares em reais", (u) => { url = u; return cotacao(); }), /\*\*56,49 reais\*\*[\s\S]*24\/12\/2026/);
  assert.equal(new URL(url).search, "?base=USD&symbols=BRL");  // o valor não sai do aparelho
  for (const ruim of [async () => { throw new Error("rede"); }, async () => ({ ok: false }), async () => ({ ok: true, json: async () => ({ rates: { BRL: -1 }, date: "2026-12-24" }) }), async () => ({ ok: true, json: async () => ({}) })])
    assert.match(await responderConversao("dólar hoje", ruim), /Não consegui ver a cotação/);
});

const guardar = async (memoria, frase) => { const n = notaDoLembrete(interpretarLembrete(frase, agora)); await memoria.guardar(n.ref, n.corpo, "lembrete"); };

test("lembrete que repete: avisa uma vez por dia, segue para o próximo e não acumula", async () => {
  const memoria = new Memoria();
  await guardar(memoria, "me lembre de tomar remédio todo dia às 8h");
  const textos = async (d, abrindo) => (await vencidos(memoria, new Date(d), abrindo)).map((a) => a.texto);
  assert.deepEqual(await textos("2026-12-25T07:00:00", true), ["🔔 Hoje às 08:00: tomar remédio"]);
  assert.deepEqual(await textos("2026-12-25T08:00:00"), ["🔔 Lembrete das 08:00: tomar remédio"]);
  assert.deepEqual(await textos("2026-12-25T08:00:20"), []);
  assert.deepEqual(await textos("2026-12-26T07:00:00", true), ["🔔 Hoje às 08:00: tomar remédio"]);
  assert.deepEqual(await textos("2026-12-30T09:00:00", true), ["🔔 Lembrete das 08:00: tomar remédio"]);  // quatro dias fechado: um aviso só
  assert.deepEqual(await textos("2026-12-31T08:00:00"), ["🔔 Lembrete das 08:00: tomar remédio"]);
  const semHora = new Memoria();
  await guardar(semHora, "me lembre de treinar toda segunda");
  assert.equal((await vencidos(semHora, new Date("2026-12-28T10:00:00"), true)).length, 1);
  assert.equal((await vencidos(semHora, new Date("2026-12-28T11:00:00"), true)).length, 0);
  assert.equal((await vencidos(semHora, new Date("2027-01-04T10:00:00"), true)).length, 1);
});

test("ver e apagar lembretes: na dúvida pergunta, nunca apaga o errado", async () => {
  const memoria = new Memoria(), pedir = (f) => responderGestao(f, memoria, agora);
  assert.match(await pedir("meus lembretes"), /não tem nenhum lembrete/);
  for (const f of ["me lembre de pagar a luz amanhã às 9h", "me lembre de pagar a água dia 28", "me lembre do remédio todo dia às 8h"]) await guardar(memoria, f);
  assert.match(await pedir("quais são meus lembretes?"), /1\. todo dia às 08:00: remédio\n2\. .*pagar a luz\n3\. .*pagar a água/);
  for (const f of ["apagar lembrete de pagar", "apaga o lembrete", "apagar lembrete 9", "apaga todos os lembretes"]) await pedir(f);
  assert.equal((await memoria.listar("Lembretes/")).length, 3);
  assert.match(await pedir("cancela o lembrete da luz"), /Apaguei o lembrete: .*pagar a luz/);
  assert.match(await pedir("confirmo apagar todos os lembretes"), /Apaguei os 2/);
  assert.equal((await memoria.listar("Lembretes/")).length, 0);
});

test("timer: termina no segundo certo, uma vez só; fechado, avisa sem tocar", async () => {
  const memoria = new Memoria(), em = (s) => new Date(+agora + s * 1000);
  await responderTimer("timer de 10 segundos para o ovo", memoria, agora);
  assert.deepEqual(await timersVencidos(memoria, em(9)), []);
  assert.deepEqual(await timersVencidos(memoria, em(10)), [{ texto: "⏲️ Timer de ovo terminou.", tipo: "timer" }]);
  assert.deepEqual(await timersVencidos(memoria, em(11)), []);
  await responderTimer("timer de 1 minuto", memoria, agora);
  const [tarde] = await timersVencidos(memoria, em(600));
  assert.equal(tarde.tipo, ""); assert.match(tarde.texto, /com a Jarvis fechada/);
  await responderTimer("timer de 5 minutos", memoria, agora);
  assert.match(await responderTimer("cancelar timer", memoria, agora), /Cancelei o timer/);
  assert.deepEqual(await timersVencidos(memoria, em(9999)), []);
});

function janelaFalsa() {
  const no = () => ({ filhos: [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, append(...x) { this.filhos.push(...x); }, addEventListener(e, f) { this[e] = f; }, remove() { this.fora = true; } });
  const corpo = no();
  return { document: { visibilityState: "visible", createElement: no, body: corpo, addEventListener() {} }, navigator: {}, corpo, setTimeout: (f, ms) => { corpo.ms = ms; return 1; }, clearTimeout() {}, setInterval: () => 2, clearInterval() { corpo.parou = true; } };
}
test("relógio: espera o tempo exato, toca com botão de parar e lembrete comum não toca", async () => {
  const memoria = new Memoria(), janela = janelaFalsa(), ditos = [], falados = [];
  const r = ligarRelogio({ memoria, mostrar: (t) => ditos.push(t), falar: (t) => falados.push(t), janela });
  await memoria.definirMeta("timers", [{ fim: Date.now() + 5000, texto: "" }]);
  await r.conferir();
  assert.ok(janela.corpo.ms > 4000 && janela.corpo.ms <= 5000, String(janela.corpo.ms));
  await memoria.definirMeta("timers", [{ fim: Date.now() - 10, texto: "" }]);
  await r.conferir();
  assert.deepEqual(ditos, ["⏲️ Timer terminou."]); assert.deepEqual(falados, ["Timer terminou."]);
  const faixa = janela.corpo.filhos[0];
  assert.equal(faixa.attrs.role, "alert");
  faixa.filhos[1].click();
  assert.ok(faixa.fora && janela.corpo.parou);
  await memoria.guardar("Lembretes/2020", "Para: 2020-01-01 08:00\nantigo", "lembrete");
  await r.conferir();
  assert.equal(janela.corpo.filhos.length, 1);
});

test("quanto gastei: gastos da pessoa se houver, senão uso de IA", async () => {
  const memoria = new Memoria(), motor = motorCom(memoria, { uso: { relatorio: () => "USO DE IA" } });
  assert.equal(await motor.responder("quanto gastei este mês?"), "USO DE IA");
  await motor.responder("gastei 30 no mercado");
  assert.match(await motor.responder("quanto gastei este mês?"), /R\$ 30,00[\s\S]*uso de IA/);
  assert.equal(await motor.responder("uso de ia"), "USO DE IA");
});

test("o que tenho para hoje: lembretes, tarefas e, com o PC, a agenda", async () => {
  const memoria = new Memoria(), motor = motorCom(memoria);
  await motor.responder("me lembre de estudar hoje às 22h"); await motor.responder("nova tarefa: lavar o carro");
  const sem = await motor.responder("o que tenho para hoje?");
  assert.match(sem, /22:00: estudar/); assert.match(sem, /lavar o carro/); assert.doesNotMatch(sem, /Agenda do PC/);
  motor.pc = { pareado: async () => true, obter: async () => ({ ok: false, erro: "O PC não respondeu." }) };
  assert.match(await motor.responder("meu dia"), /lavar o carro[\s\S]*O PC não respondeu/);
});

test("gastos e listas não vão para a IA junto com as lembranças", async () => {
  const memoria = new Memoria();
  await memoria.guardar("Gastos/2026-12", "- 2026-12-24 R$ 30,00 mercado", "gasto"); await memoria.guardar("Listas/compras", "- mercado leite", "lista"); await memoria.guardar("Lembranças/mercado", "gosto do mercado do bairro", "lembranca");
  const t = await sistema({ saber: new Saber(JSON.parse(readFileSync(new URL("../dados/saber.json", import.meta.url), "utf8"))), memoria, pergunta: "mercado" });
  assert.match(t, /mercado do bairro/); assert.doesNotMatch(t, /30,00|leite/);
});

test("pergunta sobre o mundo: escolhe a frase que responde, cita a fonte e admite dúvida", async () => {
  const pagina = (index, title, extract) => ({ index, title, extract });
  const buscar = async (u) => ({ ok: true, json: async () => ({ query: { pages: u.includes("generator") ? { 1: pagina(1, "Lista de capitais da Austrália", "Esta é uma lista das capitais da Austrália."), 2: pagina(2, "Camberra", "Camberra é a capital da Austrália. Tem muitos parques e museus.") } : {} } }) });
  const r = await responderPergunta("qual a capital da Austrália?", buscar);
  assert.match(r, /Encontrei isto na Wikipédia:\nCamberra é a capital da Austrália\./); assert.match(r, /wiki\/Camberra/);
  assert.match(await responderPergunta("qual a moeda da Austrália?", buscar), /Não achei uma resposta certa/);
  assert.match(await responderPergunta("qual a capital da Austrália?", async () => ({ ok: false, status: 429 })), /Não consegui procurar/);
  assert.equal(await responderPergunta("estou triste", () => assert.fail("não pode sair do aparelho")), null);
});

test("frase parecida não é apresentada como resposta certa", () => {
  const luis = [{ titulo: "Luís XIV de França", texto: "Luís continuou a política de criar um governo centralizado a partir da capital." }];
  assert.equal(melhorFrase(["capital", "frança"], luis).certeza, false);
  const animais = [{ titulo: "Animal", texto: "A maioria das espécies de animais do mundo pertence ao clado Bilateria." }];
  assert.equal(melhorFrase(["maior", "animal", "mundo"], animais).certeza, false);
  const casmurro = [{ titulo: "Dom Casmurro", texto: "O autor é Machado de Assis, que publicou a obra em 1899." }];
  assert.equal(melhorFrase(["escreveu", "dom", "casmurro"], casmurro).certeza, true);
});

test("cancelar despertador nunca apaga lembrete comum, e parar o som não mexe nos timers", async () => {
  const notas = new Map(), metas = new Map();
  const memoria = { listar: async (p = "") => [...notas].filter(([r]) => r.startsWith(p)).map(([ref, corpo]) => ({ ref, corpo })), ler: async (r) => notas.get(r) ?? null, guardar: async (r, c) => notas.set(r, c), apagar: async (r) => notas.delete(r), meta: async (k) => metas.get(k), definirMeta: async (k, v) => metas.set(k, v) };
  const agora = new Date(2026, 11, 24, 20);
  notas.set("Lembretes/remedio", "Para: 2026-12-25 08:00 | repete: diario\nremédio");
  assert.match(await responderGestao("cancela o despertador", memoria, agora), /nenhum despertador/);
  notas.set("Lembretes/acordar", "Para: 2026-12-25 06:00 | repete: diario | tipo: alarme\nacordar");
  metas.set("timers", [{ fim: agora.getTime() + 60000, texto: "" }]);
  let calou = 0;
  for (const f of ["parar o som", "desliga o despertador", "para o despertador"]) assert.match(await responderTimer(f, memoria, agora, (p) => { calou += p ? 1 : 0; }), /nada tocando/);
  assert.equal(calou, 3); assert.equal(metas.get("timers").length, 1); assert.equal(notas.size, 2);
  assert.match(await responderGestao("cancela o despertador", memoria, agora), /acordar/);
  assert.deepEqual([...notas.keys()], ["Lembretes/remedio"]);
});

test("gastos e listas não seguem para a IA no histórico da conversa", () => {
  const h = historico([{ role: "user", content: "gastei 987 na clínica" }, { role: "assistant", content: "Anotei: R$ 987,00" }, { role: "user", content: "quanto gastei este mês?" }, { role: "assistant", content: "R$ 987,00" }, { role: "user", content: "me conta uma curiosidade" }]);
  assert.deepEqual(h.map((m) => m.content), ["me conta uma curiosidade"]);
});
