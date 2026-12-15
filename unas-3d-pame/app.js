// Página: tarjetas 3D, rondas en vivo, diseñador con IA, vista de cerca y elección.
import { Motor, encuadrar, limpiar, FORMAS, THREE } from './motor.js';
import { COLECCION, rondaActual, disenosDeRonda, interpretar, aEnlace, deEnlace } from './disenos.js';

const SITE = 'https://gaabomx.github.io/unas-3d-pame/';
// Servidor de IA propio de esta página (vacío = se usa el intérprete local, sin servidor)
const FN_IA = '';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DPR = Math.min(2, window.devicePixelRatio || 1);
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const guardar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

let motor = null;
try { motor = new Motor(); } catch (e) { document.documentElement.classList.add('sin3d'); document.querySelectorAll('.wait').forEach(w => { w.textContent = 'Tu navegador no muestra 3D'; }); }

/* ------------------------------------------------------------------ */
/*  Vistas 3D (todas comparten un WebGL)                               */
/* ------------------------------------------------------------------ */
const vistas = new Set();
const cola = new Set();
const MAX_OBRAS = 10;
const io = new IntersectionObserver(es => es.forEach(e => {
  const v = porVista.get(e.target); if (!v) return;
  v.visible = e.isIntersecting;
  if (v.visible) { v.uso = performance.now(); if (!v.obra) cola.add(v); }
}), { rootMargin: '250px 0px' });
const ro = new ResizeObserver(es => es.forEach(e => { const v = porVista.get(e.target); v && v.medir(); }));
const porVista = new WeakMap();

class Vista {
  constructor(view, d, { margin = 1.06, alAbrir } = {}) {
    this.view = view; this.d = d; this.margin = margin;
    this.canvas = view.querySelector('canvas'); this.ctx = this.canvas.getContext('2d');
    this.cam = new THREE.PerspectiveCamera(26, 1.5, .1, 100);
    this.obra = null; this.visible = false; this.uso = 0; this.sucio = true;
    this.giro = 0; this.fase = Math.random() * 6; this.arrastre = null;
    porVista.set(view, this); vistas.add(this);
    io.observe(view); ro.observe(view);
    this.medir();
    this.alAbrir = alAbrir || (() => abrirModal(this.d));
    this.eventos();
  }
  medir() {
    const r = this.view.getBoundingClientRect();
    const w = Math.max(2, Math.round(r.width * DPR)), h = Math.max(2, Math.round(r.height * DPR));
    if (w !== this.canvas.width || h !== this.canvas.height) {
      this.canvas.width = w; this.canvas.height = h; this.sucio = true;
      if (this.obra) encuadrar(this.cam, this.obra.size, w / h, this.margin);
    }
  }
  construir() {
    if (this.obra || !motor) return;
    this.obra = motor.armar(this.d.ficha, this.d.key);
    encuadrar(this.cam, this.obra.size, this.canvas.width / this.canvas.height, this.margin);
    this.sucio = true; this.uso = performance.now();
    this.pintar(performance.now() / 1000);
    this.view.classList.add('listo');
  }
  soltar() { if (this.obra) { this.obra.dispose(); this.obra = null; this.view.classList.remove('listo'); } }
  cambiar(d) { this.soltar(); this.d = d; this.sucio = true; this.giro = 0; if (this.visible) cola.add(this); }
  destruir() { this.soltar(); cola.delete(this); vistas.delete(this); io.unobserve(this.view); ro.unobserve(this.view); }
  pintar(t) {
    if (!this.obra || !this.canvas.width) return;
    const p = this.obra.pivot;
    if (!this.arrastre) this.giro *= .985;
    const balanceo = REDUCED ? 0 : Math.sin(t * .55 + this.fase);
    p.rotation.y = balanceo * .2 + this.giro;
    p.rotation.x = REDUCED ? 0 : Math.sin(t * .4 + this.fase) * .05;
    motor.dibujar(this.obra, this.cam, this.canvas, this.ctx);
    this.sucio = false;
  }
  eventos() {
    const v = this.view;
    v.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      this.arrastre = { x: e.clientX, y: e.clientY, g: this.giro, movio: false, id: e.pointerId };
    });
    v.addEventListener('pointermove', e => {
      const a = this.arrastre; if (!a || a.id !== e.pointerId) return;
      const dx = e.clientX - a.x;
      if (!a.movio && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - a.y)) { a.movio = true; try { v.setPointerCapture(e.pointerId); } catch (_) {} }
      if (a.movio) { this.giro = a.g + dx / v.clientWidth * Math.PI * 1.4; this.sucio = true; }
    });
    const fin = e => {
      const a = this.arrastre; if (!a || a.id !== e.pointerId) return;
      this.arrastre = null;
      if (e.type === 'pointerup' && !a.movio && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 8) this.alAbrir();
    };
    v.addEventListener('pointerup', fin); v.addEventListener('pointercancel', fin);
    v.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.alAbrir(); } });
  }
}

