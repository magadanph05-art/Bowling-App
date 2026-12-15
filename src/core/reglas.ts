import { mediaYDesviacion } from './geometria';
import type { Correccion, Estilo, FaseId, Metricas } from './types';

/**
 * Motor de reglas: rangos medibles por fase y estilo. No es IA: es rápido y
 * predecible.
 *
 * IMPORTANTE: los rangos son PROVISIONALES. Deben sustituirse por los de la
 * guía de técnica (con fuentes) que el jugador revisa en la fase 0, y después
 * se ajustan solos con los tiros modelo del propio jugador.
 */

export interface Regla {
  metrica: string;
  fase: FaseId;
  min: number;
  max: number;
  /** Cuánto suele costar en puntos (1 = poco, 3 = mucho). */
  peso: number;
  bajo: string;
  alto: string;
  /** Si es un aviso de lesión, se muestra siempre y no se adapta. */
  lesion?: boolean;
}

export interface InfoMetrica {
  nombre: string;
  unidad: string;
  decimales: number;
}

export const METRICAS: Record<string, InfoMetrica> = {
  alturaBackswing: { nombre: 'Altura del backswing', unidad: '°', decimales: 0 },
  codoTope: { nombre: 'Codo en el tope del backswing', unidad: '°', decimales: 0 },
  rodillaSuelta: { nombre: 'Rodilla de apoyo en la suelta', unidad: '°', decimales: 0 },
  torsoSuelta: { nombre: 'Inclinación del tronco en la suelta', unidad: '°', decimales: 0 },
  sueltaVsApoyoMs: { nombre: 'Momento de la suelta', unidad: ' ms', decimales: 0 },
  sueltaVsPieCm: { nombre: 'Bola respecto al pie en la suelta', unidad: ' cm', decimales: 0 },
  cabezaSlideCm: { nombre: 'Movimiento de la cabeza en el slide', unidad: ' cm', decimales: 1 },
  followAltura: { nombre: 'Altura del follow-through', unidad: '°', decimales: 0 },
  ritmoMs: { nombre: 'Duración del approach', unidad: ' ms', decimales: 0 },
};

export const NOMBRE_FASE: Record<FaseId, string> = {
  pushaway: 'Pushaway',
  swing: 'Swing y backswing',
  backswing: 'Swing y backswing',
  slide: 'Slide',
  suelta: 'Suelta',
  follow: 'Follow-through',
};

/** Fases que se muestran en la pantalla de movimientos, en orden. */
export const FASES_VISIBLES: FaseId[] = ['pushaway', 'swing', 'slide', 'suelta', 'follow'];

const comunes: Regla[] = [
  {
    metrica: 'sueltaVsApoyoMs', fase: 'suelta', min: -40, max: 80, peso: 3,
    bajo: 'Espera a que el pie de apoyo se asiente antes de soltar: sueltas {d} antes.',
    alto: 'Suelta un poco antes: sueltas {d} después de que el pie de apoyo se detenga.',
  },
  {
    metrica: 'cabezaSlideCm', fase: 'slide', min: 0, max: 8, peso: 2,
    bajo: '', alto: 'Mantén la cabeza quieta en el slide: se mueve unos {v}.',
  },
  {
    metrica: 'rodillaSuelta', fase: 'slide', min: 0, max: 168, peso: 3, lesion: true,
    bajo: '', alto: 'Cuidado: frenas con la rodilla de apoyo casi recta. Eso carga la articulación.',
  },
];

export const REGLAS: Record<Estilo, Regla[]> = {
  'dos-manos': [
    ...comunes,
    {
      metrica: 'alturaBackswing', fase: 'swing', min: 90, max: 175, peso: 2,
      bajo: 'Deja que la bola suba más en el backswing, por encima del hombro.', alto: '',
    },
    {
      metrica: 'rodillaSuelta', fase: 'slide', min: 95, max: 145, peso: 3,
      bajo: 'Flexionas demasiado la rodilla de apoyo; sube un poco para no perder equilibrio.',
      alto: 'Flexiona más la rodilla de apoyo para bajar a la bola.',
    },
    {
      metrica: 'torsoSuelta', fase: 'suelta', min: 30, max: 65, peso: 2,
      bajo: 'Inclina un poco más el tronco hacia delante en la suelta.',
      alto: 'Tronco demasiado inclinado en la suelta: levanta un poco el pecho.',
    },
    {
      metrica: 'followAltura', fase: 'follow', min: 85, max: 200, peso: 1,
      bajo: 'Termina el movimiento con el brazo más alto, hacia el objetivo.', alto: '',
    },
  ],
  'una-mano': [
    ...comunes,
    {
      metrica: 'alturaBackswing', fase: 'swing', min: 60, max: 125, peso: 2,
      bajo: 'Backswing algo corto: deja que la bola suba hasta la altura del hombro.',
      alto: 'Acorta el backswing: sube por encima del hombro y cuesta controlarlo.',
    },
    {
      metrica: 'codoTope', fase: 'swing', min: 155, max: 180, peso: 2,
      bajo: 'Mantén el brazo recto en el backswing: el codo se dobla.', alto: '',
    },
    {
      metrica: 'rodillaSuelta', fase: 'slide', min: 105, max: 150, peso: 3,
      bajo: 'Flexionas demasiado la rodilla de apoyo; sube un poco para no perder equilibrio.',
      alto: 'Flexiona más la rodilla de apoyo para bajar a la bola.',
    },
    {
      metrica: 'torsoSuelta', fase: 'suelta', min: 15, max: 45, peso: 2,
      bajo: 'Inclina un poco más el tronco hacia delante en la suelta.',
      alto: 'Tronco demasiado inclinado en la suelta: levanta un poco el pecho.',
    },
    {
      metrica: 'followAltura', fase: 'follow', min: 85, max: 200, peso: 1,
      bajo: 'Termina el movimiento con el brazo más alto, hacia el objetivo.', alto: '',
    },
  ],
};

