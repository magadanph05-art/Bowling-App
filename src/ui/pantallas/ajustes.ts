import type { Estilo, Mano, Perfil } from '../../core/types';
import { guardarPerfil } from '../../data/db';
import { cabecera } from '../comun';
import { aviso, h } from '../dom';

export function pantallaAjustes(perfil: Perfil, alGuardar: (p: Perfil) => void): HTMLElement {
  const p = { ...perfil };
  const selector = <T extends string>(valor: T, opciones: [T, string][], cambiar: (v: T) => void) => {
    const cont = h('div', { class: 'selector' });
    const pintar = (actual: T) => cont.replaceChildren(...opciones.map(([v, t]) =>
      h('button', { class: v === actual ? 'activo' : '', 'aria-pressed': String(v === actual), onclick: () => { cambiar(v); pintar(v); } }, t)));
    pintar(valor);
    return cont;
  };
  const altura = h('input', { type: 'number', min: '120', max: '220', value: String(p.alturaCm), inputmode: 'numeric' });
  const bola = h('input', { type: 'text', value: p.bolaActual, maxlength: '40' });
  const pista = h('select', null,
    ...[['seca', 'Seca / aceite corto'], ['media', 'Aceite medio'], ['larga', 'Aceite largo']].map(([v, t]) =>
      h('option', { value: v, selected: v === p.pista }, t)));

  return h('main', null,
    cabecera('Ajustes', h('a', { class: 'chip', href: '#/grabar' }, '← Volver')),
    h('label', { class: 'campo' }, 'Estilo', selector<Estilo>(p.estilo, [['dos-manos', 'Dos manos'], ['una-mano', 'Una mano']], (v) => (p.estilo = v))),
    h('label', { class: 'campo' }, 'Mano dominante', selector<Mano>(p.mano, [['diestro', 'Diestro'], ['zurdo', 'Zurdo']], (v) => (p.mano = v))),
    h('label', { class: 'campo' }, 'Tu altura (cm), para medir en centímetros', altura),
    h('label', { class: 'campo' }, 'Bola que usas hoy', bola),
    h('label', { class: 'campo' }, 'Condición de la pista', pista),
    h('p', { class: 'sub' }, 'Los tiros modelo se guardan por bola y condición de pista.'),
    h('button', {
      class: 'boton', onclick: async () => {
        p.alturaCm = Math.min(220, Math.max(120, Number(altura.value) || 175));
        p.bolaActual = bola.value.trim() || 'Bola principal';
        p.pista = pista.value;
        await guardarPerfil(p);
        alGuardar(p);
        aviso('Ajustes guardados');
      },
    }, 'Guardar'),
  );
}
