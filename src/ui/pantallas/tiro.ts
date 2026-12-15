import { reevaluar } from '../../core/analisis';
import { COLOR_NIVEL, calcularPartida, nivelResultado } from '../../core/puntuacion';
import { METRICAS, conCifra, formatear, valoracion } from '../../core/reglas';
import type { Perfil, Tiro } from '../../core/types';
import { borrarTiro, guardarCambio, guardarTiro, leerCambios, leerTiro, nuevoId, tirosDePartida, todosLosTiros, db } from '../../data/db';
import { cabecera, celebrarStrike, irA, selectorBolos } from '../comun';
import { aviso, h } from '../dom';
import { medidasModelo } from '../procesar';

const CIFRAS = ['sueltaVsApoyoMs', 'alturaBackswing', 'rodillaSuelta', 'torsoSuelta'];

/** Pantalla 2: tu tiro. La corrección del último tiro, de un vistazo y en grande. */
export async function pantallaTiro(perfil: Perfil, id?: string): Promise<HTMLElement> {
  let tiro: Tiro | undefined = id ? await leerTiro(id) : (await todosLosTiros()).at(-1);
  if (!tiro) {
    return h('main', null, cabecera('Tu tiro'),
      h('div', { class: 'vacio' }, 'Aún no hay tiros. Graba el primero desde la pantalla Grabar.'),
      h('a', { class: 'boton', href: '#/grabar' }, 'Grabar un tiro'));
  }
  const t: Tiro = tiro;
  const partida = await (await db()).get('partidas', t.partidaId);
  const anteriores = (await tirosDePartida(t.partidaId)).filter((x) => x.numero < t.numero && x.bolosEnPie);
  const estadoAntes = calcularPartida(anteriores.map((x) => x.bolosEnPie!));
  const disponibles = estadoAntes.terminada ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : estadoAntes.bolosDisponibles;
  const primerTiroDelFrame = estadoAntes.terminada || disponibles.length === 10;

  const zonaPrioridad = h('div');
  const zonaCifras = h('div', { class: 'cifras', style: 'grid-template-columns:1fr 1fr' });

  function pintarAnalisis() {
    const a = t.analisis;
    if (!a) {
      zonaPrioridad.replaceChildren(h('div', { class: 'tarjeta roja' },
        h('div', { class: 'etiqueta' }, 'Sin análisis'),
        h('div', { class: 'prioridad-texto' }, 'No se vio al jugador en el vídeo. Prueba con el cuerpo entero en el encuadre y de lado.')));
      zonaCifras.replaceChildren();
      return;
    }
    const p = a.prioridad;
    zonaPrioridad.replaceChildren(
      p
        ? h('div', claseTarjeta(p.lesion),
          h('div', { class: 'etiqueta' }, p.lesion ? 'Cuidado' : 'Tu prioridad'),
          h('div', { class: 'prioridad-texto' }, p.texto),
          !p.lesion ? h('button', { class: 'enlace', style: 'padding-left:0', onclick: () => probarCambio(p.texto, p.metrica) }, 'Probar este cambio las próximas partidas') : null)
        : h('div', { class: 'tarjeta sube' },
          h('div', { class: 'etiqueta' }, 'Tu prioridad'),
          h('div', { class: 'prioridad-texto', style: 'color:var(--turquesa)' }, 'Nada que corregir en este tiro. ¡Sigue así!')),
      ...a.avisos.map((x) => h('p', { class: 'sub' }, '⚠ ', x)),
    );
    zonaCifras.replaceChildren(...CIFRAS.filter((m) => Number.isFinite(a.metricas[m])).map((m) => {
      const v = valoracion(m, a.correcciones);
      return h('div', { class: 'tarjeta cifra sube' },
        h('div', { class: 'etiqueta' }, METRICAS[m].nombre),
        conCifra(m)
          ? [h('div', { class: 'valor' }, formatear(m, a.metricas[m], true)),
            h('div', { style: `font-size:14px;font-weight:700;color:var(--${v.bien ? 'turquesa' : 'rojo'})` }, v.texto)]
          : h('div', { class: 'valor', style: `font-size:22px;line-height:1.2${v.bien ? '' : ';color:var(--rojo);text-shadow:var(--brillo-rojo)'}` }, v.texto));
    }));
  }

  /** El color de la prioridad sigue al resultado: de amarillo (casi) a rojo. */
  function claseTarjeta(lesion: boolean) {
    const nivel = nivelResultado(t.bolosEnPie);
    if (lesion || !nivel || nivel === 'perfecto') return { class: 'tarjeta roja sube' };
    return { class: 'tarjeta nivel sube', style: `--c:${COLOR_NIVEL[nivel]}` };
  }

  async function probarCambio(texto: string, metrica: string) {
    const ya = (await leerCambios()).find((c) => c.metrica === metrica && c.estado === 'en-prueba');
    if (ya) { aviso('Ya estás probando un cambio en esto.'); return; }
    await guardarCambio({ id: nuevoId(), texto, metrica, inicio: Date.now(), estado: 'en-prueba' });
    aviso('Cambio en prueba. Te preguntaré si te resulta cómodo en Evolución.');
  }

  async function alMarcar(enPie: Set<number>) {
    t.bolosEnPie = [...enPie].sort((a, b) => a - b);
    const strike = primerTiroDelFrame && t.bolosEnPie.length === 0;
    if (t.analisis) t.analisis = reevaluar(t.analisis, { perfil, strike, modelos: await medidasModelo(perfil) });
    await guardarTiro(t);
    pintarAnalisis();
    pintarMarcado();
  }

  function pintarMarcado() {
    const nivel = nivelResultado(t.bolosEnPie);
    marcado.textContent = textoMarcado();
    marcado.style.color = nivel ? COLOR_NIVEL[nivel] : '';
    marcado.style.fontWeight = nivel ? '700' : '';
  }

  const enPie = new Set<number>(t.bolosEnPie ?? []);
  const textoMarcado = () => (t.bolosEnPie === null ? 'Sin marcar'
    : t.bolosEnPie.length === 0 ? (primerTiroDelFrame ? 'Strike' : 'Spare')
      : `Quedan ${t.bolosEnPie.length}`);
  const marcado = h('span', { class: 'sub' });
  pintarMarcado();
  const selector = selectorBolos({ enPie, disponibles, alCambiar: alMarcar });

  const estrella = h('button', {
    class: `estrella${t.modelo ? ' on' : ''}`, 'aria-pressed': String(t.modelo),
    'aria-label': 'Tiro modelo', title: 'Guardar como tiro modelo',
    onclick: async () => {
      t.modelo = !t.modelo;
      estrella.classList.toggle('on', t.modelo);
      estrella.setAttribute('aria-pressed', String(t.modelo));
      await guardarTiro(t);
      aviso(t.modelo ? 'Guardado como tiro modelo ★' : 'Ya no es tiro modelo');
    },
  }, '★');

  pintarAnalisis();

  return h('main', null,
    cabecera('Tu tiro', estrella),
    h('div', { class: 'sub' }, `Partida ${partida?.numero ?? '?'} · Tiro ${t.numero} · ${perfil.bolaActual}`),
    zonaPrioridad,
    h('div', { class: 'tarjeta' },
      h('div', { class: 'fila', style: 'margin-bottom:10px' }, h('div', null, '¿Qué bolos quedaron en pie?'), h('div', { style: 'text-align:right;flex:0;white-space:nowrap' }, marcado)),
      selector,
      h('div', { class: 'fila', style: 'margin-top:12px' },
        h('button', {
          class: 'boton sec', onclick: async () => {
            enPie.clear();
            await alMarcar(enPie);
            selector.pintar();
            if (primerTiroDelFrame) {
              celebrarStrike();
              if (t.analisis && t.analisis.correcciones.filter((c) => !c.lesion).length === 0 && !t.modelo) {
                setTimeout(() => preguntarModelo(), 1700);
              }
            }
          },
        }, primerTiroDelFrame ? '¡Strike!' : 'Todos (spare)'),
      ),
    ),
    zonaCifras,
    h('div', { class: 'tarjeta', style: 'opacity:.7' },
      h('div', { class: 'etiqueta' }, 'Mapa de la pista'),
      h('div', { class: 'sub', style: 'margin-top:4px' }, 'Recorrido de la bola, velocidad, flechas y breakpoint llegan con el modo Recorrido (fase 2).')),
    h('a', { class: 'boton', href: `#/movimientos/${t.id}` }, 'Ver mis movimientos'),
    h('div', { class: 'fila' },
      h('a', { class: 'boton sec', href: '#/grabar' }, 'Siguiente tiro'),
    ),
    h('button', {
      class: 'enlace', onclick: async () => {
        if (!confirm('¿Borrar este tiro?')) return;
        await borrarTiro(t.id);
        irA('/grabar');
      },
    }, 'Borrar este tiro'),
  );

  function preguntarModelo() {
    if (confirm('Tiro limpio y strike. ¿Lo guardas como tiro modelo?')) estrella.click();
  }
}