function construirSiguiente() {
  if (!motor || !cola.size) return;
  const lista = [...cola].filter(v => v.visible && !v.obra);
  cola.clear(); lista.slice(1).forEach(v => cola.add(v));
  const v = lista.sort((a, b) => a.view.getBoundingClientRect().top - b.view.getBoundingClientRect().top)[0];
  if (!v) return;
  try { v.construir(); } catch (e) { console.error(e); }
  // Libera las escenas que ya no se ven si hay demasiadas
  const vivas = [...vistas].filter(x => x.obra);
  if (vivas.length > MAX_OBRAS) vivas.filter(x => !x.visible).sort((a, b) => a.uso - b.uso).slice(0, vivas.length - MAX_OBRAS).forEach(x => x.soltar());
}

let cuadro = 0, modalAbierto = false;
function ciclo(ms) {
  requestAnimationFrame(ciclo);
  if (!motor || document.hidden) return;
  const t = ms / 1000;
  if (modalAbierto) { pintarModal(); return; }
  cuadro++;
  const vis = [...vistas].filter(v => v.visible && v.obra);
  const medio = vis.length > 4;
  vis.forEach((v, i) => {
    if (REDUCED && !v.sucio) return;
    if (medio && !v.arrastre && (cuadro + i) % 2) return; // con muchas a la vista, 30 cuadros por segundo
    v.uso = ms; v.pintar(t);
  });
  construirSiguiente();
}

/* ------------------------------------------------------------------ */
/*  Tarjetas                                                           */
/* ------------------------------------------------------------------ */
const DIS = new Map(); // key -> { key, ficha, origen }
function registrar(key, ficha, origen) { const d = { key, ficha: limpiar(ficha), origen }; DIS.set(key, d); return d; }

function tarjeta(d, num, { poster = '', mini = false } = {}) {
  const li = document.createElement('li');
  li.className = 'card'; li.dataset.key = d.key;
  li.innerHTML = `
    <div class="view" tabindex="0" role="button" aria-label="Ver de cerca: ${esc(d.ficha.nombre)}">
      ${poster ? `<img src="${poster}" alt="" onerror="this.remove()">` : ''}
      <canvas aria-hidden="true"></canvas>
      <span class="tag">Tu elección</span>
      <span class="wait">Preparando 3D…</span>
    </div>
    <div class="info">
      <div class="title">${num ? `<span class="num">${num}</span>` : ''}<h3 class="name">${esc(d.ficha.nombre)}</h3></div>
      ${mini ? '' : `<p class="spec">${esc(d.ficha.descripcion)}</p>`}
      <div class="actions">
        ${mini ? '' : '<button class="btn ghost" data-zoom>Ver de cerca</button>'}
        <button class="btn pick" data-pick>Elegir este</button>
      </div>
    </div>`;
  li._vista = new Vista(li.querySelector('.view'), d);
  marcarTarjeta(li);
  return li;
}
function vaciar(grid) { grid.querySelectorAll('.card').forEach(li => li._vista && li._vista.destruir()); grid.innerHTML = ''; }

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-pick],[data-zoom]'); if (!btn) return;
  const card = btn.closest('.card'); if (!card) return;
  const d = card === resCard ? resultado : DIS.get(card.dataset.key); if (!d) return;
  if (btn.matches('[data-pick]')) alternarEleccion(d); else abrirModal(d);
});

