import { cansancio, mayorDiferencia, variaciones } from './consistencia';
import { calcularPartida } from './puntuacion';
import { METRICAS, formatear } from './reglas';
import { mediaYDesviacion } from './geometria';
import type { Metricas, Partida, Perfil, Sesion, Tiro } from './types';

export interface ResumenPartida {
  partida: Partida;
  tiros: Tiro[];
  puntos: number;
  strikes: number;
  spares: number;
  terminada: boolean;
  queCambio: string | null;
  unaCosa: string | null;
}

const conAnalisis = (ts: Tiro[]) => ts.filter((t) => t.analisis).map((t) => t.analisis!.metricas);

/** Un tiro es "strike" si tira los 10 bolos con el primer tiro del frame. */
export function strikesYFallos(tiros: Tiro[]): { strikes: Tiro[]; fallos: Tiro[] } {
  const marcados = tiros.filter((t) => t.bolosEnPie);
  let enPie = 10;
  const strikes: Tiro[] = [], fallos: Tiro[] = [];
  for (const t of marcados) {
    const primero = enPie === 10;
    const quedan = t.bolosEnPie!.length;
    if (primero && quedan === 0) strikes.push(t);
    else if (primero) fallos.push(t);
    enPie = quedan === 0 || !primero ? 10 : quedan;
  }
  return { strikes, fallos };
}

export function resumirPartida(partida: Partida, tiros: Tiro[], perfil: Perfil): ResumenPartida {
  const estado = calcularPartida(tiros.filter((t) => t.bolosEnPie).map((t) => t.bolosEnPie!));
  const { strikes, fallos } = strikesYFallos(tiros);
  const dif = mayorDiferencia(conAnalisis(strikes), conAnalisis(fallos), perfil.estilo);
  const varia = variaciones(conAnalisis(tiros), perfil.estilo)[0];
  // Lo más repetido como prioridad en la partida.
  const cuenta = new Map<string, { n: number; texto: string }>();
  for (const t of tiros) {
    const p = t.analisis?.prioridad;
    if (!p) continue;
    const c = cuenta.get(p.metrica) ?? { n: 0, texto: p.texto };
    c.n++;
    cuenta.set(p.metrica, c);
  }
  const masRepetida = [...cuenta.values()].sort((a, b) => b.n - a.n)[0];
  let unaCosa: string | null = null;
  if (dif) unaCosa = `Trabaja ${METRICAS[dif.metrica].nombre.toLowerCase()}: es lo que separa tus strikes de tus fallos.`;
  else if (masRepetida) unaCosa = masRepetida.texto;
  else if (varia) unaCosa = `Busca repetir ${varia.nombre.toLowerCase()}: es la medida que más varía.`;
  return {
    partida, tiros,
    puntos: estado.total, strikes: estado.strikes, spares: estado.spares, terminada: estado.terminada,
    queCambio: dif?.texto ?? null,
    unaCosa,
  };
}

function lineaMedidas(ms: Metricas[]): string[] {
  return Object.keys(METRICAS).map((m) => {
    const { media, desv } = mediaYDesviacion(ms.map((x) => x[m]));
    if (!Number.isFinite(media)) return '';
    return `- ${METRICAS[m].nombre}: media ${formatear(m, media, true)} (variación ±${formatear(m, desv)})`;
  }).filter(Boolean);
}

/**
 * Informe en texto para pegar en el chat de Claude (opción gratis), o para
 * enviar a la API más adelante. No incluye vídeo: solo números.
 */
export function informeSesion(sesion: Sesion, resumenes: ResumenPartida[], perfil: Perfil): string {
  const todos = resumenes.flatMap((r) => r.tiros);
  const ms = conAnalisis(todos);
  const fecha = new Date(sesion.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const l: string[] = [];
  l.push(`# Informe de bolos (Strike Coach) · ${fecha}`);
  l.push('');
  l.push(`Jugador: ${perfil.estilo === 'dos-manos' ? 'a dos manos' : 'a una mano'}, ${perfil.mano}. Bola: ${sesion.bola}. Pista: aceite ${sesion.pista}.`);
  l.push('');
  l.push('## Partidas');
  for (const r of resumenes) {
    l.push(`- Partida ${r.partida.numero}: ${r.puntos} puntos${r.terminada ? '' : ' (sin terminar)'}, ${r.strikes} strikes, ${r.spares} spares, ${r.tiros.length} tiros grabados.`);
    if (r.queCambio) l.push(`  - Strikes frente a fallos: ${r.queCambio}`);
  }
  l.push('');
  l.push('## Medidas de la técnica (toda la sesión)');
  l.push(...lineaMedidas(ms));
  const varia = variaciones(ms, perfil.estilo).slice(0, 3);
  if (varia.length) {
    l.push('');
    l.push(`Lo que más varía de un tiro a otro: ${varia.map((v) => v.nombre.toLowerCase()).join(', ')}.`);
  }
  const fatiga = cansancio(ms, perfil.estilo);
  if (fatiga) l.push(`Cansancio: ${fatiga.texto}`);
  const { strikes, fallos } = strikesYFallos(todos);
  const dif = mayorDiferencia(conAnalisis(strikes), conAnalisis(fallos), perfil.estilo);
  if (dif) l.push(`Strikes frente a fallos (sesión): ${dif.texto}`);
  l.push('');
  l.push('## Correcciones propuestas por las reglas');
  const cuenta = new Map<string, number>();
  for (const t of todos) for (const c of t.analisis?.correcciones ?? []) cuenta.set(c.texto.replace(/[\d,]+ ?(ms|cm|°)/g, '…'), (cuenta.get(c.texto.replace(/[\d,]+ ?(ms|cm|°)/g, '…')) ?? 0) + 1);
  for (const [texto, n] of [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, 5)) l.push(`- (${n} tiros) ${texto}`);
  l.push('');
  l.push('Como entrenador de bolos, respetando mi estilo: ¿por qué crees que pasa esto y cuál es la UNA cosa que debería trabajar la próxima vez? Sugiere 1 o 2 ejercicios.');
  return l.join('\n');
}
