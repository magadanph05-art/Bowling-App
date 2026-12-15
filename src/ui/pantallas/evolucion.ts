import { variaciones } from '../../core/consistencia';
import { mediaYDesviacion } from '../../core/geometria';
import { calcularPartida } from '../../core/puntuacion';
import type { CambioEnPrueba, Perfil } from '../../core/types';
import { conCifra, formatear } from '../../core/reglas';
import { guardarCambio, leerCambios, leerTodo } from '../../data/db';
import { cabecera } from '../comun';
import { h, numero, svg } from '../dom';

/** Pantalla 5: evolución entre visitas, lo que más varía y cambios en prueba. */
export async function pantallaEvolucion(perfil: Perfil): Promise<HTMLElement> {
  const { sesiones, partidas, tiros } = await leerTodo();
  const cambios = await leerCambios();

  // Media de puntos por visita (solo partidas con algún bolo marcado).
  const medias = sesiones.map((s) => {
    const ps = partidas.filter((p) => p.sesionId === s.id);
    const puntos = ps.map((p) => {
      const ts = tiros.filter((t) => t.partidaId === p.id && t.bolosEnPie).sort((a, b) => a.numero - b.numero);
      return ts.length ? calcularPartida(ts.map((t) => t.bolosEnPie!)).total : NaN;
    }).filter(Number.isFinite);
    return { fecha: s.fecha, media: mediaYDesviacion(puntos).media };
  }).filter((x) => Number.isFinite(x.media));

  const grafico = medias.length >= 2 ? graficoLinea(medias.map((m) => m.media)) : h('div', { class: 'sub', style: 'padding:10px 0' },
    medias.length === 1 ? `Primera visita: ${numero(medias[0].media)} puntos de media. La línea aparece con la segunda.` : 'Marca los bolos de tus tiros para ver la media de puntos por visita.');

  const recientes = tiros.filter((t) => t.analisis && t.estilo === perfil.estilo).slice(-80).map((t) => t.analisis!.metricas);
  const varia = variaciones(recientes, perfil.estilo).slice(0, 3);
  const maxRel = Math.max(...varia.map((v) => v.relativa), 1e-6);

  const modelos = tiros.filter((t) => t.modelo);

  const listaCambios = h('div', { class: 'lista' });
  function pintarCambios() {
    const visibles = cambios.filter((c) => c.estado !== 'descartado');
    listaCambios.replaceChildren(...(visibles.length ? visibles.map(filaCambio) : [h('div', { class: 'sub' }, 'Ninguno. En la pantalla del tiro puedes probar la corrección que te propone.')]));
  }
  function filaCambio(c: CambioEnPrueba) {
    // ¿Se corrige esto en menos tiros desde que empezó la prueba? Sin cifras.
    const proporcion = (ts: typeof tiros) => ts.length ? ts.filter((t) => t.analisis!.correcciones.some((x) => x.metrica === c.metrica)).length / ts.length : NaN;
    const antes = tiros.filter((t) => t.creado < c.inicio && t.analisis).slice(-30);
    const despues = tiros.filter((t) => t.creado >= c.inicio && t.analisis);
    const pa = proporcion(antes), pd = proporcion(despues);
    const datos = despues.length < 3 || !Number.isFinite(pa)
      ? 'Aún pocos tiros para saber si funciona'
      : pd < pa - 0.15 ? 'Va mejorando' : pd > pa + 0.15 ? 'Va a peor' : 'De momento, igual';
    const media = (ts: typeof tiros) => mediaYDesviacion(ts.map((t) => t.analisis!.metricas[c.metrica])).media;
    const cifras = despues.length >= 3 && antes.length && conCifra(c.metrica)
      ? ` · ${formatear(c.metrica, media(antes), true)} → ${formatear(c.metrica, media(despues), true)}` : '';
    const etiqueta: Record<string, [string, string]> = {
      'en-prueba': ['En prueba', 'etq r'], comodo: ['Cómodo', 'etq t'], incomodo: ['Incómodo', 'etq c'], adoptado: ['Adoptado', 'etq t'], descartado: ['Descartado', 'etq c'],
    };
    const [txt, cls] = etiqueta[c.estado];
    const cambiar = async (estado: CambioEnPrueba['estado']) => { c.estado = estado; await guardarCambio(c); pintarCambios(); };
    return h('div', { class: 'item' },
      h('div', { style: 'flex:1' }, h('div', null, c.texto.split(':')[0]), h('div', { class: 'sub' }, datos + cifras)),
      c.estado === 'en-prueba'
        ? h('div', { class: 'pulgares', 'aria-label': '¿Te resulta cómodo?' },
          h('button', { 'aria-label': 'Cómodo', onclick: () => cambiar('comodo') }, '👍'),
          h('button', { 'aria-label': 'Incómodo, descartar', onclick: () => cambiar('descartado') }, '👎'))
        : h('span', { class: cls }, txt));
  }
  pintarCambios();

  return h('main', null,
    cabecera('Tu evolución'),
    h('div', { class: 'tarjeta' }, h('div', { class: 'etiqueta' }, 'Media de puntos por visita'), grafico),
    h('div', { class: 'tarjeta' },
      h('div', { class: 'etiqueta', style: 'margin-bottom:10px' }, 'Qué varía más de un tiro a otro'),
      varia.length
        ? h('div', { class: 'barras' }, varia.map((v, i) => [
          h('div', { style: 'font-size:14px' }, v.nombre),
          h('div', { class: 'pista' }, h('div', { class: `relleno${i ? ' t' : ''}`, style: `width:${Math.round((v.relativa / maxRel) * 100)}%` })),
        ]))
        : h('div', { class: 'sub' }, 'Hacen falta al menos 2 tiros analizados.')),
    h('div', { class: 'tarjeta' }, h('div', { class: 'etiqueta' }, 'Tus cambios en prueba'), listaCambios),
    h('div', { class: 'sub' }, modelos.length
      ? `Tiro modelo: ${modelos.length} tiro${modelos.length > 1 ? 's' : ''} guardado${modelos.length > 1 ? 's' : ''}. Con 3 o más de la misma bola y pista, las correcciones se adaptan a tu forma de tirar.`
      : 'Aún no tienes tiros modelo. Marca con la estrella tus mejores tiros.'),
    h('div', { class: 'sub' }, `${tiros.length} tiros · ${partidas.length} partidas · ${sesiones.length} visitas`),
  );
}

function graficoLinea(vals: number[]) {
  const W = 330, H = 120, m = 20;
  const min = Math.min(...vals) - 10, max = Math.max(...vals) + 10;
  const x = (i: number) => m + (i * (W - 2 * m)) / (vals.length - 1);
  const y = (v: number) => H - 25 - ((v - min) / (max - min)) * (H - 45);
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return svg(`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Media de puntos por visita">
    <polyline points="${pts}" fill="none" stroke="#4fd1c5" stroke-width="3" style="filter:drop-shadow(0 0 5px #4fd1c5)"/>
    ${vals.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="#4fd1c5"/><text x="${x(i)}" y="${y(v) - 10}" font-size="12" fill="#f6e7c8" text-anchor="middle" font-family="Inter,sans-serif">${Math.round(v)}</text><text x="${x(i)}" y="${H - 4}" font-size="12" fill="#cdbfa6" text-anchor="middle" font-family="Inter,sans-serif">${i + 1}</text>`).join('')}
  </svg>`);
}
