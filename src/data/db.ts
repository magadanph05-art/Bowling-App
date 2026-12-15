import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CambioEnPrueba, Partida, Perfil, Sesion, Tiro } from '../core/types';

interface Esquema extends DBSchema {
  ajustes: { key: string; value: unknown };
  sesiones: { key: string; value: Sesion };
  partidas: { key: string; value: Partida; indexes: { porSesion: string } };
  tiros: { key: string; value: Tiro; indexes: { porPartida: string; porFecha: number } };
  videos: { key: string; value: Blob };
  cambios: { key: string; value: CambioEnPrueba };
}

let dbp: Promise<IDBPDatabase<Esquema>> | null = null;

export function db(): Promise<IDBPDatabase<Esquema>> {
  dbp ??= openDB<Esquema>('strike-coach', 1, {
    upgrade(d) {
      d.createObjectStore('ajustes');
      d.createObjectStore('sesiones', { keyPath: 'id' });
      d.createObjectStore('partidas', { keyPath: 'id' }).createIndex('porSesion', 'sesionId');
      const t = d.createObjectStore('tiros', { keyPath: 'id' });
      t.createIndex('porPartida', 'partidaId');
      t.createIndex('porFecha', 'creado');
      d.createObjectStore('videos');
      d.createObjectStore('cambios', { keyPath: 'id' });
    },
  });
  return dbp;
}

export const nuevoId = () => crypto.randomUUID();

export const PERFIL_INICIAL: Perfil = {
  estilo: 'dos-manos',
  mano: 'diestro',
  alturaCm: 175,
  bolaActual: 'Bola principal',
  pista: 'media',
};

export async function leerPerfil(): Promise<Perfil> {
  const p = (await (await db()).get('ajustes', 'perfil')) as Perfil | undefined;
  return { ...PERFIL_INICIAL, ...p };
}
export async function guardarPerfil(p: Perfil) {
  await (await db()).put('ajustes', p, 'perfil');
}

/** Sesión del día: se reutiliza si es de las últimas 6 horas. */
export async function sesionActual(perfil: Perfil): Promise<Sesion> {
  const d = await db();
  const todas = await d.getAll('sesiones');
  const ultima = todas.sort((a, b) => b.fecha - a.fecha)[0];
  if (ultima && Date.now() - ultima.fecha < 6 * 3600 * 1000) return ultima;
  const s: Sesion = { id: nuevoId(), fecha: Date.now(), bola: perfil.bolaActual, pista: perfil.pista };
  await d.put('sesiones', s);
  return s;
}

export async function partidasDeSesion(sesionId: string): Promise<Partida[]> {
  const ps = await (await db()).getAllFromIndex('partidas', 'porSesion', sesionId);
  return ps.sort((a, b) => a.numero - b.numero);
}

/** Partida abierta de la sesión actual, o una nueva. */
export async function partidaActual(perfil: Perfil): Promise<Partida> {
  const s = await sesionActual(perfil);
  const ps = await partidasDeSesion(s.id);
  const abierta = ps.find((p) => !p.cerrada);
  if (abierta) return abierta;
  return nuevaPartida(s.id, ps.length + 1);
}

export async function nuevaPartida(sesionId: string, numero: number): Promise<Partida> {
  const p: Partida = { id: nuevoId(), sesionId, numero, inicio: Date.now(), cerrada: false };
  await (await db()).put('partidas', p);
  return p;
}

export async function cerrarPartida(p: Partida) {
  const d = await db();
  await d.put('partidas', { ...p, cerrada: true });
  await podarVideos(p.id);
}

export async function tirosDePartida(partidaId: string): Promise<Tiro[]> {
  const ts = await (await db()).getAllFromIndex('tiros', 'porPartida', partidaId);
  return ts.sort((a, b) => a.numero - b.numero);
}

export async function todosLosTiros(): Promise<Tiro[]> {
  return (await db()).getAllFromIndex('tiros', 'porFecha');
}

export async function guardarTiro(t: Tiro, video?: Blob) {
  const d = await db();
  await d.put('tiros', t);
  if (video) await d.put('videos', video, t.id);
}

export async function leerTiro(id: string) {
  return (await db()).get('tiros', id);
}
export async function leerVideo(id: string) {
  return (await db()).get('videos', id);
}

export async function borrarTiro(id: string) {
  const d = await db();
  await d.delete('tiros', id);
  await d.delete('videos', id);
}

/**
 * Al cerrar una partida solo se guardan los vídeos completos del mejor y del
 * peor tiro (y de los tiros modelo). Del resto quedan las poses y las medidas.
 */
export async function podarVideos(partidaId: string) {
  const tiros = (await tirosDePartida(partidaId)).filter((t) => t.analisis);
  if (tiros.length <= 2) return;
  const puntos = (t: Tiro) => (t.analisis!.prioridad ? t.analisis!.prioridad.peso : 0);
  const orden = [...tiros].sort((a, b) => puntos(a) - puntos(b));
  const guardar = new Set([orden[0].id, orden[orden.length - 1].id, ...tiros.filter((t) => t.modelo).map((t) => t.id)]);
  const d = await db();
  for (const t of tiros) if (!guardar.has(t.id)) await d.delete('videos', t.id);
}

export async function leerCambios(): Promise<CambioEnPrueba[]> {
  return (await (await db()).getAll('cambios')).sort((a, b) => b.inicio - a.inicio);
}
export async function guardarCambio(c: CambioEnPrueba) {
  await (await db()).put('cambios', c);
}

export async function leerTodo() {
  const d = await db();
  return {
    sesiones: (await d.getAll('sesiones')).sort((a, b) => a.fecha - b.fecha),
    partidas: await d.getAll('partidas'),
    tiros: await todosLosTiros(),
  };
}
