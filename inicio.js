import * as db from './db.js';
import * as m from './motivacion.js';
import * as ap from './aprendizaje.js';
const datos = async () => { const frases = await db.listar(); return { frases, p: m.delDia(m.premiar(await m.leer(), frases)) }; };

export async function inicio(aviso) {
  const { frases, p } = await datos();
  if (!frases.length) return `<h1>Hola</h1><section class="panel"><h2>Tu colección está vacía</h2><p>Agrega tu primera frase para empezar a practicar.</p></section><a class="boton" href="#coleccion">Ir a Colección</a>`;
  const meta = await db.leerAjuste('meta') ?? '5', porFrases = meta[0] === 'f', objetivo = +meta.replace('f', ''), llevas = porFrases ? p.ids.length : Math.floor(p.seg / 60);
  const n = ap.sesion(frases, ap.dia(), Infinity).length;
  return `<h1>Hola</h1>
    <a class="panel frase" id="hoy" href="#progreso"><h2>Racha: ${m.rachaVigente(p)} días</h2><meter min="0" max="${objetivo}" value="${llevas}"></meter>
      <p>Hoy: ${llevas} de ${objetivo} ${porFrases ? 'frases' : 'minutos'}${llevas >= objetivo ? '. <strong class="logro">¡Meta cumplida!</strong>' : ''}</p><small>Ver mi progreso ›</small></a>
    <a class="boton" id="ahora" href="#practicar/${n ? 'repaso' : 'diario'}">Practicar ahora</a>
    <p class="ayuda">${n ? `Repasa ${Math.min(n, 10)} frases pendientes.` : 'Estás al día: práctica libre de hasta 5 minutos.'}</p>
    <a class="enlace secundario" href="#practicar/express">Solo tengo 2 minutos</a>${aviso}`;
}

export async function progreso() {
  const { frases, p } = await datos();
  const sig = m.RANGOS.find(r => r[0] > p.xp), rango = m.RANGOS.filter(r => r[0] <= p.xp).at(-1)[1];
  const c = ap.balance(frases), max = Math.max(1, ...Object.values(c)), dominadas = frases.filter(f => ap.estado(f) === 'Dominada').length;
  return `<h1>Mi progreso</h1>
    <section class="panel" id="rango"><h2>${rango}</h2><p>${p.xp} XP${sig ? `, faltan ${sig[0] - p.xp} para ${sig[1]}` : ''}</p></section>
    <section class="panel"><h2>Racha</h2><p>Actual: ${m.rachaVigente(p)} días. Mejor: ${p.mejor}. Congeladores: ${p.congeladores} de 2.</p></section>
    <section class="panel" id="resumen"><h2>Tu colección</h2><p>${frases.length} guardadas, ${dominadas} dominadas</p></section>
    <section class="panel"><h2>Insignias</h2><p>${p.insignias.map(k => m.INSIGNIAS[k]).join(', ') || 'Aún no tienes'}</p></section>
    <section class="panel" id="balance"><h2>Habilidades</h2>${ap.HABILIDADES.map(h => `<label>${h}: ${c[h]}<meter min="0" max="${max}" value="${c[h]}"></meter></label>`).join('')}</section>
    <a class="enlace" href="#inicio">Volver a Inicio</a>`;
}
