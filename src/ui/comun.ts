import { h, svg } from './dom';
import { HUESOS } from '../core/geometria';
import type { Punto } from '../core/types';

export function cabecera(titulo: string, derecha?: Node | string | null) {
  return h('div', { class: 'cabecera' },
    h('h1', { class: 'titulo encender' }, titulo),
    derecha ?? null,
  );
}

export function irA(ruta: string) {
  location.hash = ruta;
}

/** Bolos vistos desde el jugador: el 1 delante, la fila 7-8-9-10 al fondo. */
export function selectorBolos(opciones: {
  enPie: Set<number>;
  disponibles: number[];
  alCambiar: (enPie: Set<number>) => void;
}) {
  const filas = [[1], [2, 3], [4, 5, 6], [7, 8, 9, 10]];
  const cont = h('div', { class: 'bolos', role: 'group', 'aria-label': 'Bolos que quedaron en pie' });
  const pintar = () => {
    cont.replaceChildren(...filas.map((fila) =>
      h('div', { class: 'hilera' }, fila.map((n) => {
        const disponible = opciones.disponibles.includes(n);
        const enPie = opciones.enPie.has(n);
        return h('button', {
          class: `bolo${enPie ? ' enpie' : ''}`,
          disabled: !disponible,
          'aria-pressed': String(enPie),
          'aria-label': `Bolo ${n}${enPie ? ', en pie' : ', derribado'}`,
          onclick: () => {
            if (enPie) opciones.enPie.delete(n); else opciones.enPie.add(n);
            pintar();
            opciones.alCambiar(opciones.enPie);
          },
        }, n);
      }))));
  };
  pintar();
  return Object.assign(cont, { pintar });
}

export function celebrarStrike() {
  navigator.vibrate?.([60, 40, 120]);
  const capa = h('div', { class: 'capa', onclick: () => capa.remove() }, h('div', { class: 'letrero' }, '¡Strike!'));
  const chispas = h('div', { class: 'estrellas' });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const d = 120 + Math.random() * 80;
    chispas.appendChild(h('span', {
      style: `left:50%;top:45%;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;animation-delay:${Math.random() * 0.2}s`,
    }, '✦'));
  }
  document.body.append(capa, chispas);
  setTimeout(() => { capa.remove(); chispas.remove(); }, 1600);
}

export function capaProgreso(texto: string) {
  const barra = h('div');
  const etiqueta = h('div', null, texto);
  const capa = h('div', { class: 'capa', role: 'status' }, etiqueta, h('div', { class: 'progreso' }, barra));
  document.body.appendChild(capa);
  return {
    progreso(p: number) { barra.style.width = `${Math.round(p * 100)}%`; },
    texto(t: string) { etiqueta.textContent = t; },
    cerrar() { capa.remove(); },
  };
}

/** Dibuja un esqueleto en un canvas. Los puntos vienen con x ya escalada por el aspecto. */
export function dibujarEsqueleto(
  ctx: CanvasRenderingContext2D, p: Punto[], aspecto: number,
  op: { color: string; ancho: number; fantasma?: boolean; destacar?: number[] },
) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const X = (q: Punto) => (q.x / aspecto) * W;
  const Y = (q: Punto) => q.y * H;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = op.color;
  ctx.lineWidth = op.ancho;
  ctx.globalAlpha = op.fantasma ? 0.45 : 1;
  if (op.fantasma) ctx.setLineDash([op.ancho, op.ancho * 2.5]);
  else { ctx.shadowColor = op.color; ctx.shadowBlur = 8; }
  for (const [a, b] of HUESOS) {
    if (p[a].v < 0.3 || p[b].v < 0.3) continue;
    ctx.beginPath(); ctx.moveTo(X(p[a]), Y(p[a])); ctx.lineTo(X(p[b]), Y(p[b])); ctx.stroke();
  }
  const cabeza = p[0];
  if (cabeza.v > 0.3) {
    const r = Math.hypot(X(p[11]) - X(p[12]), Y(p[11]) - Y(p[12])) * 0.5 + op.ancho * 3;
    ctx.beginPath(); ctx.arc(X(cabeza), Y(cabeza), Math.max(r, op.ancho * 4), 0, Math.PI * 2); ctx.stroke();
  }
  if (!op.fantasma) {
    ctx.fillStyle = '#4fd1c5';
    ctx.shadowColor = '#4fd1c5';
    for (const i of op.destacar ?? [13, 14, 15, 16, 25, 26]) {
      if (p[i].v < 0.3) continue;
      ctx.beginPath(); ctx.arc(X(p[i]), Y(p[i]), op.ancho * 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/** Silueta guía de la pantalla de grabar (como en el diseño). */
export function silueta() {
  return svg(`<svg class="guia" viewBox="0 0 346 430" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <line x1="0" y1="372" x2="346" y2="372" stroke="#4fd1c5" stroke-opacity=".5" stroke-dasharray="6 6"/>
    <g stroke="#ff4d6d" stroke-opacity=".55" stroke-width="3" fill="none" stroke-linecap="round">
      <circle cx="173" cy="96" r="18"/><line x1="173" y1="114" x2="168" y2="210"/><line x1="170" y1="136" x2="215" y2="190"/><line x1="170" y1="136" x2="130" y2="196"/><line x1="168" y1="210" x2="200" y2="290"/><line x1="200" y1="290" x2="190" y2="370"/><line x1="168" y1="210" x2="130" y2="290"/><line x1="130" y1="290" x2="110" y2="370"/>
    </g></svg>`);
}
