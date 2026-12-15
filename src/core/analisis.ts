import { detectarFases } from './fases';
import { estadoFases, evaluar, prioridad } from './reglas';
import type { Analisis, FotogramaPose, Metricas, Perfil } from './types';

export interface ContextoAnalisis {
  perfil: Perfil;
  /** Medidas de los tiros modelo con la misma bola y pista. */
  modelos: Metricas[];
  strike?: boolean;
}

/** De las poses de un clip al análisis completo con una sola prioridad. */
export function analizarPoses(frames: FotogramaPose[], ctx: ContextoAnalisis): Analisis | null {
  const r = detectarFases(frames, ctx.perfil.mano, ctx.perfil.alturaCm);
  if (!r) return null;
  return reevaluar({ fases: r.fases, metricas: r.metricas, avisos: r.avisos }, ctx);
}

/** Recalcula correcciones y prioridad (por ejemplo, al marcar los bolos). */
export function reevaluar(a: Pick<Analisis, 'fases' | 'metricas' | 'avisos'>, ctx: ContextoAnalisis): Analisis {
  const correcciones = evaluar(a.metricas, ctx.perfil.estilo, { strike: ctx.strike, modelos: ctx.modelos });
  return {
    fases: a.fases,
    metricas: a.metricas,
    avisos: a.avisos,
    correcciones,
    prioridad: prioridad(correcciones),
    estadoFases: estadoFases(correcciones),
  };
}
