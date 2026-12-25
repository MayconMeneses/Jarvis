// Motor próprio de regras (funciona sem IA e sem internet): entende pedidos pelo padrão da frase e responde com o que sabe.
import { instalarDia, tipoDoDia } from "./dia-a-dia.js";
import { responderPergunta } from "./dia-perguntas.js";
import { aprender, consultarAprendido, pesquisar } from "./aprender.js";
import { calcular, responderConta } from "./calculo.js";
import { responderCortesia, tipoCortesia } from "./cortesia.js";
import * as design from "./design.js";
import * as gerar from "./gerar.js";
import { Habilidades } from "./habilidades.js";
import { ERROS, interpretarLembrete, notaDoLembrete } from "./lembrete-frase.js";
import { interpretarNome, responderNome } from "./nome-usuario.js";
import { instalarAutonomo } from "./motor-autonomo.js";
import { instalarDocumentos } from "./motor-documentos.js";
import { instalarEntendimento } from "./motor-entendimento.js";
import { instalarExtras } from "./motor-extra.js";
import { instalarInstagram } from "./instagram-motor.js";
import { instalarPc } from "./motor-pc.js";
import { instalarUso } from "./motor-uso.js";
import { instalarRadar } from "./radar-motor.js";
import { responderSaudacao } from "./saudacao.js";
import { Stack } from "./stack.js";
import { dataPorExtenso, dois, fold } from "./util.js";

export const limpar = (texto) => fold(texto).trim().replace(/^(ei|ok|hey|oi|ola)?[\s,]*jarvis[\s,:!.]*/, "").replace(/[?!.]+$/, "").trim()
  .replace(/^((por favor|pfv)[\s,]+|((voce|vc)\s+)?(pode|poderia|consegue)\s+(me\s+)?)+/, "").replace(/[\s,]+(por favor|pfv)$/, "");

const COR = "(#[0-9a-f]{3}(?:[0-9a-f]{3})?|\\b[0-9a-f]{6}\\b)";
export const PADROES = [
  ["hora", /\b(que horas?|hora atual|horas sao)\b/],
  ["data", /\b(que dia e hoje|data de hoje|qual (a|e a) data|que dia e)\b/],
  ["esquecer", /^(esquec\w+|apag\w+)\s+(a\s+)?(nota|memoria)\s+.+$/],
  ["memoria", /^(o que voce (sabe|lembra)(?! fazer)( sobre| de| do| da)?\b.*|(busqu\w*|procur\w*|pesquis\w*)\s+(na|nas|em)\s+(minha\s+)?(memoria|notas)\b.*|minhas notas|minha memoria)$/],
  ["lembrar", /^(lembr\w*|anot\w*|guard\w*|memoriz\w*)\s+(de\s+)?(que\s+)?.{3,}$/],
  ["aprender", /^(aprend\w+|estud\w+)\s+(sobre|a respeito de)\s+.{3,}$/],
  ["ux", new RegExp(`^(?=.*${COR}).*\\b(contraste|paleta|tokens?)\\b|\\b(escala tipografica|escala de tipos)\\b`)],
  ["gerar", /^(cri[ae]|ger[ae]|gerar|faca|escrev\w+|mont[ae])\s+(um|uma|o|a)?\s*(tabela|esquema sql|adr|registro de decisao|historia de usuario|openapi|swagger|workflow|pipeline|dockerfile|editorconfig)\b.*$/],
  ["comparar", /^(compar\w+|diferenca entr[ae]|qual (e )?a diferenca entr[ae])\b.+|\b(vs|versus)\b/],
  ["padrao", /\b(padroes? de projeto|design patterns?|padrao (strategy|observer|factory|decorator|adapter|repository|command|builder))\b/],
  ["algoritmo", /^(como (fazer|faco|escrever|implementar|programar|criar|calcular)|escreva|escrever|mostre|mostra|me mostre|me de|exemplo de|algoritmo (de|para)|codigo (de|para)|implemente|programa (de|para))\b.+$/],
  ["explicar", /^(o que (e|sao)|que (e|sao)|fale sobre|me fale sobre|explique|explica|me explica|descreva|conte sobre)\s+.+$/],
  ["pesquisa", /^(pesquis\w*|procur\w*|busc\w*|busqu\w*)\s+(informac\w+\s+)?(sobre\s+|de\s+)?.{3,}$/],
  ["ajuda", /^(ajuda|o que voce (faz|sabe fazer)|comandos|me ajuda)$/],
];
// O que o modelo de IA pode receber já pronto, como dado real (só leitura).
export const CONSULTAS_PARA_IA = new Set(["hora", "data", "memoria", "ux", "comparar"]);

