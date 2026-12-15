import type { FotogramaPose, Punto } from '../src/core/types';

/**
 * Genera un tiro sintético visto de lado (jugador diestro, avanzando hacia +x).
 * El brazo gira desde el hombro: 0° = colgando, + hacia delante, − hacia atrás.
 */
export function tiroSintetico(op: { pieParaMs?: number; sueltaMs?: number; fps?: number } = {}): FotogramaPose[] {
  const fps = op.fps ?? 30;
  const pieParaMs = op.pieParaMs ?? 1600;
  const sueltaMs = op.sueltaMs ?? 1700;
  const duracion = 2200;
  const L = 0.2; // tronco
  const brazo = 0.8 * L;

  // Ángulo del brazo por tramos (ms → grados).
  const claves: [number, number][] = [
    [0, 10], [200, 10], [500, 70], [800, 0], [1250, -150], [sueltaMs, 0], [2000, 150], [duracion, 150],
  ];
  const ang = (t: number) => {
    for (let i = 1; i < claves.length; i++) {
      const [t0, a0] = claves[i - 1], [t1, a1] = claves[i];
      if (t <= t1) return a0 + ((a1 - a0) * (t - t0)) / (t1 - t0);
    }
    return claves[claves.length - 1][1];
  };

  const frames: FotogramaPose[] = [];
  for (let t = 0; t <= duracion; t += 1000 / fps) {
    const avance = 0.5 * Math.min(t, pieParaMs) / pieParaMs;
    const cx = 0.2 + avance;
    const cadera = { x: cx, y: 0.6 };
    const hombro = { x: cx + 0.06, y: 0.6 - L };
    const a = (ang(t) * Math.PI) / 180;
    const muneca = { x: hombro.x + Math.sin(a) * brazo, y: hombro.y + Math.cos(a) * brazo };
    const codo = { x: (hombro.x + muneca.x) / 2, y: (hombro.y + muneca.y) / 2 };
    const rodilla = { x: cx + 0.08, y: 0.75 };
    const tobillo = { x: cx + 0.1, y: 0.9 };

    const p: Punto[] = Array.from({ length: 33 }, () => ({ x: cx, y: 0.5, v: 0.9 }));
    const pon = (i: number, q: { x: number; y: number }) => { p[i] = { x: q.x, y: q.y, v: 0.95 }; };
    pon(0, { x: hombro.x + 0.02, y: hombro.y - 0.08 });
    pon(11, hombro); pon(12, hombro);
    pon(13, codo); pon(14, codo);
    pon(15, muneca); pon(16, muneca);
    pon(23, cadera); pon(24, cadera);
    pon(25, rodilla); pon(26, { x: cx - 0.05, y: 0.75 });
    pon(27, tobillo); pon(28, { x: cx - 0.1, y: 0.88 });
    frames.push({ t: Math.round(t), p });
  }
  return frames;
}
