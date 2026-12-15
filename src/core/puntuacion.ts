/**
 * Puntuación de una partida de bolos (10 frames) a partir de los bolos que
 * quedan en pie tras cada tiro.
 */

export interface FrameCalculado {
  tiros: number[]; // bolos derribados en cada tiro del frame
  marcas: string[]; // "X", "/", "-", "7"…
  acumulado: number | null; // null si aún no se puede calcular
  completo: boolean;
}

export interface EstadoPartida {
  frames: FrameCalculado[];
  total: number;
  frameActual: number; // 1–10, 11 si terminó
  tiroEnFrame: number; // 1–3
  terminada: boolean;
  /** Bolos que deberían estar en pie antes del siguiente tiro. */
  bolosDisponibles: number[];
  strikes: number;
  spares: number;
}

const TODOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * Convierte la lista de "bolos en pie tras cada tiro" en el estado de la partida.
 */
export function calcularPartida(bolosEnPieTrasTiro: number[][]): EstadoPartida {
  const frames: { tiros: number[] }[] = [];
  let frame = 0;
  let enPie = [...TODOS];
  let terminada = false;

  for (const despues of bolosEnPieTrasTiro) {
    if (terminada) break;
    if (!frames[frame]) frames[frame] = { tiros: [] };
    const f = frames[frame];
    const quedan = despues.filter((b) => enPie.includes(b));
    f.tiros.push(enPie.length - quedan.length);
    enPie = quedan;

    if (frame < 9) {
      if (enPie.length === 0 || f.tiros.length === 2) { frame++; enPie = [...TODOS]; }
    } else {
      const [a, b] = f.tiros;
      if (f.tiros.length === 1) { if (enPie.length === 0) enPie = [...TODOS]; }
      else if (f.tiros.length === 2) {
        if (a === 10 || a + b === 10) { if (enPie.length === 0) enPie = [...TODOS]; }
        else terminada = true;
      } else terminada = true;
    }
  }

  const todos = frames.flatMap((f) => f.tiros);
  const calculados: FrameCalculado[] = [];
  let total = 0;
  let idx = 0;
  let strikes = 0, spares = 0;
  for (let i = 0; i < frames.length; i++) {
    const t = frames[i].tiros;
    let valor: number | null = null;
    if (i < 9) {
      if (t[0] === 10) {
        const extra = todos.slice(idx + 1, idx + 3);
        valor = extra.length === 2 ? 10 + extra[0] + extra[1] : null;
        idx += 1;
      } else if (t.length === 2) {
        if (t[0] + t[1] === 10) {
          const extra = todos[idx + 2];
          valor = extra !== undefined ? 10 + extra : null;
        } else valor = t[0] + t[1];
        idx += 2;
      } else idx += t.length;
    } else {
      valor = terminada ? t.reduce((a, b) => a + b, 0) : null;
    }
    const completo = valor !== null;
    if (completo && calculados.every((c) => c.acumulado !== null)) total += valor!;
    calculados.push({
      tiros: t,
      marcas: marcas(t, i === 9),
      acumulado: completo && calculados.every((c) => c.acumulado !== null) ? total : null,
      completo,
    });
  }

  for (const c of calculados) for (const mk of c.marcas) { if (mk === 'X') strikes++; if (mk === '/') spares++; }
  const actual = frames[frame];
  return {
    frames: calculados,
    total,
    frameActual: terminada ? 11 : frame + 1,
    tiroEnFrame: terminada ? 0 : (actual?.tiros.length ?? 0) + 1,
    terminada,
    bolosDisponibles: terminada ? [] : enPie,
    strikes,
    spares,
  };
}

function marcas(t: number[], _ultimo: boolean): string[] {
  const m: string[] = [];
  let enPie = 10;
  for (const x of t) {
    if (enPie === 10) {
      if (x === 10) m.push('X');
      else { m.push(x === 0 ? '-' : String(x)); enPie -= x; continue; }
    } else if (x === enPie) m.push('/');
    else m.push(x === 0 ? '-' : String(x));
    enPie = 10;
  }
  return m;
}

export function esStrike(bolosAntes: number[], bolosDespues: number[]): boolean {
  return bolosAntes.length === 10 && bolosDespues.length === 0;
}

/** Nivel del resultado de un tiro, para colorearlo de turquesa a rojo. */
export type Nivel = 'perfecto' | 'casi' | 'medio' | 'malo';

export function nivelResultado(bolosEnPie: number[] | null): Nivel | null {
  if (bolosEnPie === null) return null;
  const n = bolosEnPie.length;
  return n === 0 ? 'perfecto' : n <= 2 ? 'casi' : n <= 5 ? 'medio' : 'malo';
}

/** Color (variable CSS) de cada nivel. */
export const COLOR_NIVEL: Record<Nivel, string> = {
  perfecto: 'var(--turquesa)',
  casi: 'var(--amarillo)',
  medio: 'var(--naranja)',
  malo: 'var(--rojo)',
};
