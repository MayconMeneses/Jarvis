// O relógio do app: mostra os lembretes na hora e toca o timer e o despertador. Só funciona com o app aberto (limite do navegador).
import { lerTimers, timersVencidos } from "./dia-timer.js";
import { vencidos } from "./lembretes.js";

const DURACAO_TOQUE = { timer: 30, alarme: 120 };  // segundos, se ninguém tocar em "Parar"
const RITMO = 20000;

export function ligarRelogio({ memoria, mostrar, falar, janela = window }) {
  const doc = janela.document;
  let espera = null, toque = null, tela = null, conferindo = false, denovo = false;

  function parar() {
    if (!toque) return;
    janela.clearInterval(toque.repetir); janela.clearTimeout(toque.fim);
    toque.audio?.close?.().catch?.(() => {});
    toque.faixa.remove();
    janela.navigator.vibrate?.(0);
    toque = null;
  }

  function tocar(texto, tipo) {
    parar();
    const faixa = doc.createElement("div"), rotulo = doc.createElement("span"), botao = doc.createElement("button");
    faixa.className = "tocando"; faixa.setAttribute("role", "alert");
    rotulo.textContent = texto; botao.type = "button"; botao.textContent = "Parar"; botao.addEventListener("click", parar);
    faixa.append(rotulo, botao); doc.body.append(faixa);
    const Audio = janela.AudioContext || janela.webkitAudioContext;
    let audio = null;
    try { audio = Audio ? new Audio() : null; audio?.resume?.().catch?.(() => {}); } catch { audio = null; }
    const bipe = () => {
      janela.navigator.vibrate?.([300, 150, 300]);
      if (!audio) return;
      for (const atraso of [0, 0.25]) {
        const nota = audio.createOscillator(), volume = audio.createGain(), t = audio.currentTime + atraso;
        nota.frequency.value = 880; volume.gain.setValueAtTime(0.25, t); volume.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        nota.connect(volume).connect(audio.destination); nota.start(t); nota.stop(t + 0.2);
      }
    };
    bipe();
    toque = { faixa, audio, repetir: janela.setInterval(bipe, 1200), fim: janela.setTimeout(parar, DURACAO_TOQUE[tipo] * 1000) };
  }

  // Com timer ligado, pede para a tela não apagar (onde o navegador permite); sem timer, devolve o controle ao aparelho.
  async function segurarTela(precisa) {
    try {
      if (precisa && !tela && doc.visibilityState === "visible") { tela = await janela.navigator.wakeLock?.request("screen") ?? null; tela?.addEventListener?.("release", () => { tela = null; }); }
      else if (!precisa && tela) { const t = tela; tela = null; await t.release(); }
    } catch { tela = null; }
  }

  async function conferir() {
    if (conferindo) { denovo = true; return; }
    conferindo = true;
    janela.clearTimeout(espera);
    let proximo = RITMO;
    try {
      for (const a of [...await vencidos(memoria), ...await timersVencidos(memoria)]) {
        mostrar(a.texto);
        if (a.tipo) tocar(a.texto, a.tipo);
        falar(a.texto.replace(/^\S+\s/, ""));  // sem o desenho do começo
      }
      const timers = await lerTimers(memoria), agora = Date.now();
      await segurarTela(timers.length > 0);
      proximo = Math.max(50, Math.min(RITMO, ...timers.map((t) => t.fim - agora)));
    } catch { /* memória ocupada: tenta de novo no próximo ciclo */ }
    conferindo = false;
    if (denovo) { denovo = false; return conferir(); }
    espera = janela.setTimeout(conferir, proximo);
  }

  doc.addEventListener("visibilitychange", () => { if (doc.visibilityState === "visible") conferir(); });
  return { conferir, parar, mudou(pararSom) { if (pararSom) parar(); return conferir(); } };
}
