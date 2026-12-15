import { describe, expect, it } from 'vitest';
import { angulo, inclinacionDesdeAbajo, suavizar } from '../src/core/geometria';
import { detectarFases } from '../src/core/fases';
import { estadoFases, evaluar, prioridad, rangoEfectivo, REGLAS } from '../src/core/reglas';
import { calcularPartida } from '../src/core/puntuacion';
import { mayorDiferencia, variaciones } from '../src/core/consistencia';
import { tiroSintetico } from './sintetico';

const pt = (x: number, y: number) => ({ x, y, v: 1 });

describe('geometría', () => {
  it('calcula ángulos en el vértice', () => {
    expect(angulo(pt(0, 0), pt(1, 0), pt(1, 1))).toBeCloseTo(90);
    expect(angulo(pt(0, 0), pt(1, 0), pt(2, 0))).toBeCloseTo(180);
  });
  it('inclinación respecto a la vertical (y hacia abajo)', () => {
    expect(inclinacionDesdeAbajo(pt(0, 0), pt(0, 1))).toBeCloseTo(0);
    expect(inclinacionDesdeAbajo(pt(0, 0), pt(1, 0))).toBeCloseTo(90);
    expect(inclinacionDesdeAbajo(pt(0, 0), pt(0, -1))).toBeCloseTo(180);
  });
  it('suavizar conserva el número de fotogramas', () => {
    const f = tiroSintetico();
    expect(suavizar(f)).toHaveLength(f.length);
  });
});

describe('fases del tiro', () => {
  it('encuentra el orden de las fases y el momento de la suelta', () => {
    const r = detectarFases(tiroSintetico(), 'diestro', 175)!;
    expect(r).not.toBeNull();
    const f = r.fases;
    expect(f.inicio).toBeLessThan(f.pushawayFin);
    expect(f.pushawayFin).toBeLessThan(f.backswingTope);
    expect(f.backswingTope).toBeLessThan(f.suelta);
    expect(f.backswingTope).toBeGreaterThan(1150);
    expect(f.backswingTope).toBeLessThan(1350);
    expect(f.suelta).toBeGreaterThan(1630);
    expect(f.suelta).toBeLessThan(1770);
    expect(f.pieApoyo).toBeGreaterThan(1550);
    expect(f.pieApoyo).toBeLessThan(1700);
    expect(r.metricas.alturaBackswing).toBeGreaterThan(140);
    expect(r.metricas.followAltura).toBeGreaterThan(140);
  });

  it('detecta una suelta tardía respecto al pie de apoyo', () => {
    const pronto = detectarFases(tiroSintetico({ sueltaMs: 1650 }), 'diestro', 175)!;
    const tarde = detectarFases(tiroSintetico({ sueltaMs: 1850 }), 'diestro', 175)!;
    expect(tarde.metricas.sueltaVsApoyoMs).toBeGreaterThan(pronto.metricas.sueltaVsApoyoMs + 100);
  });

  it('devuelve null con muy pocos fotogramas', () => {
    expect(detectarFases(tiroSintetico().slice(0, 5), 'diestro', 175)).toBeNull();
  });
});

