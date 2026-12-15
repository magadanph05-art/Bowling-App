import { P } from '../../core/geometria';
import type { Perfil } from '../../core/types';
import { partidaActual, tirosDePartida } from '../../data/db';
import { poseEnVivo, precargar } from '../../pose/analizador';
import { cabecera, irA, silueta } from '../comun';
import { aviso, h } from '../dom';
import { procesarClip } from '../procesar';

const DURACION_MAX_MS = 6000;

/**
 * Pantalla 1: grabar. Cámara de lado (modo técnica). El modo recorrido
 * (cámara detrás) llega en la fase 2.
 */
export async function pantallaGrabar(perfil: Perfil): Promise<{ el: HTMLElement; salir: () => void }> {
  precargar();
  const partida = await partidaActual(perfil);
  const n = (await tirosDePartida(partida.id)).length + 1;

  const video = h('video', { muted: true, playsInline: true, autoplay: true, 'aria-label': 'Vista de la cámara' });
  const nota = h('div', { class: 'nota' }, 'Pon el móvil de lado, a la altura de la cadera');
  const puntoEstado = h('span', { class: 'punto' });
  const textoEstado = h('span', null, 'Buscando al jugador…');
  const visor = h('div', { class: 'visor' }, video, silueta(), nota, h('div', { class: 'estado' }, puntoEstado, textoEstado));

  let stream: MediaStream | null = null;
  let grabador: MediaRecorder | null = null;
  let trozos: Blob[] = [];
  let corte: number | undefined;
  let vivo = true;
  let auto = false;
  let cuerpoVisibleDesde = 0;
  let cuerpoVisible = false;

  const botonRec = h('button', { class: 'boton-rec', 'aria-label': 'Grabar tiro', onclick: () => (grabador ? parar() : empezar()) }, h('span'));
  const botonAuto = h('button', {
    class: 'lateral', 'aria-pressed': 'false',
    onclick: () => {
      auto = !auto;
      botonAuto.classList.toggle('activo', auto);
      botonAuto.setAttribute('aria-pressed', String(auto));
      aviso(auto ? 'Grabación automática: empieza cuando estés quieto en el encuadre' : 'Grabación automática desactivada');
    },
  }, 'Grabación automática');
  const entradaArchivo = h('input', { type: 'file', accept: 'video/*', class: 'oculto', onchange: () => {
    const f = entradaArchivo.files?.[0];
    if (f) { salir(); procesarClip(f, perfil); }
  } });
  const botonImportar = h('button', { class: 'lateral', onclick: () => entradaArchivo.click() }, 'Importar vídeo');

  function mimeSoportado() {
    const tipos = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm', 'video/mp4'];
    return tipos.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
  }

  function empezar() {
    if (!stream) { aviso('La cámara no está disponible: puedes importar un vídeo.'); return; }
    trozos = [];
    const mimeType = mimeSoportado();
    grabador = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 6_000_000 } : undefined);
    grabador.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
    grabador.onstop = () => {
      const blob = new Blob(trozos, { type: grabador?.mimeType || 'video/webm' });
      grabador = null;
      botonRec.classList.remove('grabando');
      if (blob.size > 0) { salir(); procesarClip(blob, perfil); }
    };
    grabador.start(250);
    botonRec.classList.add('grabando');
    botonRec.setAttribute('aria-label', 'Parar grabación');
    puntoEstado.className = 'punto rec';
    textoEstado.textContent = 'Grabando…';
    corte = window.setTimeout(parar, DURACION_MAX_MS);
  }

  function parar() {
    clearTimeout(corte);
    if (grabador?.state === 'recording') grabador.stop();
  }

  // Comprueba en vivo que el cuerpo completo esté en el encuadre.
  async function vigilar() {
    if (!vivo) return;
    if (video.readyState >= 2 && !grabador) {
      try {
        const lm = await poseEnVivo(video);
        const clave = [P.nariz, P.hombroD, P.hombroI, P.munecaD, P.munecaI, P.tobilloD, P.tobilloI];
        const ok = !!lm && clave.every((i) => (lm[i].visibility ?? 0) > 0.5 && lm[i].y > 0 && lm[i].y < 1);
        if (ok !== cuerpoVisible) { cuerpoVisible = ok; cuerpoVisibleDesde = performance.now(); }
        puntoEstado.className = `punto${ok ? ' ok' : ''}`;
        textoEstado.textContent = ok ? 'Cuerpo completo en el encuadre' : 'Busca que se vea el cuerpo entero';
        if (auto && ok && performance.now() - cuerpoVisibleDesde > 1200) empezar();
      } catch { /* el modelo aún carga */ }
    }
    setTimeout(vigilar, 250);
  }

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } },
    });
    video.srcObject = stream;
    vigilar();
  } catch {
    nota.textContent = 'No hay acceso a la cámara. Puedes importar un vídeo de un tiro grabado de lado.';
    textoEstado.textContent = 'Sin cámara';
  }

  function salir() {
    vivo = false;
    clearTimeout(corte);
    if (grabador?.state === 'recording') { grabador.onstop = null; grabador.stop(); }
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  }

  const el = h('main', null,
    cabecera('Strike Coach', h('button', { class: 'chip', onclick: () => irA('/ajustes'), 'aria-label': 'Ajustes' }, `Partida ${partida.numero} · Tiro ${n} ⚙`)),
    h('div', { class: 'selector', role: 'tablist' },
      h('button', { class: 'activo', role: 'tab', 'aria-selected': 'true' }, 'Técnica · de lado'),
      h('button', { role: 'tab', 'aria-selected': 'false', onclick: () => aviso('El modo Recorrido (cámara detrás) llega en la fase 2.') }, 'Recorrido · detrás'),
    ),
    visor,
    h('div', { class: 'grabar' }, botonAuto, botonRec, botonImportar),
    entradaArchivo,
    h('p', { class: 'sub', style: 'text-align:center;margin:0' }, 'Graba solo el tiro (máx. 6 s). El vídeo no sale del móvil.'),
  );
  return { el, salir };
}