export function formatear(metrica: string, valor: number, conSigno = false): string {
  const info = METRICAS[metrica];
  if (!info || !Number.isFinite(valor)) return '–';
  const s = Math.abs(valor).toFixed(info.decimales).replace('.', ',');
  const signo = conSigno && valor < 0 ? '−' : '';
  return `${signo}${s}${info.unidad}`;
}

export interface OpcionesEvaluacion {
  /** Si el tiro fue strike, no se corrige nada salvo los avisos de lesión. */
  strike?: boolean;
  /** Medidas de los tiros modelo del jugador, para adaptar los rangos. */
  modelos?: Metricas[];
}

/**
 * Rango personal: si hay al menos 3 tiros modelo, el rango sale de la media
 * ± 2 desviaciones de esos tiros (con un margen mínimo del 15 % del rango
 * base, para no volverse demasiado estricto).
 */
export function rangoEfectivo(regla: Regla, modelos: Metricas[] = []): [number, number] {
  if (regla.lesion) return [regla.min, regla.max];
  const valores = modelos.map((m) => m[regla.metrica]).filter((x) => Number.isFinite(x));
  if (valores.length < 3) return [regla.min, regla.max];
  const { media, desv } = mediaYDesviacion(valores);
  const margen = Math.max(2 * desv, 0.15 * (regla.max - regla.min));
  return [media - margen, media + margen];
}

export function evaluar(metricas: Metricas, estilo: Estilo, op: OpcionesEvaluacion = {}): Correccion[] {
  const out: Correccion[] = [];
  for (const r of REGLAS[estilo]) {
    const v = metricas[r.metrica];
    if (!Number.isFinite(v)) continue;
    const [min, max] = rangoEfectivo(r, op.modelos);
    let texto = '';
    let exceso = 0;
    if (v < min && r.bajo) { texto = r.bajo; exceso = min - v; }
    else if (v > max && r.alto) { texto = r.alto; exceso = v - max; }
    if (!texto) continue;
    if (op.strike && !r.lesion) continue;
    const ancho = Math.max(1e-6, r.max - r.min);
    texto = texto
      .replace('{d}', formatear(r.metrica, Math.abs(v)))
      .replace('{v}', formatear(r.metrica, v));
    out.push({
      metrica: r.metrica, fase: r.fase, valor: v, rango: [min, max], texto,
      peso: (r.lesion ? 100 : 0) + r.peso * (1 + exceso / ancho),
      lesion: !!r.lesion,
    });
  }
  // Si una métrica tiene aviso de lesión, quitamos su corrección técnica duplicada.
  const conLesion = new Set(out.filter((c) => c.lesion).map((c) => c.metrica));
  return out
    .filter((c) => c.lesion || !conLesion.has(c.metrica))
    .sort((a, b) => b.peso - a.peso);
}

/** Una sola prioridad cada vez: la que más afecta. */
export function prioridad(correcciones: Correccion[]): Correccion | null {
  return correcciones[0] ?? null;
}

export function estadoFases(correcciones: Correccion[]): Record<FaseId, 'bien' | 'ajustar'> {
  const e: Record<FaseId, 'bien' | 'ajustar'> = {
    pushaway: 'bien', swing: 'bien', backswing: 'bien', slide: 'bien', suelta: 'bien', follow: 'bien',
  };
  for (const c of correcciones) {
    e[c.fase] = 'ajustar';
    if (c.fase === 'backswing') e.swing = 'ajustar';
  }
  return e;
}