describe('reglas', () => {
  const base = { alturaBackswing: 120, rodillaSuelta: 120, torsoSuelta: 45, sueltaVsApoyoMs: 30, cabezaSlideCm: 3, followAltura: 120 };

  it('no corrige nada si todo está en rango', () => {
    expect(evaluar(base, 'dos-manos')).toEqual([]);
  });

  it('una sola prioridad: la de más peso', () => {
    const c = evaluar({ ...base, sueltaVsApoyoMs: 200, followAltura: 60 }, 'dos-manos');
    expect(c.length).toBe(2);
    expect(prioridad(c)!.metrica).toBe('sueltaVsApoyoMs');
    expect(prioridad(c)!.texto).toMatch(/^Suelta la bola bastante antes/);
    // Los milisegundos no se dan como cifra.
    expect(prioridad(c)!.texto).not.toMatch(/ms/);
    expect(estadoFases(c).suelta).toBe('ajustar');
    expect(estadoFases(c).pushaway).toBe('bien');
  });

  it('da cifras útiles, como los centímetros de la cabeza', () => {
    const c = evaluar({ ...base, cabezaSlideCm: 12 }, 'dos-manos');
    expect(c[0].texto).toContain('unos 12 cm');
  });

  it('en un strike solo avisa de lesiones', () => {
    expect(evaluar({ ...base, sueltaVsApoyoMs: 200 }, 'dos-manos', { strike: true })).toEqual([]);
    const c = evaluar({ ...base, rodillaSuelta: 175 }, 'dos-manos', { strike: true });
    expect(c).toHaveLength(1);
    expect(c[0].lesion).toBe(true);
  });

  it('con 3 tiros modelo adapta el rango al jugador', () => {
    const regla = REGLAS['dos-manos'].find((r) => r.metrica === 'torsoSuelta')!;
    const r = rangoEfectivo(regla, [{ torsoSuelta: 20 }, { torsoSuelta: 22 }, { torsoSuelta: 24 }]);
    expect(r[0]).toBeLessThan(20);
    expect(r[1]).toBeLessThan(30);
    expect(evaluar({ ...base, torsoSuelta: 22 }, 'dos-manos', { modelos: [{ torsoSuelta: 20 }, { torsoSuelta: 22 }, { torsoSuelta: 24 }] })).toEqual([]);
  });
});

describe('puntuación', () => {
  const tiro = (enPie: number[]) => enPie;
  const todos = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  it('partida perfecta = 300', () => {
    const r = calcularPartida(Array.from({ length: 12 }, () => tiro([])));
    expect(r.total).toBe(300);
    expect(r.terminada).toBe(true);
    expect(r.strikes).toBe(12);
  });

  it('todo spares de 9 y 1 = 190', () => {
    const tiros: number[][] = [];
    for (let i = 0; i < 10; i++) { tiros.push([7]); tiros.push([]); }
    tiros.push([7]);
    const r = calcularPartida(tiros);
    expect(r.total).toBe(190);
    expect(r.spares).toBe(10);
    expect(r.frames[0].marcas).toEqual(['9', '/']);
  });

  it('partida a medias con strike pendiente', () => {
    const r = calcularPartida([[], [7, 10], [10]]);
    expect(r.frames[0].acumulado).toBe(19);
    expect(r.frames[1].acumulado).toBe(28);
    expect(r.frameActual).toBe(3);
    expect(r.bolosDisponibles).toEqual(todos);
  });

  it('sabe qué bolos quedan para el segundo tiro', () => {
    const r = calcularPartida([[7, 10]]);
    expect(r.tiroEnFrame).toBe(2);
    expect(r.bolosDisponibles).toEqual([7, 10]);
  });
});

describe('consistencia', () => {
  it('encuentra la medida que más varía', () => {
    const tiros = [
      { sueltaVsApoyoMs: 0, torsoSuelta: 40 },
      { sueltaVsApoyoMs: 120, torsoSuelta: 41 },
      { sueltaVsApoyoMs: 60, torsoSuelta: 40 },
    ];
    expect(variaciones(tiros, 'dos-manos')[0].metrica).toBe('sueltaVsApoyoMs');
  });
  it('compara strikes frente a fallos', () => {
    const strikes = [{ sueltaVsApoyoMs: 10 }, { sueltaVsApoyoMs: 20 }];
    const fallos = [{ sueltaVsApoyoMs: 110 }, { sueltaVsApoyoMs: 130 }];
    const d = mayorDiferencia(strikes, fallos, 'dos-manos')!;
    expect(d.metrica).toBe('sueltaVsApoyoMs');
    expect(d.texto).toBe('En los fallos sueltas la bola más tarde que en los strikes.');
  });
});

describe('nivel del resultado', () => {
  it('va de turquesa (todos) a rojo (6 o más en pie)', async () => {
    const { nivelResultado } = await import('../src/core/puntuacion');
    expect(nivelResultado(null)).toBeNull();
    expect(nivelResultado([])).toBe('perfecto');
    expect(nivelResultado([7, 10])).toBe('casi');
    expect(nivelResultado([1, 2, 4])).toBe('medio');
    expect(nivelResultado([4, 5, 6, 7, 8, 9, 10])).toBe('malo');
  });
});
