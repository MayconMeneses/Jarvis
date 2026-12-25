import { interpretarNome, responderNome } from "../js/nome-usuario.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { calcular } from "../js/calculo.js";
import { tipoCortesia } from "../js/cortesia.js";
import { horaTexto, interpretarLembrete } from "../js/lembrete-frase.js";
import { Memoria } from "../js/memoria.js";
import { lembretesDaVez } from "../js/proativo.js";
import { lembretesDeHoje } from "../js/hud-briefing.js";
import { isoData } from "../js/util.js";

const casos = JSON.parse(readFileSync(new URL("./dados/basico.json", import.meta.url), "utf8"));
const agora = new Date(casos.agora);

test("cortesia e identidade: a frase inteira, nunca um pedido junto", () => {
  for (const [tipo, frases] of Object.entries(casos.cortesia)) for (const f of frases) assert.equal(tipoCortesia(f), tipo === "nenhuma" ? null : tipo, f);
});

test("contas: resultado certo, erro claro e o que não é conta fica de fora", () => {
  for (const [f, esperado] of casos.contas) assert.deepEqual(calcular(f), { valor: esperado }, f);
  for (const f of casos.contas_erro) assert.ok(calcular(f)?.erro, f);
  for (const f of casos.contas_nao) assert.equal(calcular(f), null, f);
});

test("lembretes: tira o quê e o quando da frase", () => {
  for (const [f, texto, quando, temHora] of casos.lembretes) {
    const r = interpretarLembrete(f, agora);
    assert.ok(r?.quando, `${f} => ${JSON.stringify(r)}`);
    assert.deepEqual([r.texto, isoData(r.quando) + (r.temHora ? " " + horaTexto(r.quando) : ""), r.temHora], [texto, quando, temHora], f);
  }
  for (const [erro, frases] of Object.entries(casos.lembretes_erro)) for (const f of frases) assert.equal(interpretarLembrete(f, agora)?.erro, erro, f);
  for (const f of casos.lembretes_nao) assert.equal(interpretarLembrete(f, agora), null, f);
});

test("lembrete com hora: antecipa ao abrir, avisa na hora e não repete", async () => {
  const memoria = new Memoria();
  await memoria.guardar("Lembretes/2026-12-25 09h00 beber água", "Para: 2026-12-25 09:00\nbeber água", "lembrete");
  const as = (h) => new Date(`2026-12-25T${h}:00`);
  assert.deepEqual(await lembretesDaVez(memoria, new Date("2026-12-24T23:59:00"), true), []);
  assert.deepEqual(await lembretesDaVez(memoria, as("08:00"), true), ["🔔 Hoje às 09:00: beber água"]);
  assert.deepEqual(await lembretesDaVez(memoria, as("08:59")), []);
  assert.deepEqual(await lembretesDaVez(memoria, as("09:00")), ["🔔 Lembrete das 09:00: beber água"]);
  assert.deepEqual(await lembretesDaVez(memoria, as("09:01"), true), []);
  assert.deepEqual(lembretesDeHoje(await memoria.listar("Lembretes/"), "2026-12-25"), ["09:00 beber água"]);
});

test("nome: guarda o que a pessoa disser, nunca inventa um", async () => {
  for (const [f, nome] of casos.nomes) assert.deepEqual(interpretarNome(f), { acao: "guardar", nome }, f);
  for (const f of casos.nomes_dizer) assert.deepEqual(interpretarNome(f), { acao: "dizer" }, f);
  for (const f of casos.nomes_esquecer) assert.deepEqual(interpretarNome(f), { acao: "esquecer" }, f);
  for (const f of casos.nomes_nao) assert.equal(interpretarNome(f), null, f);
  const memoria = new Memoria();
  assert.match(await responderNome("qual é o meu nome?", memoria), /Ainda não sei/);
  assert.match(await responderNome("me chame de ana", memoria), /Prazer, Ana!/);
  assert.equal(await memoria.meta("nome"), "Ana");
  assert.match(await responderNome("como eu me chamo?", memoria), /\*\*Ana\*\*/);
  await responderNome("esqueça meu nome", memoria);
  assert.equal(await memoria.meta("nome"), "");
  const fontes = ["main.js", "hud-central.js", "contexto.js"].map((a) => readFileSync(new URL(`../js/${a}`, import.meta.url), "utf8")).join("");
  assert.ok(!fontes.includes('"Maycon"'), "nome fixo no código");
});
