import { P, angulo, inclinacionDesdeAbajo, inclinacionDesdeArriba, medio } from './geometria';
import type { Fases, FotogramaPose, Mano, Metricas, Punto } from './types';

/**
 * Detecta las fases del tiro y calcula las medidas del cuerpo a partir de las
 * poses (vista lateral). Las coordenadas x deben venir ya multiplicadas por
 * ancho/alto del vídeo para que los ángulos sean reales.
 *
 * Es heurístico: sigue la muñeca de la mano dominante y el tobillo del pie de
 * slide (el contrario a la mano dominante).
 */

interface Lado {
  hombro: number; codo: number; muneca: number;
  cadera: number; rodilla: number; tobillo: number;
}

export function ladoBola(mano: Mano): Lado {
  return mano === 'diestro'
    ? { hombro: P.hombroD, codo: P.codoD, muneca: P.munecaD, cadera: P.caderaD, rodilla: P.rodillaD, tobillo: P.tobilloD }
    : { hombro: P.hombroI, codo: P.codoI, muneca: P.munecaI, cadera: P.caderaI, rodilla: P.rodillaI, tobillo: P.tobilloI };
}

/** El pie de slide es el contrario a la mano dominante. */
export function ladoSlide(mano: Mano): Lado {
  return ladoBola(mano === 'diestro' ? 'zurdo' : 'diestro');
}

