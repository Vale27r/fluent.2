import * as db from './db.js';
import { dia, estado } from './aprendizaje.js';
export const RANGOS = [[0,'Recién llegado'],[200,'Explorador'],[600,'Vecino'],[1500,'Conversador'],[3000,'Como en casa']];
export const INSIGNIAS = { primera:'Primera frase', frases25:'25 frases', racha7:'7 días de racha', racha30:'30 días de racha', dominadas10:'10 dominadas' };
export const inicial = () => ({ xp: 0, racha: 0, mejor: 0, ultimo: '', congeladores: 0, fecha: '', ids: [], seg: 0, express: false, insignias: [] });
const perdidos = (p, hoy) => p.ultimo ? Math.max(0, Math.round((Date.parse(hoy) - Date.parse(p.ultimo)) / 864e5) - 1) : 0;
export const rachaVigente = (p, hoy = dia()) => perdidos(p, hoy) <= p.congeladores ? p.racha : 0;
export const delDia = (p, hoy = dia()) => p.fecha === hoy ? p : { ...p, fecha: hoy, ids: [], seg: 0, express: false };

export function avanzar(previo, { id, seg = 0, express = false }, total, hoy = dia()) {
  const p = { ...delDia(previo, hoy) };
  if (id && !p.ids.includes(id)) { p.ids = [...p.ids, id]; p.xp += 10; }
  p.seg += seg;
  p.express ||= express && p.ids.length > 0;
  const valido = p.express || (p.ids.length > 0 && p.ids.length >= Math.min(5, total));
  if (valido && p.ultimo < hoy) {
    const falta = perdidos(p, hoy), protege = falta <= p.congeladores;
    if (protege) p.congeladores -= falta;
    p.racha = protege ? p.racha + 1 : 1;
    p.ultimo = hoy;
    p.mejor = Math.max(p.mejor, p.racha);
    if (p.racha % 7 === 0) p.congeladores = Math.min(2, p.congeladores + 1);
  }
  return p;
}
export function premiar(p, frases) {
  const logro = { primera: frases.length >= 1, frases25: frases.length >= 25, racha7: p.mejor >= 7, racha30: p.mejor >= 30,
    dominadas10: frases.filter(f => estado(f) === 'Dominada').length >= 10 };
  return { ...p, insignias: [...new Set([...p.insignias, ...Object.keys(logro).filter(k => logro[k])])] };
}
export const leer = async () => ({ ...inicial(), ...await db.leerAjuste('progreso') });
let cola = Promise.resolve();
export function anotar(evento) {
  return cola = cola.then(async () => {
    const frases = await db.listar();
    await db.guardarAjuste('progreso', premiar(avanzar(await leer(), evento, frases.length), frases));
  }).catch(e => console.warn('progreso', e));
}
