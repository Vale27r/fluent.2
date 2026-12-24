// Reglas puras de repaso, capas y habilidades. No tocan la base de datos.
export const INTERVALOS = [1, 3, 7, 14, 30, 60];
export const HABILIDADES = ['Listening','Speaking','Reading','Writing','Patrones'];
export const dia = (d = new Date()) => d.toLocaleDateString('sv');
const sumar = (hoy, n) => { const d = new Date(hoy + 'T12:00'); d.setDate(d.getDate() + n); return dia(d); };
export const toca = (f, hoy = dia()) => !f.proximoRepaso || f.proximoRepaso <= hoy;
export const capasPosibles = f => ['vista', ...(f.en.trim().split(/\s+/).length > 1 ? ['armada'] : [])];
export const estado = f => !f.historial.length ? 'Nueva'
  : f.sup30 && capasPosibles(f).every(c => f.capas.includes(c)) ? 'Dominada' : 'En aprendizaje';

// nota: 'costo' | 'bien' | 'facil'. Acertar antes de la fecha no adelanta el intervalo.
export function registrar(f, { nota, capa, habilidad }, hoy = dia()) {
  const i = f.nivelSRS ?? -1, fallo = nota === 'costo', avanza = !fallo && toca(f, hoy);
  const n = fallo ? 0 : avanza ? Math.min(i + (nota === 'facil' ? 2 : 1), INTERVALOS.length - 1) : i;
  return { ...f,
    nivelSRS: n,
    proximoRepaso: fallo || avanza ? sumar(hoy, INTERVALOS[n]) : f.proximoRepaso,
    sup30: !fallo && (f.sup30 || (avanza && i >= 4)),
    capas: fallo ? f.capas : [...new Set([...f.capas, 'vista', capa])],
    historial: [...f.historial, { fecha: hoy, habilidad, nota }].slice(-200) };
}
export function balance(frases) {
  const c = Object.fromEntries(HABILIDADES.map(h => [h, 0]));
  frases.forEach(f => f.historial.forEach(x => x.habilidad in c && c[x.habilidad]++));
  return c;
}
export const sesion = (frases, hoy = dia(), max = 10) => frases.filter(f => toca(f, hoy))
  .sort((a, b) => (a.proximoRepaso ?? '9999').localeCompare(b.proximoRepaso ?? '9999') || a.creada - b.creada).slice(0, max);
export const palabras = f => f.en.trim().split(/\s+/);
// Compara sin contar mayúsculas, signos ni espacios de más.
const limpio = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const escritaBien = (f, texto) => limpio(texto) === limpio(f.en) && !!texto.trim();
export const MODOS = {
  escribir: { nombre: 'Escribe la frase', habilidad: 'Writing', capa: 'vista', pide: 'una frase con significado en español', apto: f => !!f.es },
  escucha: { nombre: 'Escucha y capta', habilidad: 'Listening', capa: 'vista', pide: 'un audio de referencia', apto: (f, audio) => audio },
  lectura: { nombre: 'Microlectura', habilidad: 'Reading', capa: 'vista', pide: 'una frase', apto: () => true },
  armar: { nombre: 'Construye la frase', habilidad: 'Patrones', capa: 'armada', pide: 'una frase de 2 o más palabras', apto: f => palabras(f).length > 1 },
  shadowing: { nombre: 'Shadowing y habla', habilidad: 'Speaking', capa: 'vista', pide: 'un audio de referencia', apto: (f, audio) => audio }
};
// Elige la actividad posible cuya habilidad se ha practicado menos.
export const actividad = (f, audio, cuenta, claves = ['escucha','lectura','armar','escribir']) => claves
  .filter(k => MODOS[k].apto(f, audio)).sort((a, b) => cuenta[MODOS[a].habilidad] - cuenta[MODOS[b].habilidad])[0];
export const fragil = (f, hoy = dia()) => f.historial.at(-1)?.nota === 'costo' || (!!f.proximoRepaso && f.proximoRepaso <= sumar(hoy, 1));
export const exposicion = (f, habilidad, hoy = dia()) => ({ ...f,
  capas: f.capas.includes('vista') ? f.capas : [...f.capas, 'vista'],
  historial: [...f.historial, { fecha: hoy, habilidad }].slice(-200) });
