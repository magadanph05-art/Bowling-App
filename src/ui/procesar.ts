import { analizarPoses } from '../core/analisis';
import type { Metricas, Perfil, Tiro } from '../core/types';
import { guardarTiro, nuevoId, partidaActual, tirosDePartida, todosLosTiros } from '../data/db';
import { analizarVideo } from '../pose/analizador';
import { capaProgreso, irA } from './comun';
import { aviso } from './dom';

/** Medidas de los tiros modelo con la misma bola y pista. */
export async function medidasModelo(perfil: Perfil): Promise<Metricas[]> {
  return (await todosLosTiros())
    .filter((t) => t.modelo && t.analisis && t.bola === perfil.bolaActual && t.pista === perfil.pista && t.estilo === perfil.estilo)
    .map((t) => t.analisis!.metricas);
}

/** Del clip grabado (o importado) al tiro guardado y analizado. */
export async function procesarClip(blob: Blob, perfil: Perfil) {
  const capa = capaProgreso('Analizando tu tiro…');
  try {
    const partida = await partidaActual(perfil);
    const previos = await tirosDePartida(partida.id);
    capa.texto('Cargando el detector del cuerpo…');
    const pose = await analizarVideo(blob, (p) => { capa.texto('Analizando tu tiro…'); capa.progreso(p); });
    const analisis = analizarPoses(pose.frames, { perfil, modelos: await medidasModelo(perfil) });
    const tiro: Tiro = {
      id: nuevoId(),
      partidaId: partida.id,
      numero: (previos.at(-1)?.numero ?? 0) + 1,
      creado: Date.now(),
      modo: 'tecnica',
      bolosEnPie: null,
      pose: pose.frames,
      analisis,
      modelo: false,
      bola: perfil.bolaActual,
      pista: perfil.pista,
      estilo: perfil.estilo,
    };
    await guardarTiro(tiro, blob);
    capa.cerrar();
    if (!analisis) aviso('No se encontró a nadie tirando en el vídeo. Revisa el encuadre.', 4000);
    irA(`/tiro/${tiro.id}`);
  } catch (e) {
    capa.cerrar();
    console.error(e);
    aviso(`No se pudo analizar el vídeo: ${(e as Error).message}`, 5000);
  }
}
