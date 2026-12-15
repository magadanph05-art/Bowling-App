import type { FotogramaPose, Punto } from './types';

/** Índices de MediaPipe Pose (33 puntos). */
export const P = {
  nariz: 0,
  hombroI: 11, hombroD: 12,
  codoI: 13, codoD: 14,
  munecaI: 15, munecaD: 16,
  caderaI: 23, caderaD: 24,
  rodillaI: 25, rodillaD: 26,
  tobilloI: 27, tobilloD: 28,
  talonI: 29, talonD: 30,
  puntaI: 31, puntaD: 32,
} as const;

/** Conexiones del esqueleto para dibujarlo. */
export const HUESOS: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [29, 31], [27, 31],
  [24, 26], [26, 28], [28, 30], [30, 32], [28, 32],
];

/** Ángulo en grados en el vértice b formado por a-b-c (0–180). */
export function angulo(a: Punto, b: Punto, c: Punto, aspecto = 1): number {
  const v1x = (a.x - b.x) * aspecto, v1y = a.y - b.y;
  const v2x = (c.x - b.x) * aspecto, v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (n === 0) return NaN;
  const cos = Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y) / n));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Inclinación de un segmento respecto a la vertical hacia abajo, en grados.
 * 0 = colgando, 90 = horizontal, 180 = hacia arriba.
 */
export function inclinacionDesdeAbajo(desde: Punto, hasta: Punto, aspecto = 1): number {
  const dx = (hasta.x - desde.x) * aspecto;
  const dy = hasta.y - desde.y;
  return (Math.atan2(Math.abs(dx), dy) * 180) / Math.PI;
}

/** Inclinación de un segmento respecto a la vertical hacia arriba (0 = recto). */
export function inclinacionDesdeArriba(desde: Punto, hasta: Punto, aspecto = 1): number {
  const dx = (hasta.x - desde.x) * aspecto;
  const dy = desde.y - hasta.y;
  return (Math.atan2(Math.abs(dx), dy) * 180) / Math.PI;
}

export function medio(a: Punto, b: Punto): Punto {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) };
}

/**
 * Suaviza las poses con una media móvil centrada, ponderada por visibilidad.
 * Reduce el temblor de MediaPipe sin desplazar los momentos clave.
 */
export function suavizar(frames: FotogramaPose[], radio = 2): FotogramaPose[] {
  if (frames.length === 0) return [];
  const n = frames[0].p.length;
  return frames.map((f, i) => {
    const p: Punto[] = [];
    for (let k = 0; k < n; k++) {
      let sx = 0, sy = 0, sw = 0, vmax = 0;
      for (let j = Math.max(0, i - radio); j <= Math.min(frames.length - 1, i + radio); j++) {
        const q = frames[j].p[k];
        const w = Math.max(q.v, 0.05);
        sx += q.x * w; sy += q.y * w; sw += w;
        vmax = Math.max(vmax, q.v);
      }
      p.push({ x: sx / sw, y: sy / sw, v: f.p[k].v > 0 ? f.p[k].v : vmax });
    }
    return { t: f.t, p };
  });
}

export function mediaYDesviacion(xs: number[]): { media: number; desv: number } {
  const v = xs.filter((x) => Number.isFinite(x));
  if (v.length === 0) return { media: NaN, desv: NaN };
  const media = v.reduce((a, b) => a + b, 0) / v.length;
  const varz = v.reduce((a, b) => a + (b - media) ** 2, 0) / v.length;
  return { media, desv: Math.sqrt(varz) };
}
