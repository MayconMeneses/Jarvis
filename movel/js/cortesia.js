// Cortesia e identidade ("quem é você", "obrigado", "tudo bem?"): respondidas SEM IA. Só vale se a frase INTEIRA for isso.
// Regra compartilhada com o PC (jarvis/local/cortesia.py): testes/dados/basico.json.
import { fold } from "./util.js";

const REGRAS = [
  ["identidade", /^((e )?quem (e|eh) (voce|vc|tu)|quem (e|eh) (a |o )?jarvis|(o )?que (e|eh) (voce|vc)|qual (e |eh )?(o )?(seu|teu) nome|como (voce|vc) se chama)$/],
  ["obrigado", /^(muito |mto )?((muito )?obrigad[oa]|brigad[oa]|valeu|vlw|agradecid[oa])( mesmo| demais| viu| por tudo| pela ajuda)*$/],
  ["bem", /^(e (voce|vc) )?(tudo (bem|bom|certo|tranquilo)|como (voce|vc) (esta|ta|vai)|como vai( (voce|vc))?)( com (voce|vc))?( hoje)?$/],
];
const RESPOSTAS = {
  identidade: "Eu sou a **Jarvis**, sua assistente pessoal, e rodo neste celular. Mesmo sem IA ligada eu faço contas, guardo lembretes e notas, digo a hora, o clima e as notícias. Diga \"ajuda\" para ver exemplos.",
  obrigado: "De nada! Quando precisar, é só chamar.",
  bem: "Tudo certo por aqui! E com você? Se precisar de algo, é só dizer.",
};

export function tipoCortesia(texto) {
  const base = fold(texto).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const semNome = base.replace(/^((ei|oi|ola) )?jarvis /, "").replace(/ jarvis$/, "");
  return REGRAS.find(([, regra]) => regra.test(base) || regra.test(semNome))?.[0] ?? null;
}

export const responderCortesia = (texto) => RESPOSTAS[tipoCortesia(texto)] ?? null;
