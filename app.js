import * as db from './db.js';
import { leer, rachaVigente } from './motivacion.js';
import { inicio, progreso } from './inicio.js';
import { practicar } from './practicar.js';
import { soltarMicrofono } from './audio.js';
import { panelDatos } from './respaldo.js';
import { lista, formulario } from './coleccion.js';
const vista = document.querySelector('#vista');
const panel = (t, c) => `<section class="panel"><h2>${t}</h2>${c}</section>`;
const vacio = async texto => (await db.contar('frases')) === 0
  ? panel('Tu colección está vacía', `<p>${texto}</p>`) : '';

const aviso = async () => await db.contar('frases') && Date.now() - (await db.leerAjuste('ultimoRespaldo') ?? 0) > 7 * 864e5
  ? '<a class="enlace" href="#ajustes">Haz un respaldo de tus frases ›</a>' : '';

const vistas = {
  inicio: async () => inicio(await aviso()),
  progreso,
  practicar: arg => practicar(vista, arg),
  coleccion: () => lista(vista),
  frase: id => formulario(vista, id),
  ajustes: async () => {
    const meta = await db.leerAjuste('meta') ?? '5', p = await leer();
    const pref = async (k, t, valores, def, u) => { const v = await db.leerAjuste(k) ?? def; return `<label>${t}<select data-ajuste="${k}">${valores.map(x => `<option value="${x}" ${x === v ? 'selected' : ''}>${x}${u}</option>`).join('')}</select></label>`; };
    const extra = panel('Audio', await pref('velocidad','Velocidad de reproducción',['0.5','0.75','1','1.25','1.5'],'1','x') + await pref('pausa','Pausa para repetir',['0','2','5','10'],'5',' s') + '<p role="status" id="aviso2"></p>')
      + panel('Racha y congelador', `<p>Racha actual: ${rachaVigente(p)}. Mejor: ${p.mejor}. Congeladores: ${p.congeladores} de 2.</p><p>Ganas uno cada 7 días y se usa solo si pierdes un día.</p>`);
    return { activar: () => panelDatos(vista.querySelector('#datos')), html: `<h1>Ajustes</h1>` + panel('Meta diaria', `<label for="meta">Objetivo de práctica al día</label>
      <select id="meta">${['2','5','10','f5','f10','f20'].map(m => `<option value="${m}" ${m === meta ? 'selected' : ''}>${m.replace('f','')} ${m[0] === 'f' ? 'frases' : 'minutos'}</option>`).join('')}</select>
      <p role="status" id="aviso"></p>`) + extra + `<div id="datos"></div>` };
  }
};

let turno = 0;
async function mostrar() {
  const mio = ++turno;
  soltarMicrofono();
  const [ruta, arg] = location.hash.slice(1).split('/');
  const id = Object.hasOwn(vistas, ruta) ? ruta : 'inicio';
  let html;
  try { html = await vistas[id](arg); }
  catch { html = panel('No se pudieron abrir tus datos', '<p>Cierra el modo incógnito o libera espacio y vuelve a abrir la app.</p>'); }
  if (mio !== turno) return;
  vista.innerHTML = html.html ?? html;
  html.activar?.();
  document.querySelectorAll('nav a').forEach(a =>
    a.hash === '#' + ({ frase: 'coleccion', progreso: 'inicio' }[id] ?? id) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
vista.addEventListener('change', async e => {
  const clave = e.target.id === 'meta' ? 'meta' : e.target.dataset.ajuste;
  if (!clave) return;
  const aviso = document.querySelector(clave === 'meta' ? '#aviso' : '#aviso2');
  try { await db.guardarAjuste(clave, e.target.value); aviso.textContent = clave === 'meta' ? 'Meta guardada' : 'Preferencia guardada'; }
  catch { aviso.textContent = 'No se guardó. Libera espacio e inténtalo de nuevo.'; }
});
addEventListener('hashchange', mostrar);
// Tocar la pestaña actual vuelve a su pantalla principal (por ejemplo, desde una sesión).
document.querySelector('nav').addEventListener('click', e => { if (e.target.hash === location.hash) mostrar(); });
mostrar();
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js');