// Frase sem destino: nunca é o bloco de funções (isso era o defeito). A ajuda de verdade é curta e contextual (motor-entendimento.js).
export const SEM_ENTENDER = "Não entendi esse pedido. Pode dizer de outro jeito? Para ver exemplos do que posso fazer, diga \"ajuda\".";
// Regras genéricas que também pegam frases sobre o próprio app ("como fazer backup", "o que é o modo foco"): aí o autoconhecimento tem prioridade.
const AMPLOS = new Set(["algoritmo", "explicar", "pesquisa", "aprender", "comparar", "ajuda", "memoria", "noticias", "noticias_tec", "noticias_assunto", "clima", "vagas", "radar",
  "padrao", "recomendar", "evoluir", "habilidades", "checklist", "hora", "data"]);

const para = (limpo, regex) => regex.exec(limpo);

export class Motor {
  constructor({ saber, memoria, buscar, agora = () => new Date(), brave = null }) {
    Object.assign(this, { saber, memoria, buscar, agora, brave });
    this.stack = new Stack(saber.tecnologias, saber.tipos);
    this.habil = new Habilidades(saber.habilidades, saber);
  }

  classificar(texto) {
    if (tipoCortesia(texto)) return "cortesia";
    if (interpretarNome(texto)) return "nome";
    const doDia = tipoDoDia(texto, this.agora());
    if (doDia) return doDia;
    if (calcular(texto)) return "conta";
    if (interpretarLembrete(texto, this.agora())) return "lembrete";
    const baixo = limpar(texto);
    const achado = PADROES.find(([, regex]) => regex.test(baixo));
    return achado ? achado[0] : null;
  }

  // Saudação pura ("oi, boa noite, Jarvis"): resposta calorosa local, com a hora certa. Antes de tudo, para nunca cair em "não entendi".
  async _saudar(texto) {
    if (this.classificar(texto) === "pc_bomdia" && this.pc && await this.pc.pareado()) return null;  // com o PC pareado, "bom dia" continua sendo o resumo do dia
    return responderSaudacao(texto, this.agora(), (await this.memoria.meta("nome")) || "");
  }

  async responder(texto) {
    const e = this.entendimento;
    if (!e) return (await this._saudar(texto)) ?? this._porRegex(texto);
    const prep = await e.preparar(texto);  // "sim"/"2" ao "você quis dizer", atalhos ensinados e apelidos do usuário
    if (prep.resposta !== undefined) return prep.resposta;
    const saudou = await this._saudar(prep.texto);
    if (saudou) { e.aprend.contar("ok").catch(() => {}); return saudou; }
    const intencao = this.classificar(prep.texto);
    if (!intencao || AMPLOS.has(intencao)) {
      const via = await e.entender(prep.texto, { amplo: Boolean(intencao) });
      if (via !== null) return via;
    }
    if (intencao) e.aprend.contar("ok").catch(() => {});
    return this._porRegex(prep.texto);
  }

  async _porRegex(texto) {
    const intencao = this.classificar(texto);
    if (!intencao) return null;
    try { return await this[`_${intencao}`](texto, limpar(texto)); } catch (e) { return `Tentei, mas não consegui: ${e.message}`; }
  }

  // Dado real para o modelo de IA redigir em cima (não depende de ele lembrar de pedir).
  async consultarAntes(texto) {
    const intencao = this.classificar(texto);
    return intencao && CONSULTAS_PARA_IA.has(intencao) ? this.responder(texto) : null;
  }

  async fallback(texto) {
    const explicado = this.saber.explicar(texto, this.saber.linguagem(texto)) || await this._aprendido(texto);
    return explicado || await responderPergunta(texto, this.buscar) || (this.entendimento ? this.entendimento.baixa(texto) : SEM_ENTENDER);
  }

  async _aprendido(texto) {
    const sabido = await consultarAprendido(texto, this.memoria);
    return sabido ? `Do que aprendi na internet (não verificado):\n\n${sabido}` : null;
  }

