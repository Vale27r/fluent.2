import * as db from './db.js';
import { anotar, leer } from './motivacion.js';
import * as ap from './aprendizaje.js';
import { panelAudio, soltarMicrofono } from './audio.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const barajar = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
const salir = '<button class="enlace" id="salir">Terminar sesión</button>';

export async function practicar(vista, arranque) {
  const guardados = { velocidad: await db.leerAjuste('velocidad'), pausa: await db.leerAjuste('pausa') };
  const frases = await db.listar(), refs = new Map((await db.audios()).filter(a => a.tipo === 'ref').map(a => [a.fraseId, a.blob]));
  const c = ap.balance(frases), cola = ap.sesion(frases);
  // Primero las menos practicadas, para recorrer toda la colección.
  const rotar = fs => [...fs].sort((a, b) => a.historial.length - b.historial.length || a.creada - b.creada);
  const lista = k => rotar(frases.filter(f => ap.MODOS[k].apto(f, refs.has(f.id)))).slice(0, 10);
  const fragiles = frases.filter(f => ap.fragil(f)).slice(0, 10), conAudio = frases.filter(f => refs.has(f.id));
  const boton = (k, nombre, n, ayuda, pide) => `<button class="boton" data-modo="${k}" ${n ? '' : 'disabled'}>${nombre}</button><p class="ayuda">${n ? ayuda : `Necesita ${pide}.`}</p>`;
  const modo = (k, ayuda) => boton(k, ap.MODOS[k].nombre, lista(k).length, ayuda, ap.MODOS[k].pide);
  const grupo = (titulo, cuerpo) => `<details class="panel"><summary>${titulo}</summary>${cuerpo}</details>`;
  const html = `<h1>Practicar</h1>` + (!frases.length
    ? `<section class="panel"><h2>Tu colección está vacía</h2><p>Las sesiones se crean solo con tus frases.</p></section>`
    : `<section class="panel" id="repaso"><h2>Repaso de hoy</h2><p>${cola.length ? `${cola.length} frases en esta sesión` : 'Estás al día. Elige una práctica libre abajo.'}</p>
      ${cola.length ? '<button class="boton" id="empezar">Empezar repaso</button>' : ''}</section><div id="modos">
      ${grupo('Escuchar', modo('escucha', 'Oyes la frase y luego la ves.') + boton('audio', 'Solo Audio', conAudio.length, 'Tus audios seguidos, sin tocar la pantalla.', 'audios de referencia'))}
      ${grupo('Hablar', modo('shadowing', 'Repites en voz alta y te grabas.'))}
      ${grupo('Leer y armar', modo('lectura', 'Lees y recuerdas el significado.') + modo('armar', 'Ordenas las palabras de la frase.') + modo('escribir', 'Lees en español y la escribes en inglés.'))}
      ${fragiles.length ? grupo('Rescate de Frágiles', boton('rescate', 'Empezar rescate', fragiles.length, 'Las frases que te cuestan o tocan pronto.')) : ''}
      ${grupo('Sesiones largas', boton('diario', 'Diario (5 min)', frases.length, 'Primero lo pendiente, hasta 15 frases.') + boton('inmersion', 'Inmersión', frases.length, 'Toda tu colección, sin límite de tiempo.'))}
      </div>`);
  return { html, async activar() {
    const caja = vista.querySelector('#repaso');
    if (!caja) return;
    const q = s => caja.querySelector(s);
    let url, reloj, reloj2, marca;
    const tiempo = () => { const t = Date.now(), s = Math.min((t - marca) / 1000, 60); marca = t; return s; };
    const limpiar = () => { clearTimeout(reloj2); soltarMicrofono(); URL.revokeObjectURL(url); };
    const entrar = () => { vista.querySelector('#modos')?.remove(); };
    const audioDe = f => { url = URL.createObjectURL(refs.get(f.id)); return url; };
    const enlazarSalida = () => q('#salir').onclick = () => { clearTimeout(reloj); limpiar(); dispatchEvent(new HashChangeEvent('hashchange')); };

    function sesion(items, modoDe, minutos, esExpress) {
      entrar();
      let n = 0, hechas = 0, fin = false, xp0;
      const antes = leer().then(p => xp0 = p.xp);
      marca = Date.now();
      const terminar = async () => {
        if (fin || !caja.isConnected) return;
        fin = true; clearTimeout(reloj); limpiar();
        if (esExpress && hechas) await anotar({ express: true, seg: tiempo() });
        await antes;
        const ganado = (await leer()).xp - xp0;
        caja.innerHTML = `<h2>Sesión terminada</h2><p>Practicaste ${hechas} frases.</p><p class="xp">+${ganado} XP</p><a class="boton" href="#inicio">Volver a Inicio</a>`;
      };
      if (minutos) reloj = setTimeout(terminar, minutos * 60000);
      const siguiente = async () => {
        limpiar();
        if (fin || !caja.isConnected) return;
        if (n === items.length) return terminar();
        const f = items[n], k = modoDe(f), m = ap.MODOS[k];
        const oir = (k === 'escucha' || (!modoDe.libre && refs.has(f.id) && k === 'lectura')) ? `<audio controls src="${audioDe(f)}"></audio>` : '';
        const detalle = `<p>${esc(f.es) || 'Sin significado guardado'}</p>`;
        const frase = `<h2 lang="en">${esc(f.en)}</h2>`;
        const cuerpo = {
          escucha: `${oir}<button class="boton" id="revelar">Ver frase y significado</button><div id="detalle" hidden>${frase}${detalle}</div>`,
          lectura: `${frase}${oir}<button class="boton" id="revelar">Ver significado</button><div id="detalle" hidden>${detalle}</div>`,
          armar: `<p>${esc(f.es)}</p><p id="armada" lang="en" aria-live="polite"></p><div class="fichas">${barajar(ap.palabras(f)).map(p => `<button type="button">${esc(p)}</button>`).join('')}</div><button class="enlace" id="deshacer">Empezar de nuevo</button><div id="detalle" hidden>${frase}</div>`,
          escribir: `<p>${esc(f.es)}</p><textarea id="respuesta" lang="en" aria-label="Escribe la frase en inglés" placeholder="Escribe la frase en inglés" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false"></textarea><button class="boton" id="comprobar">Comprobar</button><div id="detalle" hidden>${frase}</div>`,
          shadowing: `${frase}<p>Escucha, repite en voz alta y grábate.</p><div id="voz"></div>`
        }[k];
        caja.innerHTML = `<small>${n + 1} de ${items.length} · ${m.nombre}</small><meter aria-label="Avance" max="${items.length}" value="${n}"></meter>${cuerpo}<p id="resultado" role="status"></p>
          <div class="notas" ${k === 'armar' || k === 'escribir' ? 'hidden' : ''}>${[['costo','Me costó'],['bien','Bien'],['facil','Fácil']].map(([v,t]) => `<button class="enlace" data-nota="${v}">${t}</button>`).join('')}</div>
          <button class="enlace" id="saltar">Seguir sin calificar</button>${salir}`;
        enlazarSalida();
        let ocupado = false, acertada = false;
        const guardar = async nota => {
          if (ocupado) return;
          ocupado = true;
          // Writing solo suma cuando la frase está bien escrita.
          const habilidad = k === 'escribir' && !acertada ? '' : m.habilidad;
          try {
            const actual = await db.leer(f.id);
            if (actual) await db.guardar(nota ? ap.registrar(actual, { nota, capa: m.capa, habilidad }) : ap.exposicion(actual, habilidad));
            await anotar({ id: f.id, seg: tiempo() });
            n++; hechas++; await siguiente();
          } catch { ocupado = false; q('#resultado').textContent = 'No se guardó. Inténtalo de nuevo.'; }
        };
        caja.querySelectorAll('[data-nota]').forEach(b => b.onclick = () => guardar(b.dataset.nota));
        q('#saltar').onclick = () => guardar();
        if (q('#revelar')) q('#revelar').onclick = () => q('#detalle').hidden = false;
        if (k === 'shadowing') {
          await panelAudio(q('#voz'), f.id);
          const pausa = +(await db.leerAjuste('pausa') ?? 5), guia = document.createElement('button');
          guia.className = 'boton'; guia.id = 'guia'; guia.textContent = 'Escuchar y repetir 3 veces';
          q('#voz').before(guia);
          // Grabar o quitar un audio detiene la guía (así tampoco se graba la referencia).
          q('#voz').addEventListener('click', e => {
            if (e.target.id !== 'grabar' && !e.target.dataset.quitar) return;
            clearTimeout(reloj2); q('#voz audio[data-tipo=ref]')?.pause(); guia.disabled = false;
          });
          guia.onclick = () => {
            const a = q('#voz audio[data-tipo=ref]');
            if (!a) return;
            let v = 0; guia.disabled = true;
            const tocar = () => { if (a.isConnected) { q('#resultado').textContent = 'Escucha'; a.currentTime = 0; a.play().catch(() => guia.disabled = false); } };
            a.onended = () => {
              if (!guia.disabled) return;
              q('#resultado').textContent = 'Tu turno: repite';
              reloj2 = setTimeout(() => { if (++v < 3) tocar(); else { guia.disabled = false; q('#resultado')?.replaceChildren(); } }, pausa * 1000);
            };
            tocar();
          };
        }
        if (k === 'escribir') q('#comprobar').onclick = () => {
          const texto = q('#respuesta').value;
          if (!texto.trim()) { q('#resultado').textContent = 'Escribe la frase primero.'; return; }
          acertada = ap.escritaBien(f, texto);
          q('#resultado').textContent = acertada ? 'Correcto' : 'Todavía no. Mira la frase correcta.';
          q('#detalle').hidden = false; q('#comprobar').hidden = true; q('#respuesta').readOnly = true;
          q('#saltar').textContent = 'Siguiente';
          q('#saltar').onclick = () => guardar(acertada ? 'bien' : 'costo');
        };
        if (k === 'armar') {
          const fichas = [...caja.querySelectorAll('.fichas button')], puestas = [];
          q('#deshacer').onclick = () => { puestas.length = 0; fichas.forEach(b => b.disabled = false); q('#armada').textContent = ''; };
          fichas.forEach(b => b.onclick = () => {
            b.disabled = true; puestas.push(b.textContent); q('#armada').textContent = puestas.join(' ');
            if (puestas.length < fichas.length) return;
            const bien = puestas.join(' ') === ap.palabras(f).join(' ');
            q('#resultado').textContent = bien ? 'Correcto' : 'Todavía no. Mira la frase correcta.';
            q('#detalle').hidden = false; q('#saltar').textContent = 'Siguiente';
            q('#saltar').onclick = () => guardar(bien ? 'bien' : 'costo');
            q('#deshacer').hidden = true;
          });
        }
      };
      siguiente();
    }

    function soloAudio() {
      entrar();
      let n = 0;
      const ritmo = guardados.velocidad ?? '1', pausa = guardados.pausa ?? '5';
      caja.innerHTML = `<h2>Solo Audio</h2><p id="cual" role="status"></p><audio controls></audio>
        <label>Velocidad<select id="ritmo">${['0.5','0.75','1','1.25','1.5'].map(v => `<option ${v === ritmo ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Pausa para repetir<select id="pausa">${[0,2,5,10].map(v => `<option value="${v}" ${String(v) === pausa ? 'selected' : ''}>${v} segundos</option>`).join('')}</select></label>${salir}`;
      enlazarSalida();
      const a = q('audio');
      const tocar = () => {
        if (!caja.isConnected) return;
        URL.revokeObjectURL(url);
        if (n === conAudio.length) { q('#cual').textContent = 'Terminaste todos los audios'; return; }
        q('#cual').textContent = `${n + 1} de ${conAudio.length}: ${conAudio[n].en}`;
        a.src = audioDe(conAudio[n]); a.playbackRate = +q('#ritmo').value;
        a.play().catch(() => {});
      };
      q('#ritmo').onchange = e => a.playbackRate = +e.target.value;
      a.onended = async () => {
        const f = await db.leer(conAudio[n].id);
        if (f) { await db.guardar(ap.exposicion(f, 'Listening')); await anotar({ id: f.id, seg: Math.min(a.duration || 0, 60) }); }
        n++; reloj = setTimeout(tocar, q('#pausa').value * 1000);
      };
      a.onerror = () => { n++; tocar(); };
      tocar();
    }

    const fijo = k => Object.assign(() => k, { libre: true });
    const mixto = f => ap.actividad(f, refs.has(f.id), c);
    const emp = q('#empezar');
    if (emp) emp.onclick = () => { emp.disabled = true; sesion(cola, () => 'lectura'); };
    const abrirModo = k => {
      if (k === 'audio') soloAudio();
      else if (k === 'express') sesion(rotar(frases).slice(0, 10), mixto, 2, true);
      else if (k === 'diario') sesion(ap.sesion(frases, ap.dia(), 15).concat(rotar(frases.filter(f => !ap.toca(f)))).slice(0, 15), mixto, 5);
      else if (k === 'inmersion') sesion(barajar(frases), mixto);
      else if (k === 'rescate') sesion(fragiles, mixto);
      else sesion(lista(k), fijo(k));
    };
    vista.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => abrirModo(b.dataset.modo));
    if (arranque) {
      history.replaceState(null, '', '#practicar');
      if (arranque === 'repaso') emp?.click();
      else if (['diario','inmersion','express'].includes(arranque) || vista.querySelector(`[data-modo="${CSS.escape(arranque)}"]:not(:disabled)`)) abrirModo(arranque);
    }
  } };
}
