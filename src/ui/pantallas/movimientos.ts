import { P, medio } from '../../core/geometria';
import { FASES_VISIBLES, NOMBRE_FASE } from '../../core/reglas';
import type { Fases, FaseId, FotogramaPose, Perfil, Punto, Tiro } from '../../core/types';
import { leerTiro, leerVideo, todosLosTiros } from '../../data/db';
import { cabecera, dibujarEsqueleto } from '../comun';
import { h } from '../dom';

type Vista = 'video' | 'video+esqueleto' | 'esqueleto' | 'modelo';

const MOMENTO_FASE: Record<FaseId, keyof Fases> = {
  pushaway: 'inicio', swing: 'swingFondo', backswing: 'backswingTope', slide: 'pieApoyo', suelta: 'suelta', follow: 'suelta',
};

function poseEn(frames: FotogramaPose[], t: number): FotogramaPose | null {
  if (!frames.length) return null;
  let lo = 0, hi = frames.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (frames[m].t < t) lo = m + 1; else hi = m; }
  const b = frames[lo], a = frames[Math.max(0, lo - 1)];
  return Math.abs(a.t - t) < Math.abs(b.t - t) ? a : b;
}

/**
 * Coloca la pose del tiro modelo sobre el cuerpo del jugador: misma cadera y
 * mismo tamaño de tronco, alineando el tiempo por el momento de la suelta.
 */
function fantasma(modelo: FotogramaPose, actual: FotogramaPose): Punto[] {
  const ca = medio(actual.p[P.caderaI], actual.p[P.caderaD]);
  const ha = medio(actual.p[P.hombroI], actual.p[P.hombroD]);
  const cm = medio(modelo.p[P.caderaI], modelo.p[P.caderaD]);
  const hm = medio(modelo.p[P.hombroI], modelo.p[P.hombroD]);
  const esc = Math.hypot(ha.x - ca.x, ha.y - ca.y) / (Math.hypot(hm.x - cm.x, hm.y - cm.y) || 1);
  return modelo.p.map((q) => ({ x: ca.x + (q.x - cm.x) * esc, y: ca.y + (q.y - cm.y) * esc, v: q.v }));
}