/* ------------------------------------------------------------------ */
/*  Elección                                                           */
/* ------------------------------------------------------------------ */
const CLAVE = 'unas3d-pame-eleccion';
const bar = $('#bar'), barName = $('#barName'), barLabel = $('#barLabel'), send = $('#send');
let elegido = null, porEnlace = false;

function mismo(a, b) { return !!a && !!b && JSON.stringify(a.ficha) === JSON.stringify(b.ficha); }
function marcarTarjeta(li) {
  if (li.id === 'suyaCard') return;
  const d = li.classList.contains('res') ? resultado : DIS.get(li.dataset.key);
  const on = !porEnlace && mismo(d, elegido);
  li.classList.toggle('chosen', on);
  const b = li.querySelector('[data-pick]'); if (b) b.textContent = on ? 'Elegido' : 'Elegir este';
}
function marcarTodo() { document.querySelectorAll('.card[data-key], .card.res').forEach(marcarTarjeta); sincronizarModal(); }

function elegir(d, { guarda = true } = {}) {
  elegido = d;
  if (guarda) guardar(CLAVE, d ? { key: d.key, ficha: d.ficha, origen: d.origen } : null);
  marcarTodo();
  if (!d) { bar.classList.remove('on'); return; }
  barLabel.textContent = porEnlace ? 'Pame eligió' : 'Elegiste';
  barName.textContent = d.ficha.nombre;
  send.hidden = porEnlace;
  const msg = `Ya elegí mis uñas: «${d.ficha.nombre}» (${d.ficha.descripcion}) 💅 ${SITE}?f=${aEnlace(d.ficha)}`;
  send.href = 'https://wa.me/?text=' + encodeURIComponent(msg);
  bar.classList.add('on');
}
function alternarEleccion(d) {
  if (porEnlace) { porEnlace = false; }
  elegir(mismo(d, elegido) ? null : d);
}

/* ------------------------------------------------------------------ */
/*  Vista de cerca                                                     */
/* ------------------------------------------------------------------ */
const modal = $('#modal'), mCanvas = $('#mCanvas'), mctx = mCanvas.getContext('2d'), mPick = $('#mPick');
const mCam = new THREE.PerspectiveCamera(30, 1, .05, 100);
const controls = new THREE.OrbitControls(mCam, mCanvas);
Object.assign(controls, { enableDamping: true, dampingFactor: .08, enablePan: false, rotateSpeed: .8 });
let mD = null, mObra = null, mVolver = null;

