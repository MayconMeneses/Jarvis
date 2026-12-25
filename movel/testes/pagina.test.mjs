// Páginas públicas (privacidade, 404), compartilhamento do link e textos que servem a qualquer aparelho.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const ler = (c) => readFileSync(new URL("../" + c, import.meta.url), "utf8");
const app = ler("index.html"), privacidade = ler("privacidade.html"), erro = ler("404.html");
const codigo = readdirSync(new URL("../js/", import.meta.url)).map((f) => ler("js/" + f)).join("\n");

test("privacidade: ligada ao app, guardada para abrir sem internet e publicada", () => {
  assert.match(app, /href="privacidade\.html"/);
  const publicar = readFileSync(new URL("../../.github/workflows/pages.yml", import.meta.url), "utf8");
  for (const p of ["privacidade.html", "404.html"]) assert.ok(publicar.includes("movel/" + p), p);
  for (const p of ["privacidade.html", "css/pagina.css"]) assert.ok(ler("sw.js").includes(`"${p}"`), p);
});

test("privacidade: cita todo serviço externo que o app chama", () => {
  const servicos = { "frankfurter.dev": "Frankfurter", "remotive.com": "Remotive", "api.rss2json.com": "rss2json", "open-meteo.com": "Open-Meteo", "wikipedia.org": "Wikipédia", "news.google.com": "Google Notícias", "agenciabrasil.ebc.com.br": "Agência Brasil",
    "hacker-news.firebaseio.com": "Hacker News", "api.github.com": "GitHub", "translate.googleapis.com": "Google Tradutor", "api.mymemory.translated.net": "MyMemory", "generativelanguage.googleapis.com": "Google Gemini",
    "api.openai.com": "OpenAI", "api.groq.com": "Groq", "openrouter.ai": "OpenRouter", "cdn.jsdelivr.net": "repositórios públicos" };
  for (const [host, nome] of Object.entries(servicos)) { assert.ok(codigo.includes(host), `${host} saiu do código: atualize a página`); assert.ok(privacidade.includes(nome), nome); }
  // Endereço novo no código precisa entrar na página (e aqui). Os demais são links de leitura, exemplos ou nomes de formato, não envio.
  const conhecidos = [...Object.keys(servicos), "schemas.openxmlformats.org", "purl.org", "www.w3.org", "seu-pc.tailnet.ts.net", "news.ycombinator.com", "tecnoblog.net", "olhardigital.com.br", "g1.globo.com", "feeds.bbci.co.uk", "canaltech.com.br"];
  const novos = [...new Set([...codigo.matchAll(/https?:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)].map((m) => m[1]))].filter((h) => !conhecidos.some((c) => h === c || h.endsWith("." + c)));
  assert.deepEqual(novos, []);
  assert.ok(!/document\.cookie|gtag\(|analytics/.test(codigo), "a página diz que não há cookies nem medição");
});

test("link compartilhado e 404: endereços completos e imagem que existe", () => {
  for (const p of ["og:title", "og:description", "og:image", "og:url"]) assert.match(app, new RegExp(`property="${p}" content="[^"]+"`), p);
  const imagem = /og:image" content="https:\/\/mayconmeneses\.github\.io\/Jarvis\/([^"]+)"/.exec(app)[1];
  assert.ok(existsSync(new URL("../" + imagem, import.meta.url)), imagem);
  assert.match(erro, /noindex/);
  for (const [, alvo] of erro.matchAll(/(?:href|src)="([^"]+)"/g)) {
    assert.ok(alvo.startsWith("/Jarvis/"), alvo);
    assert.ok(existsSync(new URL("../" + (alvo.slice(8) || "index.html"), import.meta.url)), alvo);
  }
});

test("textos: nada diz que o aparelho é sempre um iPhone", () => {
  assert.ok(!/\b(seu|do|o) iPhone\b/.test(app.replace(/<!--[\s\S]*?-->/g, "")), "index.html");
  assert.match(app, /<b>Android:<\/b>/);
  assert.match(ler("js/erros.js"), /no Android/);
});