/** Pantalla 3: ver mis movimientos. */
export async function pantallaMovimientos(perfil: Perfil, id: string): Promise<{ el: HTMLElement; salir: () => void }> {
  const tiro = await leerTiro(id);
  if (!tiro) return { el: h('main', null, cabecera('Tus movimientos'), h('div', { class: 'vacio' }, 'No se encontró el tiro.')), salir: () => {} };
  const t: Tiro = tiro;
  const blob = await leerVideo(id);
  const url = blob ? URL.createObjectURL(blob) : null;

  // Tiro modelo de referencia: el más reciente con la misma bola y estilo.
  const modelo = (await todosLosTiros()).filter((x) => x.modelo && x.id !== t.id && x.analisis && x.estilo === perfil.estilo).at(-1);

  let vista: Vista = url ? 'video+esqueleto' : 'esqueleto';
  let lento = true;
  const aspecto = (() => {
    // x viene multiplicada por ancho/alto: el máximo da una idea del aspecto si no hay vídeo.
    const xs = t.pose.flatMap((f) => f.p.map((q) => q.x));
    return Math.max(1, Math.ceil(Math.max(...xs, 1) * 4) / 4);
  })();

  const video = h('video', { muted: true, playsInline: true, loop: true, preload: 'auto', src: url ?? undefined, 'aria-label': 'Vídeo del tiro' });
  const lienzo = h('canvas');
  const rotulo = h('div', { class: 'rotulo' }, 'Cámara lenta');
  const repro = h('div', { class: 'reproductor' }, url ? video : null, lienzo, rotulo);

  let aspectoReal = aspecto;
  let tiempoSinVideo = 0;
  let ultimo = performance.now();
  let vivo = true;
  let pausado = false;

  function ajustarLienzo() {
    const w = repro.clientWidth || 340;
    const hgt = url && video.videoWidth ? (w * video.videoHeight) / video.videoWidth : w / aspectoReal;
    lienzo.width = Math.round(w * devicePixelRatio);
    lienzo.height = Math.round(hgt * devicePixelRatio);
    if (!url) { lienzo.style.position = 'static'; lienzo.style.height = `${hgt}px`; }
  }
  video.addEventListener('loadedmetadata', () => {
    aspectoReal = video.videoWidth / video.videoHeight || aspecto;
    ajustarLienzo();
    video.playbackRate = lento ? 0.25 : 1;
    video.play().catch(() => {});
  });

  const duracion = t.pose.at(-1)?.t ?? 0;
  const tActual = () => (url ? video.currentTime * 1000 : tiempoSinVideo);

  function dibujar() {
    if (!vivo) return;
    const ahora = performance.now();
    if (!url && !pausado) tiempoSinVideo = (tiempoSinVideo + (ahora - ultimo) * (lento ? 0.25 : 1)) % Math.max(1, duracion);
    ultimo = ahora;
    const ctx = lienzo.getContext('2d')!;
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    video.style.visibility = vista === 'esqueleto' ? 'hidden' : 'visible';
    if (vista === 'esqueleto' || !url) { ctx.fillStyle = '#120c16'; ctx.fillRect(0, 0, lienzo.width, lienzo.height); }
    const ms = tActual();
    const f = poseEn(t.pose, ms);
    const ancho = Math.max(2, lienzo.width / 110);
    if (vista === 'modelo' && modelo?.analisis && t.analisis && f) {
      const desfase = modelo.analisis.fases.suelta - t.analisis.fases.suelta;
      const m = poseEn(modelo.pose, ms + desfase);
      if (m) dibujarEsqueleto(ctx, fantasma(m, f), aspectoReal, { color: '#f6e7c8', ancho, fantasma: true });
    }
    if (f && vista !== 'video') dibujarEsqueleto(ctx, f.p, aspectoReal, { color: '#ff4d6d', ancho });
    requestAnimationFrame(dibujar);
  }

  const botonesVista = h('div', { class: 'selector', role: 'tablist' });
  const opciones: [Vista, string][] = [['video', 'Vídeo'], ['video+esqueleto', 'Vídeo + esqueleto'], ['esqueleto', 'Esqueleto'], ['modelo', 'Modelo']];
  function pintarBotones() {
    botonesVista.replaceChildren(...opciones.map(([v, texto]) => h('button', {
      class: vista === v ? 'activo' : '', role: 'tab', 'aria-selected': String(vista === v),
      disabled: (v === 'video' && !url) || (v === 'modelo' && !modelo),
      title: v === 'modelo' && !modelo ? 'Guarda un tiro modelo con la estrella para compararte' : undefined,
      onclick: () => { vista = v; pintarBotones(); },
    }, texto)));
  }
  pintarBotones();

  const botonPausa = h('button', { class: 'boton sec', onclick: () => {
    pausado = !pausado;
    if (url) { if (pausado) video.pause(); else video.play().catch(() => {}); }
    botonPausa.textContent = pausado ? 'Seguir' : 'Pausa';
  } }, 'Pausa');
  const botonVelocidad = h('button', { class: 'boton sec', onclick: () => {
    lento = !lento;
    video.playbackRate = lento ? 0.25 : 1;
    rotulo.textContent = lento ? 'Cámara lenta' : 'Velocidad real';
    botonVelocidad.textContent = lento ? 'Velocidad real' : 'Cámara lenta';
  } }, 'Velocidad real');

  function irAFase(f: FaseId) {
    if (!t.analisis) return;
    const ms = t.analisis.fases[MOMENTO_FASE[f]];
    pausado = true;
    botonPausa.textContent = 'Seguir';
    if (url) { video.pause(); video.currentTime = ms / 1000; } else tiempoSinVideo = ms;
    rotulo.textContent = NOMBRE_FASE[f];
  }

  const a = t.analisis;
  const listaFases = a
    ? h('div', { class: 'fases' }, FASES_VISIBLES.map((f) => {
      const estado = a.estadoFases[f];
      return h('button', { class: `fase${estado === 'ajustar' ? ' ajustar' : ''}`, onclick: () => irAFase(f) },
        h('span', null, NOMBRE_FASE[f]),
        h('span', { class: estado }, estado === 'bien' ? 'Bien' : 'A ajustar'));
    }))
    : h('div', { class: 'vacio' }, 'Este tiro no tiene análisis.');

  const momento = a && Number.isFinite(a.metricas.sueltaVsApoyoMs)
    ? h('div', { class: 'sub' }, `Suelta respecto al pie de apoyo: ${Math.round(a.metricas.sueltaVsApoyoMs)} ms ${a.metricas.sueltaVsApoyoMs >= 0 ? 'después' : 'antes'}.`)
    : null;

  const el = h('main', null,
    cabecera('Tus movimientos', h('a', { class: 'chip', href: `#/tiro/${t.id}` }, '← Tiro')),
    repro,
    botonesVista,
    h('div', { class: 'controles' }, botonPausa, botonVelocidad),
    !url ? h('div', { class: 'sub' }, 'El vídeo completo de este tiro no se guardó (solo se guardan el mejor y el peor de cada partida). Se ve el esqueleto.') : null,
    listaFases,
    momento,
    a?.prioridad
      ? h('div', { class: 'tarjeta roja' }, h('div', { class: 'etiqueta' }, 'Tu prioridad'), h('div', { class: 'prioridad-texto' }, a.prioridad.texto))
      : null,
  );

  requestAnimationFrame(() => { ajustarLienzo(); dibujar(); });
  const alRedimensionar = () => ajustarLienzo();
  addEventListener('resize', alRedimensionar);

  return {
    el,
    salir: () => {
      vivo = false;
      removeEventListener('resize', alRedimensionar);
      video.pause();
      if (url) URL.revokeObjectURL(url);
    },
  };
}
