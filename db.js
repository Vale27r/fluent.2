// Única capa que conoce IndexedDB. Subir VERSION y añadir migraciones al cambiar el esquema.
export const VERSION = 3;
const ANTES = { B1: 'Básico', B2: 'Intermedio', C1: 'Avanzado' };
// Deja una frase de cualquier versión anterior con el formato actual.
export const normalizar = ({ tono, pron, nota, favorita, dificil, ...f }) => ({ ...f,
  ...(Object.hasOwn(ANTES, f.nivel) && { nivel: ANTES[f.nivel] }),
  ...(f.capas && { capas: f.capas.filter(c => c !== 'contexto') }) });
// Solo admite enlaces web. Devuelve '' si está vacío y null si no es válido.
export function enlace(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    return ['http:', 'https:'].includes(u.protocol) && u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}
let conexion;
const pedir = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export function abrir() {
  return conexion ??= new Promise((ok, no) => {
    const r = indexedDB.open('fluent', VERSION);
    r.onupgradeneeded = e => {
      const db = r.result;
      if (e.oldVersion < 1) {
        db.createObjectStore('frases', { keyPath: 'id' });
        db.createObjectStore('audios', { keyPath: 'id' }).createIndex('fraseId', 'fraseId');
        db.createObjectStore('ajustes');
      }
      if (e.oldVersion > 0 && e.oldVersion < VERSION) r.transaction.objectStore('frases').openCursor().onsuccess = ev => {
        const c = ev.target.result;
        if (c) { c.update(normalizar(c.value)); c.continue(); }
      };
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
const almacen = async (n, modo = 'readonly') => (await abrir()).transaction(n, modo).objectStore(n);
export const contar = async n => pedir((await almacen(n)).count());
export const leerAjuste = async k => pedir((await almacen('ajustes')).get(k));
export async function guardarAjuste(k, v) {
  const s = await almacen('ajustes', 'readwrite');
  return new Promise((ok, no) => {
    s.put(v, k);
    s.transaction.oncomplete = () => ok();
    s.transaction.onabort = () => no(s.transaction.error);
  });
}
export const listar = async () => pedir((await almacen('frases')).getAll());
export const leer = async id => pedir((await almacen('frases')).get(id));
async function escribir(nombres, hacer) {
  const t = (await abrir()).transaction(nombres, 'readwrite');
  return new Promise((ok, no) => {
    t.oncomplete = () => ok();
    t.onabort = () => no(t.error);
    hacer(t);
  });
}
export const guardar = f => escribir('frases', t => t.objectStore('frases').put(f));
export const guardarConAudio = (f, a) => escribir(['frases', 'audios'], t => {
  t.objectStore('frases').put(f);
  if (a) t.objectStore('audios').put(a);
});
export const borrar = id => escribir(['frases', 'audios'], t => {
  t.objectStore('frases').delete(id);
  t.objectStore('audios').index('fraseId').openKeyCursor(id).onsuccess = e => {
    const c = e.target.result;
    if (c) { t.objectStore('audios').delete(c.primaryKey); c.continue(); }
  };
});
export const audios = async () => pedir((await almacen('audios')).getAll());
export const audiosDe = async id => pedir((await almacen('audios')).index('fraseId').getAll(id));
export const guardarAudio = a => escribir('audios', t => t.objectStore('audios').put(a));
export const borrarAudios = ids => escribir('audios', t => ids.forEach(i => t.objectStore('audios').delete(i)));
export const importar = (fs, as, aj) => escribir(['frases', 'audios', 'ajustes'], t => {
  fs.forEach(f => t.objectStore('frases').put(f));
  as.forEach(a => t.objectStore('audios').put(a));
  Object.entries(aj).forEach(([k, v]) => t.objectStore('ajustes').put(v, k));
});
