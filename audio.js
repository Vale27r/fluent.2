import * as db from './db.js';
let grabadora;
export function soltarMicrofono() {
  if (!grabadora) return;
  grabadora.onstop = null;
  if (grabadora.state !== 'inactive') grabadora.stop();
  grabadora.stream.getTracks().forEach(t => t.stop());
  grabadora = null;
}
const reproducible = blob => new Promise(ok => {
  const a = new Audio(), url = URL.createObjectURL(blob);
  const fin = v => { URL.revokeObjectURL(url); ok(v); };
  a.onloadedmetadata = () => fin(true); a.onerror = () => fin(false); a.src = url;
});
let urls = [];
export async function panelAudio(caja, fraseId, mensaje = '') {
  const lista = await db.audiosDe(fraseId), vel = await db.leerAjuste('velocidad') ?? '1';
  urls.forEach(URL.revokeObjectURL); urls = [];
  const bloque = (tipo, titulo, accion) => {
    const a = lista.find(x => x.tipo === tipo);
    let html = `<h2>${titulo}</h2>`;
    if (a) { const u = URL.createObjectURL(a.blob); urls.push(u);
      html += `<audio controls data-tipo="${tipo}" src="${u}"></audio><button type="button" class="enlace" data-quitar="${tipo}">Quitar ${titulo.toLowerCase()}</button>`; }
    return `<div class="panel">${html}${accion(a)}</div>`;
  };
  caja.innerHTML = bloque('ref', 'Audio de referencia', a => `<label>${a ? 'Reemplazar' : 'Importar'} archivo<input type="file" accept="audio/*"></label>`)
    + bloque('voz', 'Mi grabación', a => `<button type="button" class="boton" id="grabar">${a ? 'Grabar de nuevo' : 'Grabar mi voz'}</button>`)
    + `<label>Velocidad<select id="vel">${['0.5','0.75','1','1.25','1.5'].map(v => `<option value="${v}" ${v === vel ? 'selected' : ''}>${v}x</option>`).join('')}</select></label><p role="status" id="avisoAudio">${mensaje}</p>`;
  const q = s => caja.querySelector(s), decir = t => q('#avisoAudio').textContent = t;
  const ritmo = v => caja.querySelectorAll('audio').forEach(a => a.defaultPlaybackRate = a.playbackRate = v);
  ritmo(vel);
  q('#vel').onchange = async e => { ritmo(e.target.value); await db.guardarAjuste('velocidad', e.target.value); };
  const guardar = async (tipo, blob, nombre) => {
    try { await db.guardarAudio({ id: `${fraseId}:${tipo}`, fraseId, tipo, blob, nombre }); await panelAudio(caja, fraseId, 'Audio guardado'); }
    catch { decir('No se guardó el audio. Libera espacio e inténtalo de nuevo.'); }
  };
  q('input[type=file]').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 20e6) return decir('El archivo supera 20 MB. Elige uno más corto.');
    if (!await reproducible(f)) return decir('No se puede reproducir ese archivo. Elige otro audio.');
    await guardar('ref', f, f.name);
  };
  caja.querySelectorAll('[data-quitar]').forEach(b => b.onclick = async () => {
    if (!b.dataset.seguro) { b.dataset.seguro = 1; b.textContent = 'Confirmar: quitar audio'; return; }
    await db.borrarAudios([`${fraseId}:${b.dataset.quitar}`]); await panelAudio(caja, fraseId, 'Audio quitado');
  });
  const boton = q('#grabar');
  boton.onclick = async () => {
    if (grabadora) return grabadora.stop();
    boton.disabled = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!caja.isConnected) return stream.getTracks().forEach(t => t.stop());
      const g = grabadora = new MediaRecorder(stream), partes = [];
      g.ondataavailable = e => partes.push(e.data);
      g.onstop = () => { soltarMicrofono(); guardar('voz', new Blob(partes, { type: g.mimeType }), 'grabacion'); };
      g.start(); boton.textContent = 'Detener y guardar'; decir('Grabando');
    } catch { soltarMicrofono(); decir('No se pudo usar el micrófono. Permite el acceso en los ajustes del navegador.'); }
    boton.disabled = false;
  };
}
// Audio opcional de una frase todavía sin guardar: queda en memoria hasta pulsar Guardar.
export function audioNuevo(caja) {
  const estado = { audio: null, ocupado: false };
  let url;
  caja.innerHTML = `<div class="panel"><h2>Audio (opcional)</h2><label>Elegir archivo<input type="file" accept="audio/*"></label>
    <button type="button" class="boton" id="grabarNuevo">Grabar audio</button><div id="previa"></div><p role="status" id="avisoNuevo"></p></div>`;
  const q = s => caja.querySelector(s), decir = t => q('#avisoNuevo').textContent = t;
  const poner = (blob, nombre) => {
    estado.audio = blob && { blob, nombre };
    URL.revokeObjectURL(url);
    q('#previa').innerHTML = '';
    if (!blob) return;
    url = URL.createObjectURL(blob);
    q('#previa').innerHTML = `<audio controls src="${url}"></audio><button type="button" class="enlace">Quitar audio</button>`;
    q('#previa button').onclick = () => { poner(null); q('input').value = ''; decir(''); };
    decir('Audio listo. Se guardará con la frase.');
  };
  q('input').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    estado.ocupado = true; poner(null); decir('');
    if (f.size > 20e6) decir('El archivo supera 20 MB. Elige uno más corto.');
    else if (!await reproducible(f)) decir('No se puede reproducir ese archivo. Elige otro audio.');
    else poner(f, f.name);
    estado.ocupado = false;
  };
  const boton = q('#grabarNuevo');
  boton.onclick = async () => {
    if (grabadora) return grabadora.stop();
    boton.disabled = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!caja.isConnected) return stream.getTracks().forEach(t => t.stop());
      const g = grabadora = new MediaRecorder(stream), partes = [];
      g.ondataavailable = e => partes.push(e.data);
      g.onstop = () => { soltarMicrofono(); estado.ocupado = false; boton.textContent = 'Grabar otra vez'; poner(new Blob(partes, { type: g.mimeType }), 'grabacion'); };
      poner(null); g.start(); estado.ocupado = true; boton.textContent = 'Detener grabación'; decir('Grabando');
    } catch { soltarMicrofono(); decir('No se pudo usar el micrófono. Puedes guardar la frase sin audio.'); }
    boton.disabled = false;
  };
  return estado;
}