  _hora() { const a = this.agora(); return `Agora são ${dois(a.getHours())}:${dois(a.getMinutes())}.`; }
  _data() { return `Hoje é ${dataPorExtenso(this.agora())}.`; }

  _cortesia(texto) { return responderCortesia(texto); }
  _nome(texto) { return responderNome(texto, this.memoria); }
  _conta(texto) { return responderConta(texto); }

  async _lembrar(texto) {
    const fato = texto.replace(/^\s*(lembr\w*|anot\w*|guard\w*|memoriz\w*)\s+(de\s+)?(que\s+)?/i, "").trim();
    await this.memoria.guardar(`Lembranças/${fato.slice(0, 50)}`, fato, "lembranca");
    await this.memoria.diario(`Lembrei: ${fato.slice(0, 120)}`);
    return `Guardei: "${fato}". Você vê e edita na aba Memória.`;
  }

  async _lembrete(texto) {
    const pedido = interpretarLembrete(texto, this.agora());
    if (pedido.erro) return ERROS[pedido.erro];
    const { ref, corpo, resposta } = notaDoLembrete(pedido);
    await this.memoria.guardar(ref, corpo, "lembrete");
    return resposta;
  }

  async _esquecer(texto, limpo) {
    const nome = texto.replace(/^\s*(esquec\w+|apag\w+)\s+(a\s+)?(nota|mem[óo]ria)\s+/i, "").trim();
    const nota = (await this.memoria.listar()).find((n) => fold(n.ref).includes(fold(nome)));
    if (!nota) return `Não achei uma nota com "${nome}".`;
    await this.memoria.apagar(nota.ref);
    return `Apaguei a nota "${nota.ref}".`;
  }

  async _memoria(texto, limpo) {
    const tema = limpo.replace(/^(o que voce (sabe|lembra)( sobre| de| do| da)?|(busqu\w*|procur\w*|pesquis\w*)\s+(na|nas|em)\s+(minha\s+)?(memoria|notas)( sobre| de)?|minhas notas|minha memoria)\s*/, "").trim();
    const util = (n) => !n.ref.startsWith("Diário/");  // o diário registra os pedidos: não vale como "o que sei"
    const notas = tema ? (await this.memoria.buscar(tema, 12)).filter(util).slice(0, 5) : (await this.memoria.listar()).filter(util).slice(0, 8);
    if (!notas.length) return tema ? `Não achei nada sobre "${tema}" na minha memória.` : "Minha memória ainda está vazia. Diga \"lembre que ...\" para eu guardar algo.";
    return "**Na minha memória:**\n" + notas.map((n) => `- **${n.titulo}**: ${n.corpo.replace(/\n/g, " ").slice(0, 140)}`).join("\n");
  }

  _aprender(texto) { return aprender(texto, this.memoria, this.buscar, this.brave); }
  _pesquisa(texto) { return pesquisar(texto, this.buscar, this.brave); }

