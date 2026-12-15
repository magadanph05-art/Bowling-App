import { mediaYDesviacion } from './geometria';
import { METRICAS, REGLAS, conCifra, formatear } from './reglas';
import type { Estilo, Metricas } from './types';

/** Ancho de referencia de cada medida, para comparar medidas de distinta unidad. */
export function anchoReferencia(metrica: string, estilo: Estilo): number {
  const r = REGLAS[estilo].find((x) => x.metrica === metrica && !x.lesion);
  if (r) return Math.max(1, r.max - r.min);
  const fijos: Record<string, number> = { ritmoMs: 400, sueltaVsPieCm: 20, codoTope: 60 };
  return fijos[metrica] ?? 1;
}

export interface Variacion {
  metrica: string;
  nombre: string;
  desv: number;
  /** Desviación relativa al ancho de referencia (0 = idéntico siempre). */
  relativa: number;
}

/** Qué medida varía más de un tiro a otro (de más a menos). */
export function variaciones(tiros: Metricas[], estilo: Estilo): Variacion[] {
  if (tiros.length < 2) return [];
  const claves = Object.keys(METRICAS);
  return claves
    .map((m) => {
      const { desv } = mediaYDesviacion(tiros.map((t) => t[m]));
      return { metrica: m, nombre: METRICAS[m].nombre, desv, relativa: desv / anchoReferencia(m, estilo) };
    })
    .filter((v) => Number.isFinite(v.relativa))
    .sort((a, b) => b.relativa - a.relativa);
}

/** Cómo decir en palabras que una medida es menor o mayor. */
const COMPARATIVO: Record<string, [string, string]> = {
  sueltaVsApoyoMs: ['sueltas la bola antes', 'sueltas la bola más tarde'],
  sueltaVsPieCm: ['sueltas la bola más atrás', 'sueltas la bola más adelantada'],
  alturaBackswing: ['el backswing es más bajo', 'el backswing es más alto'],
  codoTope: ['doblas más el codo', 'llevas el brazo más recto'],
  rodillaSuelta: ['flexionas más la rodilla de apoyo', 'flexionas menos la rodilla de apoyo'],
  torsoSuelta: ['te inclinas menos', 'te inclinas más'],
  cabezaSlideCm: ['la cabeza está más quieta', 'la cabeza se mueve más'],
  followAltura: ['terminas con el brazo más bajo', 'terminas con el brazo más alto'],
  ritmoMs: ['el approach es más rápido', 'el approach es más lento'],
};

export function comparar(metrica: string, mayor: boolean): string {
  const c = COMPARATIVO[metrica] ?? ['es menor', 'es mayor'];
  return c[mayor ? 1 : 0];
}

export interface Diferencia {
  metrica: string;
  mediaA: number;
  mediaB: number;
  relativa: number;
  texto: string;
}

/**
 * Compara dos grupos de tiros (por ejemplo, strikes frente a fallos) y devuelve
 * la medida en la que más se diferencian.
 */
export function mayorDiferencia(a: Metricas[], b: Metricas[], estilo: Estilo, nombreA = 'los strikes', nombreB = 'los fallos'): Diferencia | null {
  if (a.length < 2 || b.length < 2) return null;
  let mejor: Diferencia | null = null;
  for (const m of Object.keys(METRICAS)) {
    const ma = mediaYDesviacion(a.map((t) => t[m])).media;
    const mb = mediaYDesviacion(b.map((t) => t[m])).media;
    if (!Number.isFinite(ma) || !Number.isFinite(mb)) continue;
    const relativa = Math.abs(ma - mb) / anchoReferencia(m, estilo);
    if (!mejor || relativa > mejor.relativa) {
      mejor = {
        metrica: m, mediaA: ma, mediaB: mb, relativa,
        texto: `En ${nombreB} ${comparar(m, mb > ma)} que en ${nombreA}`
          + (conCifra(m) ? ` (${formatear(m, mb, true)} frente a ${formatear(m, ma, true)}).` : '.'),
      };
    }
  }
  return mejor && mejor.relativa > 0.05 ? mejor : null;
}

/**
 * Cansancio: compara la primera y la última parte de la sesión en la medida
 * que más cambia.
 */
export function cansancio(tirosEnOrden: Metricas[], estilo: Estilo): Diferencia | null {
  if (tirosEnOrden.length < 12) return null;
  const tercio = Math.floor(tirosEnOrden.length / 3);
  return mayorDiferencia(tirosEnOrden.slice(0, tercio), tirosEnOrden.slice(-tercio), estilo, 'la primera parte de la sesión', 'la última parte');
}
