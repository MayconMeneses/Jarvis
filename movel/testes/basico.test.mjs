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