  _ux(texto) {
    const baixo = texto.toLowerCase();
    try {
      if (baixo.includes("contraste")) {
        const duas = [...texto.matchAll(/#?\b([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)].map((m) => "#" + m[1]);
        return duas.length >= 2 ? design.avaliarContraste(duas[0], duas[1]) : 'Diga as duas cores, por exemplo: "contraste #767676 sobre #ffffff".';
      }
      const uma = /(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?|\b[0-9a-fA-F]{6}\b)/.exec(texto);
      const cor = uma ? (uma[1].startsWith("#") ? uma[1] : "#" + uma[1]) : null;
      if (baixo.includes("token") && cor) return "```css\n" + design.tokensCss(cor) + "\n```";
      if (baixo.includes("paleta")) return cor ? design.relatorioPaleta(cor) : 'Diga a cor base, por exemplo: "paleta a partir de #3b82f6".';
      return design.relatorioEscala();
    } catch (e) { return `Não consegui: ${e.message}`; }
  }

  _campos(trecho) {
    const campos = {};
    for (const parte of trecho.trim().split(/\s*(?:,|\be\b)\s*/)) {
      const [nome, tipo] = parte.split(/\s+/);
      if (nome) campos[nome] = /^(texto|inteiro|numero|decimal|data|booleano|bool)$/i.test(tipo || "") ? tipo : "texto";
    }
    return campos;
  }

  _gerar(texto) {
    const baixo = texto.toLowerCase();
    try {
      if (/\b(tabela|esquema sql)\b/.test(baixo)) {
        const m = /(?:tabela|esquema sql)\s+(?:de\s+|do\s+|da\s+)?(\w+)(?:\s+com\s+(.+))?/i.exec(texto);
        return m ? "```sql\n" + gerar.esquemaSql(m[1], this._campos(m[2] || "")) + "\n```" : 'Diga a tabela e os campos, por exemplo: "crie uma tabela clientes com nome texto, idade inteiro".';
      }
      if (/\b(adr|decis[ãa]o de arquitetura|registro de decis[ãa]o)\b/.test(baixo)) {
        const titulo = texto.replace(/^.*?\b(adr|decis[ãa]o de arquitetura|registro de decis[ãa]o)\b\s*(?:sobre|para|de|:)?\s*/i, "").trim() || "Título da decisão";
        return "```markdown\n" + gerar.adr(titulo, "Descreva o problema e as restrições.", "Descreva o que foi decidido.", "", 1, this.agora()) + "\n```";
      }
      if (/\bhist[óo]ria de usu[áa]rio\b/.test(baixo)) return gerar.historiaUsuario("usuário", "realizar a ação desejada", "alcançar o objetivo");
      if (/\b(openapi|swagger)\b/.test(baixo)) {
        const recursos = [...baixo.split(/openapi|swagger/).pop().matchAll(/\b(?:de|para|com)\s+(\w+)/g)].map((m) => m[1]);
        return "```yaml\n" + gerar.openapi("API", recursos.length ? recursos : ["itens"]) + "```";
      }
      const lang = this.saber.linguagem(texto, "python");
      if (/\b(workflow|pipeline|ci)\b/.test(baixo)) return "```yaml\n" + gerar.workflowCi(lang) + "```";
      if (baixo.includes("dockerfile")) return "```dockerfile\n" + gerar.dockerfile(lang) + "```";
      if (baixo.includes("editorconfig")) return "```ini\n" + gerar.editorconfig() + "```";
    } catch (e) { return `Não consegui gerar: ${e.message}`; }
    return "Posso gerar: tabela SQL, ADR, história de usuário, OpenAPI, workflow de CI, Dockerfile e .editorconfig.";
  }

  _comparar(texto) {
    const tecnologias = this.saber.constructor.citados(this.saber.tecnologias, texto);
    if (tecnologias.length >= 2) return this.stack.comparar(tecnologias[0], tecnologias[1]);  // "React e Vue", "Django ou FastAPI"
    const itens = [...this.saber.citadosTopicos(texto), ...tecnologias];
    return itens.length >= 2 ? this.saber.comparar(itens[0], itens[1]) : 'Diga os dois itens, por exemplo: "compare React e Vue" ou "diferença entre pilha e fila".';
  }

  _padrao(texto) {
    const achado = this.saber.padrao(texto);
    if (achado) return this.saber.mostrar(achado, this.saber.linguagem(texto));
    const geral = this.saber.topico("padroes de projeto");
    return (geral ? this.saber.descrever(geral) + "\n\n" : "") + "**Padrões que eu sei escrever:** " + this.saber.padroes.map((p) => p.nome).join(", ") + '.\nPeça: "mostre o padrão Observer em JavaScript".';
  }

  async _algoritmo(texto) {
    const achado = this.saber.algoritmo(texto);
    if (achado) return this.saber.mostrar(achado, this.saber.linguagem(texto));
    return this.fallback(texto);
  }

  async _explicar(texto, limpo) {
    const tema = limpo.replace(/^(o que (e|sao)|que (e|sao)|fale sobre|me fale sobre|explique|explica|me explica|descreva|conte sobre)\s+/, "");
    const tecnologia = this.saber.tecnologia(tema);
    const achado = (tecnologia && this.stack.descrever(tecnologia)) || this.saber.explicar(tema, this.saber.linguagem(texto)) || await this._aprendido(tema);
    return achado || pesquisar(tema, this.buscar, this.brave);
  }
}

instalarDia(Motor);
instalarExtras(Motor, PADROES);
instalarEntendimento(Motor, PADROES);
instalarDocumentos(Motor, PADROES);
instalarAutonomo(Motor, PADROES);
instalarInstagram(Motor, PADROES);
instalarUso(Motor, PADROES);
instalarPc(Motor, PADROES);
instalarRadar(Motor, PADROES);
