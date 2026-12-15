import { informeSesion, resumirPartida } from '../../core/informe';
import { COLOR_NIVEL, calcularPartida, nivelResultado } from '../../core/puntuacion';
import type { Perfil } from '../../core/types';
import { cerrarPartida, nuevaPartida, partidaActual, partidasDeSesion, sesionActual, tirosDePartida } from '../../data/db';
import { cabecera, irA } from '../comun';
import { aviso, h } from '../dom';

/** Punto de color con el resultado del tiro (gris si no se marcaron los bolos). */
function puntito(bolos: number[] | null) {
  const nivel = nivelResultado(bolos);
  return h('span', { class: 'puntito', style: `--c:${nivel ? COLOR_NIVEL[nivel] : 'rgba(246,231,200,.25)'}`, 'aria-hidden': 'true' });
}

/** Pantalla 4: resumen de partida e informe de la sesión. */
export async function pantallaPartida(perfil: Perfil): Promise<HTMLElement> {
  const sesion = await sesionActual(perfil);
  const partida = await partidaActual(perfil);
  const partidas = await partidasDeSesion(sesion.id);
  const tiros = await tirosDePartida(partida.id);
  const resumen = resumirPartida(partida, tiros, perfil);
  const estado = calcularPartida(tiros.filter((t) => t.bolosEnPie).map((t) => t.bolosEnPie!));

  const marcador = h('div', { class: 'marcador', 'aria-label': 'Marcador' },
    Array.from({ length: 10 }, (_, i) => {
      const f = estado.frames[i];
      return h('div', { class: 'frame' },
        h('div', { class: 'n' }, i + 1),
        h('div', { class: 'm' }, f ? f.marcas.join(' ') : ''),
        h('div', { class: 'a' }, f?.acumulado ?? ''));
    }));

  async function copiarInforme() {
    const resumenes = await Promise.all(partidas.map(async (p) => resumirPartida(p, await tirosDePartida(p.id), perfil)));
    const texto = informeSesion(sesion, resumenes, perfil);
    try {
      await navigator.clipboard.writeText(texto);
      aviso('Informe copiado. Pégalo en el chat de Claude.');
    } catch {
      const area = h('textarea', { style: 'width:100%;height:260px', readonly: true }, texto);
      document.querySelector('main')?.appendChild(area);
      area.select();
      aviso('Copia el texto del informe de abajo.');
    }
  }

  const sinTiros = tiros.length === 0;
  return h('main', null,
    cabecera(`Partida ${partida.numero}`, h('span', { class: 'sub' }, `${partidas.length} en esta sesión`)),
    h('div', { class: 'cifras' },
      h('div', { class: 'tarjeta cifra' }, h('div', { class: 'etiqueta' }, 'Puntos'), h('div', { class: 'valor sube' }, resumen.puntos)),
      h('div', { class: 'tarjeta cifra' }, h('div', { class: 'etiqueta' }, 'Strikes'), h('div', { class: 'valor sube' }, resumen.strikes)),
      h('div', { class: 'tarjeta cifra' }, h('div', { class: 'etiqueta' }, 'Spares'), h('div', { class: 'valor sube' }, resumen.spares)),
    ),
    marcador,
    sinTiros
      ? h('div', { class: 'vacio' }, 'Aún no hay tiros en esta partida.')
      : [
        h('div', { class: 'tarjeta' },
          h('div', { class: 'etiqueta' }, 'Qué cambió entre strikes y fallos'),
          h('div', { style: 'margin-top:6px;line-height:1.45' }, resumen.queCambio ?? 'Hacen falta al menos 2 strikes y 2 fallos con los bolos marcados para compararlos.')),
        resumen.unaCosa
          ? h('div', { class: 'tarjeta roja' }, h('div', { class: 'etiqueta' }, 'Una cosa para la próxima partida'), h('div', { class: 'prioridad-texto' }, resumen.unaCosa))
          : null,
        h('div', { class: 'tarjeta' },
          h('div', { class: 'etiqueta' }, 'Tiros de la partida'),
          h('div', { class: 'lista' }, tiros.map((t) => h('a', { class: 'item', href: `#/tiro/${t.id}`, style: 'color:inherit;text-decoration:none' },
            h('span', null, puntito(t.bolosEnPie), `${t.modelo ? '★ ' : ''}Tiro ${t.numero}`),
            h('span', { class: 'sub', style: 'flex:1;text-align:right' }, t.analisis?.prioridad ? t.analisis.prioridad.texto.split(':')[0] : t.analisis ? 'Bien' : 'Sin análisis'))))),
      ],
    h('button', { class: 'boton sec', onclick: copiarInforme }, 'Copiar informe'),
    h('button', {
      class: 'boton', disabled: sinTiros, onclick: async () => {
        await cerrarPartida(partida);
        await nuevaPartida(sesion.id, partidas.length + 1);
        aviso(`Partida ${partida.numero} cerrada. ¡A por la ${partidas.length + 1}!`);
        irA('/grabar');
      },
    }, 'Cerrar partida y empezar otra'),
  );
}
