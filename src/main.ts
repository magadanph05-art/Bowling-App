import '@fontsource/pacifico/400.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './ui/estilos.css';
import type { Perfil } from './core/types';
import { db, leerPerfil } from './data/db';
import { h } from './ui/dom';
import { pantallaAjustes } from './ui/pantallas/ajustes';
import { pantallaEvolucion } from './ui/pantallas/evolucion';
import { pantallaGrabar } from './ui/pantallas/grabar';
import { pantallaMovimientos } from './ui/pantallas/movimientos';
import { pantallaPartida } from './ui/pantallas/partida';
import { pantallaTiro } from './ui/pantallas/tiro';

const app = document.getElementById('app')!;
const contenedor = h('div', { style: 'flex:1;display:flex;flex-direction:column;min-height:0' });
const pestanas: [string, string][] = [['grabar', 'Grabar'], ['tiro', 'Último tiro'], ['partida', 'Partida'], ['evolucion', 'Evolución']];
const barra = h('nav', { class: 'barra', 'aria-label': 'Secciones' });
app.append(contenedor, barra);

let perfil: Perfil;
let salirActual: (() => void) | null = null;
let turno = 0;

function pintarBarra(seccion: string) {
  const activa = seccion === 'movimientos' ? 'tiro' : seccion;
  barra.replaceChildren(...pestanas.map(([id, texto]) =>
    h('a', { href: `#/${id}`, class: activa === id ? 'activo' : '', 'aria-current': activa === id ? 'page' : undefined }, texto)));
}

async function navegar() {
  const mio = ++turno;
  const [, seccion = 'grabar', param] = location.hash.replace(/^#/, '').split('/');
  salirActual?.();
  salirActual = null;
  pintarBarra(seccion);
  let el: HTMLElement;
  try {
    switch (seccion) {
      case 'tiro': el = await pantallaTiro(perfil, param); break;
      case 'movimientos': { const r = await pantallaMovimientos(perfil, param); el = r.el; salirActual = r.salir; break; }
      case 'partida': el = await pantallaPartida(perfil); break;
      case 'evolucion': el = await pantallaEvolucion(perfil); break;
      case 'ajustes': el = pantallaAjustes(perfil, (p) => { perfil = p; location.hash = '/grabar'; }); break;
      default: { const r = await pantallaGrabar(perfil); el = r.el; salirActual = r.salir; }
    }
  } catch (e) {
    console.error(e);
    el = h('main', null, h('div', { class: 'vacio' }, `Algo falló: ${(e as Error).message}`));
  }
  // Si el usuario cambió de pantalla mientras cargaba, descartamos esta.
  if (mio !== turno) { if (salirActual && seccion !== location.hash.split('/')[1]) salirActual(); return; }
  contenedor.replaceChildren(el);
}

(async () => {
  perfil = await leerPerfil();
  const primeraVez = !(await (await db()).get('ajustes', 'perfil'));
  if (primeraVez) location.hash = '/ajustes';
  addEventListener('hashchange', navegar);
  navegar();
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  }
  navigator.storage?.persist?.().catch(() => {});
})();
