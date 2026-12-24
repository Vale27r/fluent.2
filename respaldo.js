import * as db from './db.js';
import { INSIGNIAS } from './motivacion.js';
const aBase64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
export async function crear() {
  const audios = await Promise.all((await db.audios()).map(async ({ blob, ...a }) => ({ ...a, mime: blob.type, data: await aBase64(blob) })));
  return JSON.stringify({ app: 'fluent', version: 1, fecha: Date.now(), frases: await db.listar(), audios,
    ajustes: { meta: await db.leerAjuste('meta') ?? '5', velocidad: await db.leerAjuste('velocidad') ?? '1', pausa: await db.leerAjuste('pausa') ?? '5', progreso: await db.leerAjuste('progreso') } });
}
// Valida todo antes de tocar la base de datos.
export function validar(texto) {
  const d = JSON.parse(texto), exigir = c => { if (!c) throw new Error('inválido'); };
  exigir(d.app === 'fluent' && d.version === 1 && Array.isArray(d.frases) && Array.isArray(d.audios));
  const ids = new Set();
  const frases = d.frases.map(f => {
    exigir(typeof f.id === 'string' && /^[\w-]+$/.test(f.id) && typeof f.en === 'string' && f.en.trim() && Number.isFinite(f.creada));
    exigir(['es','nivel','link'].every(k => f[k] === undefined || typeof f[k] === 'string'));
    exigir(Array.isArray(f.capas) && Array.isArray(f.historial) && f.historial.every(x => x && typeof x === 'object'));
    exigir(f.nivelSRS === undefined || [0,1,2,3,4,5].includes(f.nivelSRS));
    exigir(f.proximoRepaso == null || /^\d{4}-\d\d-\d\d$/.test(f.proximoRepaso)); ids.add(f.id); return db.normalizar({ ...f, link: db.enlace(f.link) || '' });
  });
  const audios = d.audios.map(a => {
    exigir(ids.has(a.fraseId) && ['ref','voz'].includes(a.tipo) && typeof a.data === 'string' && typeof a.mime === 'string');
    const bytes = Uint8Array.from(atob(a.data), c => c.charCodeAt(0));
    return { id: `${a.fraseId}:${a.tipo}`, fraseId: a.fraseId, tipo: a.tipo, nombre: String(a.nombre ?? ''), blob: new Blob([bytes], { type: a.mime }) };
  });
  const aj = {};
  if (['2','5','10','f5','f10','f20'].includes(d.ajustes?.meta)) aj.meta = d.ajustes.meta;
  if (['0','2','5','10'].includes(d.ajustes?.pausa)) aj.pausa = d.ajustes.pausa;
  if (['0.5','0.75','1','1.25','1.5'].includes(d.ajustes?.velocidad)) aj.velocidad = d.ajustes.velocidad;
  const p = d.ajustes?.progreso;
  if (p !== undefined) {
    exigir(['xp','racha','mejor','congeladores','seg'].every(k => Number.isFinite(p[k]) && p[k] >= 0));
    exigir(['ultimo','fecha'].every(k => /^(\d{4}-\d\d-\d\d)?$/.test(p[k])) && Array.isArray(p.ids) && Array.isArray(p.insignias) && p.insignias.every(k => k in INSIGNIAS));
    aj.progreso = p;
  }
  return { frases, audios, aj };
}
let pendiente = '';
export async function panelDatos(caja) {
  const as = await db.audios(), mb = (as.reduce((s, a) => s + a.blob.size, 0) / 1e6).toFixed(2);
  const voces = as.filter(a => a.tipo === 'voz');
  caja.innerHTML = `<section class="panel"><h2>Respaldo</h2><button class="boton" id="exportar">Exportar respaldo</button>
    <label>Importar respaldo<input type="file" id="archivo" accept=".json"></label><div id="confirmar"></div><p role="status" id="estado"></p></section>
    <section class="panel"><h2>Audios</h2><p id="uso">${as.length} audios, ${mb} MB</p>${voces.length ? '<button class="peligro" id="limpiar">Eliminar mis grabaciones</button>' : ''}</section>`;
  const q = s => caja.querySelector(s), decir = t => q('#estado').textContent = t;
  if (pendiente) { decir(pendiente); pendiente = ''; }
  q('#exportar').onclick = async () => {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([await crear()], { type: 'application/json' }));
      a.download = `fluent-respaldo-${new Date().toLocaleDateString('sv')}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      await db.guardarAjuste('ultimoRespaldo', Date.now());
      decir('Respaldo creado. Guárdalo fuera de este teléfono.');
    } catch { decir('No se pudo crear el respaldo.'); }
  };
  q('#archivo').onchange = async e => {
    q('#confirmar').innerHTML = ''; decir('');
    if (!e.target.files[0]) return;
    let d;
    try { d = validar(await e.target.files[0].text()); }
    catch { return decir('Ese archivo no es un respaldo válido de FLUENT. No se cambió nada.'); }
    const actuales = new Set((await db.listar()).map(f => f.id)), rep = d.frases.filter(f => actuales.has(f.id)).length;
    q('#confirmar').innerHTML = `<p>${d.frases.length} frases y ${d.audios.length} audios. ${rep} frases que ya tienes se sobrescribirán; las demás se conservan.</p><button class="boton" id="aplicar">Importar ahora</button>`;
    q('#aplicar').onclick = async () => {
      try {
        const aj = { ...d.aj };
        if (aj.progreso && aj.progreso.xp < (await db.leerAjuste('progreso'))?.xp) delete aj.progreso;
        await db.importar(d.frases, d.audios, aj); pendiente = 'Respaldo importado'; dispatchEvent(new HashChangeEvent('hashchange')); }
      catch { decir('No se pudo importar. No se cambió nada.'); }
    };
  };
  const l = q('#limpiar');
  if (l) l.onclick = async () => {
    if (!l.dataset.seguro) { l.dataset.seguro = 1; l.textContent = `Confirmar: eliminar ${voces.length} grabaciones`; return; }
    await db.borrarAudios(voces.map(a => a.id)); await panelDatos(caja);
  };
}