function sincronizarModal() {
  if (!mD) return;
  const on = !porEnlace && mismo(mD, elegido);
  mPick.textContent = on ? 'Elegido' : 'Elegir este';
  mPick.style.background = on ? 'var(--rose)' : '';
}
function medirModal() {
  const r = mCanvas.getBoundingClientRect();
  mCanvas.width = Math.max(2, Math.round(r.width * DPR)); mCanvas.height = Math.max(2, Math.round(r.height * DPR));
  if (mObra) {
    const dist = encuadrar(mCam, mObra.size, mCanvas.width / mCanvas.height, 1.1);
    controls.minDistance = dist * .3; controls.maxDistance = dist * 1.7;
  }
}
function abrirModal(d) {
  if (!motor || !d) return;
  mD = d; mVolver = document.activeElement;
  $('#mName').textContent = d.ficha.nombre; $('#mSpec').textContent = d.ficha.descripcion;
  modal.hidden = false; modalAbierto = true; document.body.classList.add('locked');
  mObra = motor.armar(d.ficha, d.key);
  controls.target.set(0, 0, 0);
  medirModal(); controls.update();
  mPick.hidden = porEnlace && mismo(d, elegido);
  sincronizarModal();
  history.pushState({ modal: 1 }, '');
  $('#mClose').focus({ preventScroll: true });
}
function cerrarModal(desdeHistorial) {
  if (!mD) return;
  mD = null; modal.hidden = true; modalAbierto = false; document.body.classList.remove('locked');
  if (mObra) { mObra.dispose(); mObra = null; }
  motor.reducir();
  vistas.forEach(v => { v.sucio = true; });
  if (!desdeHistorial && history.state && history.state.modal) history.back();
  mVolver && mVolver.focus && mVolver.focus({ preventScroll: true });
}
function pintarModal() {
  if (!mObra) return;
  controls.update();
  motor.dibujar(mObra, mCam, mCanvas, mctx);
}
$('#mClose').addEventListener('click', () => cerrarModal());
mPick.addEventListener('click', () => alternarEleccion(mD));
addEventListener('popstate', () => cerrarModal(true));
addEventListener('keydown', e => { if (e.key === 'Escape') cerrarModal(); });
addEventListener('resize', () => { if (mD) medirModal(); });

/* ------------------------------------------------------------------ */
/*  Ronda en vivo                                                      */
/* ------------------------------------------------------------------ */
const gridRonda = $('#gridRonda'), cuenta = $('#cuenta');
const fecha = (ms, opts) => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', ...opts }).format(ms);
let ronda = null, heroVista = null;

function pintarRonda() {
  ronda = rondaActual();
  const dis = disenosDeRonda(ronda.numero).map(f => registrar(f.id, f, `Ronda ${ronda.numero}`));
  vaciar(gridRonda);
  dis.forEach((d, i) => gridRonda.appendChild(tarjeta(d, pad(i + 1))));
  $('#rondaNum').textContent = `En vivo · Ronda ${ronda.numero}`;
  const ultimo = ronda.fin - 1;
  const mismoMes = fecha(ronda.inicio, { month: 'long' }) === fecha(ultimo, { month: 'long' });
  const rango = mismoMes ? `Del ${fecha(ronda.inicio, { day: 'numeric' })} al ${fecha(ultimo, { day: 'numeric', month: 'long' })}`
    : `Del ${fecha(ronda.inicio, { day: 'numeric', month: 'long' })} al ${fecha(ultimo, { day: 'numeric', month: 'long' })}`;
  $('#rondaFechas').textContent = `${rango}. Cuando termine la cuenta aparecen otros seis, sin recargar la página.`;
  // la portada muestra el diseño más llamativo de la ronda
  const llamativo = d => { const f = d.ficha, n = parseInt(f.base.color1.slice(1), 16);
    const luz = (.2126 * (n >> 16) + .7152 * (n >> 8 & 255) + .0722 * (n & 255)) / 255;
    return (1 - luz) + f.adornos.length * .12 + (['ojo_de_gato', 'cromo', 'aura', 'jelly'].includes(f.base.estilo) ? .35 : 0) + (f.brillo !== 'ninguno' ? .1 : 0); };
  const estrella = [...dis].sort((a, b) => llamativo(b) - llamativo(a))[0];
  if (heroVista) heroVista.cambiar(estrella); else heroVista = new Vista($('#heroCard .view'), estrella, { margin: .98 });
  $('#heroCard').dataset.key = estrella.key;
  $('#heroCard .view').setAttribute('aria-label', 'Ver de cerca: ' + estrella.ficha.nombre);
  marcarTodo();
}
function tic() {
  const ahora = Date.now();
  if (!ronda || ahora >= ronda.fin) pintarRonda();
  const ms = Math.max(0, ronda.fin - ahora), s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  cuenta.textContent = `${d} d ${pad(h)} h ${pad(m)} min ${pad(s % 60)} s`;
  $('#heroLive').textContent = `En vivo · Ronda ${ronda.numero} · cambian en ${d} d ${h} h`;
}