export interface ResultadoFases {
  fases: Fases;
  indices: Record<keyof Fases, number>;
  metricas: Metricas;
  avisos: string[];
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

function argMin(xs: number[], desde: number, hasta: number): number {
  let best = desde;
  for (let i = desde; i <= hasta; i++) if (xs[i] < xs[best]) best = i;
  return best;
}
function argMax(xs: number[], desde: number, hasta: number): number {
  let best = desde;
  for (let i = desde; i <= hasta; i++) if (xs[i] > xs[best]) best = i;
  return best;
}

export function detectarFases(frames: FotogramaPose[], mano: Mano, alturaCm: number): ResultadoFases | null {
  const avisos: string[] = [];
  if (frames.length < 15) return null;

  const bola = ladoBola(mano);
  const slide = ladoSlide(mano);
  const n = frames.length;

  const caderaM = frames.map((f) => medio(f.p[P.caderaI], f.p[P.caderaD]));
  const hombroM = frames.map((f) => medio(f.p[P.hombroI], f.p[P.hombroD]));

  // Longitud del tronco: escala del cuerpo en la imagen.
  const L = mediana(frames.map((_, i) => Math.hypot(hombroM[i].x - caderaM[i].x, hombroM[i].y - caderaM[i].y)));
  if (!(L > 0)) return null;
  // Hombro–cadera ≈ 0,29 de la altura de una persona adulta.
  const cmPorUnidad = (0.29 * alturaCm) / L;

  // Sentido de la marcha: hacia donde avanza la cadera.
  const avance = caderaM[n - 1].x - caderaM[0].x;
  const dir = avance >= 0 ? 1 : -1;
  if (Math.abs(avance) < 0.5 * L) avisos.push('Apenas se ve avanzar al jugador: comprueba que la cámara esté de lado.');

  const visib = mediana(frames.map((f) => Math.min(f.p[bola.muneca].v, f.p[slide.tobillo].v, f.p[bola.hombro].v)));
  if (visib < 0.5) avisos.push('La mano o el pie de apoyo se ven poco: intenta que el cuerpo completo quede en el encuadre.');

  // Muñeca respecto a la cadera, en longitudes de tronco: adelante (+) y arriba (+).
  const rel = frames.map((f, i) => ((f.p[bola.muneca].x - caderaM[i].x) * dir) / L);
  const alt = frames.map((f, i) => (caderaM[i].y - f.p[bola.muneca].y) / L);

  // Ángulo del brazo hacia atrás (0 = colgando, 90 = horizontal atrás, 180 = vertical arriba).
  const atras = frames.map((f) => {
    const h = f.p[bola.hombro], m = f.p[bola.muneca];
    return (Math.atan2(-(m.x - h.x) * dir, m.y - h.y) * 180) / Math.PI;
  });
  // Tope del backswing: el brazo más levantado por detrás.
  const iTope = argMax(atras, Math.floor(n * 0.1), Math.floor(n * 0.9));
  // Fin del pushaway: la bola más adelantada antes del backswing.
  const iPush = iTope > 0 ? argMax(rel, 0, iTope) : 0;
  // Fondo del swing (bajada) entre pushaway y tope.
  const iFondo = iPush < iTope ? argMin(alt, iPush, iTope) : iPush;
  // Suelta: el punto más bajo de la muñeca tras el backswing.
  const iSuelta = iTope < n - 1 ? argMin(alt, iTope + 1, n - 1) : n - 1;

  // Inicio del movimiento: primera vez que la muñeca se separa de su posición inicial.
  let iInicio = 0;
  for (let i = 1; i <= iPush; i++) {
    if (Math.hypot(rel[i] - rel[0], alt[i] - alt[0]) > 0.15) { iInicio = Math.max(0, i - 1); break; }
  }

  // Pie de apoyo: el pie de slide deja de avanzar (tras su máxima velocidad).
  const pie = frames.map((f) => f.p[slide.tobillo].x * dir);
  const vel: number[] = pie.map((x, i) => (i === 0 ? 0 : (x - pie[i - 1]) / Math.max(1, frames[i].t - frames[i - 1].t)));
  const iVmax = argMax(vel, Math.max(1, iPush), n - 1);
  let iApoyo = n - 1;
  const umbral = Math.max(vel[iVmax] * 0.15, 1e-6);
  for (let i = iVmax; i < n - 2; i++) {
    if (vel[i] < umbral && vel[i + 1] < umbral && vel[i + 2] < umbral) { iApoyo = i; break; }
  }

  const t = (i: number) => frames[i].t;
  const fases: Fases = {
    inicio: t(iInicio),
    pushawayFin: t(iPush),
    swingFondo: t(iFondo),
    backswingTope: t(iTope),
    pieApoyo: t(iApoyo),
    suelta: t(iSuelta),
    fin: t(n - 1),
  };
  const indices = { inicio: iInicio, pushawayFin: iPush, swingFondo: iFondo, backswingTope: iTope, pieApoyo: iApoyo, suelta: iSuelta, fin: n - 1 };

  if (!(iInicio <= iPush && iPush <= iTope && iTope < iSuelta)) {
    avisos.push('No se reconocen bien las fases del tiro: graba el tiro completo, desde la posición inicial hasta el follow-through.');
  }

  const fp = (i: number, k: number): Punto => frames[i].p[k];

  // Altura de la cabeza durante el slide (de 200 ms antes del apoyo a 100 ms tras la suelta).
  const ventanaCabeza = frames
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => f.t >= fases.pieApoyo - 200 && f.t <= fases.suelta + 100)
    .map(({ f }) => f.p[P.nariz].y);
  const cabeza = ventanaCabeza.length > 1 ? (Math.max(...ventanaCabeza) - Math.min(...ventanaCabeza)) * cmPorUnidad : 0;

  // Follow-through: el brazo más alto tras la suelta.
  let follow = 0;
  for (let i = iSuelta; i < n; i++) follow = Math.max(follow, inclinacionDesdeAbajo(fp(i, bola.hombro), fp(i, bola.muneca)));

  const metricas: Metricas = {
    alturaBackswing: inclinacionDesdeAbajo(fp(iTope, bola.hombro), fp(iTope, bola.muneca)),
    codoTope: angulo(fp(iTope, bola.hombro), fp(iTope, bola.codo), fp(iTope, bola.muneca)),
    rodillaSuelta: angulo(fp(iSuelta, slide.cadera), fp(iSuelta, slide.rodilla), fp(iSuelta, slide.tobillo)),
    torsoSuelta: inclinacionDesdeArriba(caderaM[iSuelta], hombroM[iSuelta]),
    sueltaVsApoyoMs: fases.suelta - fases.pieApoyo,
    sueltaVsPieCm: (fp(iSuelta, bola.muneca).x - fp(iSuelta, slide.tobillo).x) * dir * cmPorUnidad,
    cabezaSlideCm: cabeza,
    followAltura: follow,
    ritmoMs: fases.suelta - fases.inicio,
  };

  return { fases, indices, metricas, avisos };
}
