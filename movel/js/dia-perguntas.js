// Pergunta sobre o mundo que nenhuma regra respondeu ("qual a capital da Austrália?"): procura a frase que responde na Wikipédia.
// Só vai para a internet o que tem forma de pergunta e não fala da própria pessoa nem da Jarvis; desabafo e assunto pessoal ficam no aparelho.
import { simples } from "./dia-datas.js";
import { cortar, fold } from "./util.js";

const PERGUNTA = /^(?:e )?(?:qual|quais|quem|quando|onde|aonde|por ?que|quantos?|quantas?|em que (?:ano|dia|pais|cidade|estado)|em qual|de quem|de onde|para que serve|o que (?:e|foi|significa))\b/;
const PESSOAL = /\b(?:eu|me|mim|meus?|minhas?|comigo|voces?|vc|seus?|suas?|te|ti|contigo|jarvis|nos|nossos?|nossas?|aqui|app|aplicativo|celular|computador|pc|tenho|estou|sou|devo|posso|quero|preciso|vou|fiz|fui|hoje|amanha|ontem|agora)\b/;
const VAZIAS = new Set("a o as os um uma uns umas de do da dos das em no na nos nas por para pra pro com sem que e eh foi foram ser era sao ou se ao aos qual quais quem quando onde aonde porque quantos quantas quanto quanta fica ficam existe existem tem ha teve mais muito esse essa este esta isso isto entre sobre como feita feito feitos chama chamado chamada serve significa mundo".split(" "));
const TROCAS = [[/\bdescobriu\b/, "descobrimento"], [/\binventou\b/, "inventor"], [/\baltura\b/, "altitude"], [/\bhabitantes\b/, "populacao"], [/\bescreveu\b/, "autor"]];

// null = não é pergunta sobre o mundo; senão o texto que vai para a busca.
export function temaDaPergunta(texto) {
  const t = simples(texto);
  if (t.length > 120 || !PERGUNTA.test(t) || PESSOAL.test(t)) return null;
  const palavras = String(texto).normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/);  // com acento: "França" não é "Franca"
  const chaves = palavras.filter((p) => p.length > 1 && !VAZIAS.has(fold(p)) && fold(p) !== "jarvis");
  return chaves.length ? chaves : null;
}

const raiz = (p) => (p.length > 6 ? p.slice(0, 6) : p.length > 4 ? p.slice(0, p.length - 1) : p);
// Palavra curta só vale inteira ("maior" não é "maioria"); a comprida vale pelo começo ("descobrimento", "descobriu").
const naFrase = (t, x, inteira) => new RegExp(`\\b${inteira.length > 6 ? x : `${inteira}(?:s|es)?\\b`}`).test(t);
const frases = (t) => String(t).replace(/\s+/g, " ").split(/(?<=[a-zà-ÿ0-9)"”][.!?]) (?=[A-ZÀ-Ý"“])/).filter((f) => f.length > 20);

// Escolhe a frase com mais palavras da pergunta; o título do artigo ajuda, mas menos. `certeza`: todas as palavras estão na frase, ou no título quando ele é só o assunto ("Dom Casmurro", não "Luís XIV de França").
export function melhorFrase(chaves, artigos, numero = false) {
  const variantes = chaves.map((c) => [fold(c), ...TROCAS.filter(([r]) => r.test(c)).map(([, novo]) => novo)].map((p) => [raiz(p), p]));
  const assunto = fold(chaves.filter((c) => !TROCAS.some(([r]) => r.test(c))).join(" "));
  let melhor = null;
  artigos.forEach((a, posicao) => {
    const titulo = fold(a.titulo);
    if (/^lista d|\((?:cancao|album|filme|banda|jogo|telenovela|serie|livro|programa)/.test(titulo)) return;
    const soAssunto = titulo.split(/[^a-z0-9]+/).filter((p) => p && !VAZIAS.has(p)).every((p) => variantes.some((v) => v.some(([x]) => p.startsWith(x))));
    const exato = titulo === assunto ? 0.4 : 0;
    frases(a.texto).forEach((f, n) => {
      const t = fold(f);
      let pontos = 0, achadas = 0;
      for (const v of variantes) { const na = v.some(([x, p]) => naFrase(t, x, p)), noTitulo = v.some(([x]) => titulo.includes(x)) && soAssunto; if (na || noTitulo) achadas++; pontos += na ? 1 : noTitulo ? 0.8 : 0; }
      const inteiro = f.toLowerCase() + " " + a.titulo.toLowerCase();
      pontos += exato + (numero && /\d/.test(f) ? 0.5 : 0) + chaves.filter((c) => fold(c) !== c && inteiro.includes(c)).length * 0.3;
      pontos -= posicao * 0.05 + Math.min(n, 10) * 0.01;
      if (!melhor || pontos > melhor.pontos) melhor = { pontos, frase: f, titulo: a.titulo, certeza: achadas === variantes.length };
    });
  });
  return melhor;
}

const API = "https://pt.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exlimit=5&redirects=1&format=json&origin=*";
// O artigo com o nome do assunto: em "capital da França", tenta "França" além do que a busca trouxer.
function titulosProvaveis(texto, chaves) {
  const ditas = String(texto).normalize("NFC").replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/).filter((p) => chaves.includes(p.toLowerCase()));
  return [...new Set([ditas.join(" "), ditas.slice(1).join(" ")].filter(Boolean))].slice(0, 2).join("|");
}

export async function responderPergunta(texto, buscar) {
  const chaves = temaDaPergunta(texto);
  if (!chaves) return null;
  let busca = chaves.join(" ");
  for (const [de, para] of TROCAS) if (para !== "autor") busca = busca.replace(de, para);  // "autor" atrapalha a busca, só ajuda a escolher a frase
  let paginas;
  const pedir = async (parametros) => {
    const r = await buscar(API + parametros);
    if (!r.ok) throw new Error(String(r.status));
    return Object.values((await r.json())?.query?.pages ?? {}).filter((p) => p.extract);
  };
  try {
    const [diretas, achadas] = await Promise.all([pedir(`&titles=${encodeURIComponent(titulosProvaveis(texto, chaves))}`), pedir(`&generator=search&gsrlimit=5&gsrsearch=${encodeURIComponent(busca)}`)]);
    paginas = [...diretas.map((p) => ({ ...p, index: 0 })), ...achadas.filter((p) => !diretas.some((d) => d.title === p.title))];
  } catch { return "Não consegui procurar a resposta agora (sem internet ou Wikipédia ocupada). Tente de novo daqui a pouco."; }
  const artigos = paginas.sort((a, b) => a.index - b.index).map((p) => ({ titulo: String(p.title), texto: String(p.extract ?? "") }));
  const t = simples(texto), m = melhorFrase(chaves, artigos, /^(?:e )?(?:quant|quando|em que ano)/.test(t));
  if (!m) return null;
  const abertura = m.certeza && !/^(?:e )?por ?que/.test(t) ? "Encontrei isto na Wikipédia:\n" : "Não achei uma resposta certa. O mais próximo que encontrei:\n";
  return `${abertura}${cortar(m.frase, 500)}\n\nFonte: Wikipédia, "${m.titulo}" (https://pt.wikipedia.org/wiki/${encodeURIComponent(m.titulo.replace(/ /g, "_"))}). Confira se for importante.`;
}