/* ------------------------------------------------------------------ */
/*  Diseñador con IA                                                   */
/* ------------------------------------------------------------------ */
const ideaEl = $('#idea'), crear = $('#crear'), estado = $('#estado'), otra = $('#otra');
const resCard = $('#res'), resView = resCard.querySelector('.view');
const MIOS = 'unas3d-pame-mios';
const IDEAS = ['Francesa lila con perlas', 'Ojo de gato rosa con estrellas', 'Moños blancos en rosa bebé', 'Mármol con oro y cristales',
  'Gotas de agua en jelly morado', 'Mariposas en cromo rosa'];
let forma = '', resultado = null, resVista = null, pedido = null, ocupado = false;

$('#ideas').innerHTML = IDEAS.map(t => `<button class="chip" type="button">${esc(t)}</button>`).join('');
$('#ideas').addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; ideaEl.value = c.textContent; ideaEl.focus(); });
const opcionesForma = [['', 'Sorpréndeme'], ...Object.entries(FORMAS).map(([k, v]) => [k, v.nombre])];
$('#formas').innerHTML = opcionesForma.map(([k, n]) => `<button class="chip" type="button" role="radio" aria-checked="${k === ''}" data-forma="${k}">${esc(n)}</button>`).join('');
$('#formas').addEventListener('click', e => {
  const c = e.target.closest('.chip'); if (!c) return;
  forma = c.dataset.forma;
  $('#formas').querySelectorAll('.chip').forEach(x => x.setAttribute('aria-checked', String(x === c)));
});

function mostrarResultado(d, etiqueta) {
  resultado = d;
  $('#resOrigen').textContent = etiqueta;
  $('#resName').textContent = d.ficha.nombre; $('#resSpec').textContent = d.ficha.descripcion;
  resView.setAttribute('aria-label', 'Ver de cerca: ' + d.ficha.nombre);
  if (resVista) resVista.cambiar(d); else resVista = new Vista(resView, d, { margin: 1.04, alAbrir: () => abrirModal(resultado) });
  marcarTarjeta(resCard);
}

async function pedirIA(idea, formaSel, variacion, anterior) {
  if (!FN_IA) return { error: 'sin_servidor' };
  const ctrl = new AbortController(), reloj = setTimeout(() => ctrl.abort(), 60000);
  try {
    const res = await fetch(FN_IA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
      body: JSON.stringify({ idea, forma: formaSel || null, variacion, anterior }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ficha) return { ficha: data.ficha };
    return { error: data.error || 'error', status: res.status };
  } catch (e) { return { error: 'red' }; }
  finally { clearTimeout(reloj); }
}

async function generar(variacion = 0) {
  const idea = ideaEl.value.trim();
  if (!idea) { estado.textContent = 'Escribe una idea o toca una de las sugerencias.'; ideaEl.focus(); return; }
  if (ocupado) return;
  ocupado = true; crear.disabled = otra.disabled = true; crear.textContent = 'Creando…';
  resView.classList.add('cargando'); estado.textContent = '';
  if (innerWidth <= 900) resCard.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
  pedido = { idea, forma, variacion };
  const r = await pedirIA(idea, forma, variacion, variacion && resultado ? resultado.ficha : null);
  let ficha, etiqueta;
  if (r.ficha) { ficha = r.ficha; etiqueta = 'Hecho con IA'; }
  else {
    ficha = interpretar(idea, forma, variacion); etiqueta = 'Tu idea';
    if (r.status === 429) estado.textContent = 'Por hoy se acabaron los diseños con IA; este lo armé con la versión rápida.';
  }
  const d = registrar('ia-' + Date.now(), ficha, etiqueta);
  mostrarResultado(d, etiqueta);
  agregarMio(d);
  resView.classList.remove('cargando');
  ocupado = false; crear.disabled = otra.disabled = false; crear.textContent = 'Crear diseño';
}
crear.addEventListener('click', () => generar(0));
otra.addEventListener('click', () => {
  if (!pedido) { if (!ideaEl.value.trim()) ideaEl.value = IDEAS[Math.floor(Math.random() * IDEAS.length)]; generar(0); return; }
  ideaEl.value = pedido.idea; generar(pedido.variacion + 1);
});
ideaEl.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) generar(0); });

