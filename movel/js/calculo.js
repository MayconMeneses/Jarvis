// Contas em português, sem IA e sem internet: "15% de 240", "37 vezes 12", "raiz quadrada de 144", "200 menos 10%".
// Leitor próprio (nunca eval). Regra compartilhada com o PC (jarvis/local/calculo.py): testes/dados/basico.json.
import { fold } from "./util.js";

const PREFIXO = /^(quantos? (e|eh|da|sao|fica|vale)|(me )?(calcul\w+|diga quanto (e|da))|qual (e |eh )?(o )?(resultado|valor) (de|da conta)|faca a conta( de)?)\s+/;
const PALAVRAS = [[/\br\$\s*/g, " "], [/\bpor cento\b/g, "%"], [/\bao quadrado\b/g, "^2"], [/\bao cubo\b/g, "^3"], [/\belevado a\b/g, "^"],
  [/\braiz( quadrada)? de\b/g, "r"], [/\bdividido (por|para)\b/g, "/"], [/\b(vezes|multiplicado por)\b/g, "*"], [/\bmais\b/g, "+"], [/\bmenos\b/g, "-"],
  [/[×]/g, "*"], [/÷/g, "/"], [/\*\*/g, "^"], [/(\d)\s*x\s*(?=[\d(])/g, "$1*"], [/%\s*d[eoa]\b/g, "%d"]];
const TOKEN = /\s*(\d+(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?|[-+*/^()%dr])/y;
const LIMITE = 1e15;
class NaoEConta extends Error {}
class ContaInvalida extends Error {}

const numero = (t) => Number(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(",", "."));

function separar(expressao) {
  const tokens = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < expressao.length) {
    const m = TOKEN.exec(expressao);
    if (!m) throw new NaoEConta();
    tokens.push(m[1]);
  }
  return tokens;
}

function resolver(tokens) {
  let i = 0;
  const fim = () => { throw new NaoEConta(); };
  const conferir = (v) => { if (!Number.isFinite(v) || Math.abs(v) >= LIMITE) throw new ContaInvalida("Esse resultado é grande demais para eu calcular com segurança."); return v; };
  function base() {
    const t = tokens[i++];
    if (t === undefined) fim();
    if (t === "(") { const v = soma(); if (tokens[i++] !== ")") fim(); return v.valor; }
    if (t === "r") { const v = sinal(); if (v < 0) throw new ContaInvalida("Não existe raiz quadrada real de número negativo."); return Math.sqrt(v); }
    return /^\d/.test(t) ? numero(t) : fim();
  }
  function sinal() { if (tokens[i] === "-") { i++; return -sinal(); } return potencia(); }
  function potencia() { const v = base(); if (tokens[i] !== "^") return v; i++; return conferir(v ** sinal()); }
  function porcento() {  // "15% de 240" vale 36; "15%" sozinho vale 0,15 e é marcado, para "200 menos 10%" descontar de 200
    const v = sinal();
    if (tokens[i] !== "%") return { valor: v, pct: false };
    i++;
    if (tokens[i] !== "d") return { valor: v / 100, pct: true };
    i++;
    return { valor: v / 100 * porcento().valor, pct: false };
  }
  function produto() {
    let a = porcento();
    while (tokens[i] === "*" || tokens[i] === "/") {
      const op = tokens[i++], b = porcento().valor;
      if (op === "/" && b === 0) throw new ContaInvalida("Não dá para dividir por zero.");
      a = { valor: conferir(op === "*" ? a.valor * b : a.valor / b), pct: false };
    }
    return a;
  }
  function soma() {
    let a = produto();
    while (tokens[i] === "+" || tokens[i] === "-") {
      const s = tokens[i++] === "+" ? 1 : -1, b = produto();
      a = { valor: conferir(b.pct && !a.pct ? a.valor * (1 + s * b.valor) : a.valor + s * b.valor), pct: a.pct && b.pct };
    }
    return a;
  }
  const v = soma().valor;
  if (i !== tokens.length) fim();
  return conferir(v);
}

export function formatarNumero(v) {
  const [inteiro, decimal] = Math.abs(v).toFixed(6).split(".");
  const casas = decimal.replace(/0+$/, "");
  const texto = inteiro.replace(/\B(?=(\d{3})+$)/g, ".") + (casas ? "," + casas : "");
  return v < 0 && texto !== "0" ? "-" + texto : texto;
}

// null = não é uma conta; { valor: "36" } ou { erro: "..." }.
export function calcular(texto) {
  let t = fold(texto).trim().replace(/^((ei|oi|ola)[\s,]+)?jarvis[\s,:!.]+/, "").replace(/[?!.=\s]+$/, "");
  if (!t || t.length > 120) return null;
  const pedido = PREFIXO.test(t);
  t = t.replace(PREFIXO, "");
  // Sem "quanto é", "12/10" e "2026-12-24" são datas e "99999-8888" é telefone: só vale com sinal que não aparece neles.
  if (!pedido && !/[*+^%×÷]|\d\s+x\s+\d|\b(vezes|mais|menos|dividido|raiz|elevado|ao quadrado|ao cubo|por cento)\b/.test(t)) return null;
  for (const [de, para] of PALAVRAS) t = t.replace(de, para);
  try {
    const tokens = separar(t.trim());
    if (!tokens.some((x) => /^[-+*/^%r]$/.test(x))) return null;
    return { valor: formatarNumero(resolver(tokens)) };
  } catch (e) {
    if (e instanceof ContaInvalida) return { erro: e.message };
    if (e instanceof NaoEConta) return null;
    throw e;
  }
}

export function responderConta(texto) {
  const r = calcular(texto);
  return r && (r.erro ?? `O resultado é **${r.valor}**.`);
}
