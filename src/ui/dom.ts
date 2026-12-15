/** Mini ayudante para crear DOM sin framework. */

type Hijo = Node | string | number | null | undefined | false | Hijo[];
type Attrs = Record<string, unknown> & { class?: string; style?: string };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...hijos: Hijo[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      else if (k === 'html') el.innerHTML = String(v);
      else if (k in el && k !== 'style' && k !== 'class' && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
      else el.setAttribute(k === 'class' ? 'class' : k, v === true ? '' : String(v));
    }
  }
  agregar(el, hijos);
  return el;
}

function agregar(el: Node, hijos: Hijo[]) {
  for (const c of hijos) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) agregar(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Crea un fragmento SVG a partir de texto (los datos son nuestros, no del usuario). */
export function svg(markup: string): SVGSVGElement {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild as SVGSVGElement;
}

export function aviso(texto: string, ms = 2600) {
  const el = h('div', { class: 'toast', role: 'status' }, texto);
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('fuera'), ms);
  setTimeout(() => el.remove(), ms + 400);
}

export const numero = (x: number, dec = 0) => x.toFixed(dec).replace('.', ',');
