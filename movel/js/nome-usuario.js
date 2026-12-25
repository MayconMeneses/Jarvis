// Como chamar a pessoa ("me chame de Ana", "qual é o meu nome?", "esqueça meu nome"), SEM IA. Só vale se a frase INTEIRA for isso.
// Regra compartilhada com o PC (jarvis/local/nome_usuario.py): testes/dados/basico.json. Sem nome guardado, ninguém é chamado por nome.
import { fold } from "./util.js";

const GUARDAR = /^(?:(?:voce |vc )?pode |quero que (?:voce |vc ))?(?:me cham(?:a|e|ar) (?:so |apenas )?de|(?:o )?meu nome (?:e|eh)|(?:eu )?me chamo) (.+)$/;
const DIZER = /^(?:(?:voce |vc )?(?:sabe |lembra )(?:qual (?:e |eh )?)?(?:o )?meu nome|qual (?:e |eh )?(?:o )?meu nome|como (?:e que )?(?:eu )?me chamo)$/;
const ESQUECER = /^(?:esque(?:ca|ce|cer)|apag(?:a|ue|ar)) (?:o )?meu nome$/;
// "me chama de volta", "me chama de manhã", "meu nome é Ana e moro em Recife": não são (só) um nome.
const NAO_E_NOME = new Set("volta novo manha tarde noite madrugada hoje amanha quando qualquer nada nome que e eu voce vc nao mas moro um uma o a muito bem".split(" "));
const LIGACAO = new Set(["de", "da", "do", "das", "dos"]);
const PALAVRA = /^\p{L}[\p{L}'’-]*$/u;

const arrumar = (palavras) => (palavras.some((p) => p !== p.toLowerCase()) ? palavras
  : palavras.map((p, i) => (i && LIGACAO.has(p) ? p : p[0].toUpperCase() + p.slice(1)))).join(" ");

// Devolve { acao: "guardar", nome } | { acao: "dizer" } | { acao: "esquecer" } | null.
export function interpretarNome(texto) {
  const limpo = String(texto ?? "").normalize("NFC").replace(/[?!.,;:"“”]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:(?:ei|oi|ol[aá]) )?jarvis /i, "").replace(/(?: por favor| jarvis)+$/i, "");
  const base = fold(limpo);
  if (DIZER.test(base)) return { acao: "dizer" };
  if (ESQUECER.test(base)) return { acao: "esquecer" };
  const m = GUARDAR.exec(base);
  if (!m) return null;
  const quantas = m[1].split(" ").length, palavras = limpo.split(" ").slice(-quantas);
  if (quantas > 4 || palavras.join(" ").length > 40 || !palavras.every((p) => PALAVRA.test(p)) || palavras.some((p) => NAO_E_NOME.has(fold(p)))) return null;
  return { acao: "guardar", nome: arrumar(palavras) };
}

export async function responderNome(texto, memoria) {
  const pedido = interpretarNome(texto);
  if (!pedido) return null;
  if (pedido.acao === "guardar") {
    await memoria.definirMeta("nome", pedido.nome);
    return `Prazer, ${pedido.nome}! Vou te chamar assim. Para mudar, diga "me chame de" e o nome.`;
  }
  if (pedido.acao === "esquecer") { await memoria.definirMeta("nome", ""); return "Pronto, não vou mais usar o seu nome."; }
  const nome = await memoria.meta("nome");
  return nome ? `Você me pediu para te chamar de **${nome}**.` : "Ainda não sei. Diga, por exemplo: \"me chame de Ana\".";
}