function cargarMios() { const l = leer(MIOS); return Array.isArray(l) ? l.filter(x => x && x.key && x.ficha).slice(0, 8) : []; }
function agregarMio(d) {
  const l = cargarMios().filter(x => x.key !== d.key);
  l.unshift({ key: d.key, ficha: d.ficha, origen: d.origen });
  guardar(MIOS, l.slice(0, 8)); pintarMios();
}
function pintarMios() {
  const l = cargarMios(), grid = $('#gridMios');
  vaciar(grid);
  $('#mios').hidden = !l.length;
  l.forEach(x => grid.appendChild(tarjeta(registrar(x.key, x.ficha, x.origen), '', { mini: true })));
  marcarTodo();
}

/* ------------------------------------------------------------------ */
/*  Arranque                                                           */
/* ------------------------------------------------------------------ */
const gridCol = $('#gridColeccion');
COLECCION.forEach((f, i) => gridCol.appendChild(tarjeta(registrar(f.id, f, 'Colección'), pad(i + 1))));

const ejemplo = registrar('ejemplo', { nombre: 'Francesa lila con perlas', forma: 'almendra',
  base: { estilo: 'francesa', color1: '#f6dde0', color2: '#b48ae6', color3: '#e8c27a' }, brillo: 'ninguno',
  acento: { dedos: 'anular', estilo: 'glaseado', color1: '#eadcf8', color2: '#ffe3f1', color3: '#ffffff' },
  adornos: [{ tipo: 'perla', dedos: 'todos', posicion: 'linea_francesa', cantidad: 5, tamano: 'chico', color: '#ffffff', material: 'perla' },
    { tipo: 'mono', dedos: 'acentos', posicion: 'cuticula', cantidad: 1, tamano: 'grande', color: '#ffffff', material: 'perla' }] }, 'Ejemplo');
mostrarResultado(ejemplo, 'Ejemplo');
pintarMios();
tic(); setInterval(tic, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tic(); });

// Elección guardada o recibida por enlace
const q = new URLSearchParams(location.search);
const deLink = q.get('f') ? deEnlace(q.get('f')) : null;
const viejo = +q.get('eleccion');
if (deLink || (viejo >= 1 && viejo <= COLECCION.length)) {
  const d = deLink ? registrar('enlace', deLink, 'Enlace') : DIS.get(COLECCION[viejo - 1].id);
  porEnlace = true;
  $('#suya').hidden = false;
  $('#suyaName').textContent = d.ficha.nombre; $('#suyaSpec').textContent = d.ficha.descripcion;
  $('#suyaCard').dataset.key = d.key;
  new Vista($('#suyaCard .view'), d, { margin: 1.03 });
  elegir(d, { guarda: false });
  $('#suyaCard').classList.add('chosen');
  requestAnimationFrame(() => $('#suya').scrollIntoView({ block: 'start' }));
} else {
  const g = leer(CLAVE);
  if (g && g.ficha) elegir(DIS.get(g.key) && mismo(DIS.get(g.key), { ficha: limpiar(g.ficha) }) ? DIS.get(g.key) : registrar(g.key || 'guardado', g.ficha, g.origen || ''), { guarda: false });
  else if (typeof g === 'number' && g >= 1 && g <= COLECCION.length) elegir(DIS.get(COLECCION[g - 1].id)); // formato de la primera versión
}

requestAnimationFrame(ciclo);
window.__unas = { DIS, vistas, motor };
