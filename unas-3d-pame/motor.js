// Motor 3D de uñas: convierte una "ficha" de diseño (JSON) en un set de 5 uñas realistas.
// La ficha la escriben a mano (colección), el generador de cada ronda o la IA.
import * as THREE from './three.min.js';

/* ------------------------------------------------------------------ */
/*  Vocabulario de la ficha                                            */
/* ------------------------------------------------------------------ */
export const FORMAS = {
  almendra:       { nombre: 'Almendra',       len: 1.72, flat: false, ut: .74, prof: s => s < .32 ? 1 : Math.pow(Math.cos((s - .32) / .68 * Math.PI / 2), .72) },
  almendra_larga: { nombre: 'Almendra larga', len: 2.05, flat: false, ut: .76, prof: s => s < .3 ? 1 : Math.pow(Math.cos((s - .3) / .7 * Math.PI / 2), .78) },
  ovalada:        { nombre: 'Ovalada',        len: 1.42, flat: false, ut: .7,  prof: s => s < .48 ? 1 : Math.sqrt(Math.max(0, 1 - ((s - .48) / .52) ** 2)) },
  cuadrada:       { nombre: 'Cuadrada',       len: 1.24, flat: true,  ut: .7,  prof: s => 1 + .04 * s },
  coffin:         { nombre: 'Coffin',         len: 1.92, flat: true,  ut: .76, prof: s => s < .22 ? 1 + .03 * s / .22 : 1.03 - .6 * Math.pow((s - .22) / .78, 1.1) },
  stiletto:       { nombre: 'Stiletto',       len: 2.0,  flat: false, ut: .72, prof: s => s < .26 ? 1 : Math.pow(Math.max(0, 1 - ((s - .26) / .74) ** 1.25), .8) },
};
export const ESTILOS = ['solido', 'degradado', 'aura', 'francesa', 'ojo_de_gato', 'marmol', 'cromo', 'glaseado', 'jelly', 'lechoso'];
export const BRILLOS = ['ninguno', 'fino', 'medio', 'mucho'];
export const DEDOS_ACENTO = ['ninguno', 'anular', 'anular_y_pulgar', 'medio_y_anular', 'alternos'];
export const TIPOS = ['cristal', 'perla', 'corazon', 'mono', 'flor', 'estrella', 'mariposa', 'gota', 'linea_cromada', 'tachuela'];
export const DEDOS = ['todos', 'acentos', 'pulgar', 'indice', 'medio', 'anular', 'menique', 'alternos'];
export const POSICIONES = ['cuticula', 'centro', 'punta', 'linea_francesa', 'disperso', 'vertical'];
export const TAMANOS = ['chico', 'mediano', 'grande'];
export const MATERIALES = ['cristal', 'cromo', 'perla', 'jelly', 'mate', 'dorado'];

const HEX = /^#[0-9a-f]{6}$/i;
const pick = (v, list, d) => list.includes(v) ? v : d;
const hex = (v, d) => typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : d;
const txt = (v, d, n) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : d;

/** Deja cualquier ficha (venga de donde venga) dentro de lo que el motor sabe dibujar. */
export function limpiar(f) {
  f = f && typeof f === 'object' ? f : {};
  const b = f.base || {}, a = f.acento || {};
  const out = {
    nombre: txt(f.nombre, 'Diseño', 48),
    descripcion: txt(f.descripcion, '', 160),
    forma: pick(f.forma, Object.keys(FORMAS), 'almendra'),
    base: { estilo: pick(b.estilo, ESTILOS, 'solido'), color1: hex(b.color1, '#f4b6cc'), color2: hex(b.color2, '#b98ae6'), color3: hex(b.color3, '#ffffff') },
    brillo: pick(f.brillo, BRILLOS, 'ninguno'),
    color_brillo: hex(f.color_brillo, '#ffffff'),
    acento: { dedos: pick(a.dedos, DEDOS_ACENTO, 'ninguno'), estilo: pick(a.estilo, ESTILOS, 'solido'),
      color1: hex(a.color1, '#f4b6cc'), color2: hex(a.color2, '#b98ae6'), color3: hex(a.color3, '#ffffff') },
    adornos: (Array.isArray(f.adornos) ? f.adornos : []).slice(0, 7).map(x => ({
      tipo: pick(x && x.tipo, TIPOS, 'cristal'),
      dedos: pick(x && x.dedos, DEDOS, 'acentos'),
      posicion: pick(x && x.posicion, POSICIONES, 'cuticula'),
      cantidad: Math.max(1, Math.min(9, Math.round(+(x && x.cantidad) || 1))),
      tamano: pick(x && x.tamano, TAMANOS, 'mediano'),
      color: hex(x && x.color, '#ffffff'),
      material: pick(x && x.material, MATERIALES, 'cristal'),
    })),
  };
  if (!out.descripcion) out.descripcion = describir(out);
  return out;
}

const NOMBRE_ESTILO = { solido: 'color liso', degradado: 'degradado', aura: 'aura', francesa: 'francesa', ojo_de_gato: 'ojo de gato',
  marmol: 'mármol', cromo: 'cromo espejo', glaseado: 'glaseado perla', jelly: 'jelly translúcido', lechoso: 'lechoso' };
const NOMBRE_TIPO = { cristal: 'cristales', perla: 'perlas', corazon: 'corazones 3D', mono: 'moños 3D', flor: 'flores 3D', estrella: 'estrellas',
  mariposa: 'mariposas 3D', gota: 'gotas de agua 3D', linea_cromada: 'líneas cromadas 3D', tachuela: 'tachuelas' };
export function describir(f) {
  const partes = [FORMAS[f.forma].nombre, NOMBRE_ESTILO[f.base.estilo] + (f.brillo !== 'ninguno' ? ' con brillo' : '')];
  if (f.acento.dedos !== 'ninguno') partes.push('acento ' + NOMBRE_ESTILO[f.acento.estilo]);
  const t = [...new Set(f.adornos.map(a => NOMBRE_TIPO[a.tipo]))];
  if (t.length) partes.push(t.slice(0, 3).join(', '));
  return partes.join(' · ');
}

/* ------------------------------------------------------------------ */
/*  Utilidades                                                         */
/* ------------------------------------------------------------------ */
export function rng(seed) {
  if (typeof seed === 'string') {
    let h = 2166136261; for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; // mezcla final
    seed = h;
  }
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const Z = new THREE.Vector3(0, 0, 1);
const col = h => new THREE.Color(h);
function mix(a, b, t) { return '#' + col(a).lerp(col(b), t).getHexString(); }
function luz(h) { const c = col(h); return .2126 * c.r + .7152 * c.g + .0722 * c.b; }
function rgba(h, a) { const c = col(h); return `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},${a})`; }

/* ------------------------------------------------------------------ */
/*  Geometría de la uña: curva en C, ápice, orilla libre redondeada    */
/* ------------------------------------------------------------------ */
function buildNail(forma, W, Lf) {
  const S = FORMAS[forma], L = S.len * W * Lf, c = .32 * W;
  const NU = 64, NV = 32, NW = 6;
  const point = (u, v, top) => {
    let y = u * L;
    if (S.flat) y -= W * .08 * Math.pow(Math.abs(v), 5) * Math.pow(u, 14);
    const s = clamp01(y / L);
    const base = y < c ? Math.sqrt(Math.max(0, 1 - ((c - y) / c) ** 2)) : 1;
    const hw = W / 2 * base * S.prof(s);
    const x = v * hw;
    const zb = -.95 * x * x / W - .05 * y * y / W;
    if (!top) return [x, y, zb];
    const apex = Math.exp(-(((u - .38) / .34) ** 2));
    const cut = .35 + .65 * smooth(0, .14, u);
    return [x, y, zb + W * (.026 + .05 * apex) * (1 - .42 * v * v) * cut];
  };
  const us = []; for (let i = 0; i <= NU; i++) us.push((1 - Math.cos(Math.PI * i / NU)) / 2);
  const vOf = j => -1 + 2 * j / NV;
  const pos = [], uv = [], idx = [];
  const sheet = top => {
    const start = pos.length / 3;
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { pos.push(...point(us[i], vOf(j), top)); uv.push(j / NV, us[i]); }
    return start;
  };
  const t0 = sheet(true), b0 = sheet(false);
  const id = (s, i, j) => s + i * (NV + 1) + j;
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
    let a = id(t0, i, j), b = id(t0, i, j + 1), c2 = id(t0, i + 1, j + 1), d = id(t0, i + 1, j);
    idx.push(a, b, c2, a, c2, d);
    a = id(b0, i, j); b = id(b0, i, j + 1); c2 = id(b0, i + 1, j + 1); d = id(b0, i + 1, j);
    idx.push(a, c2, b, a, d, c2);
  }
  // Orilla: anillos entre el borde de arriba y el de abajo, abombados hacia afuera
  const loop = [];
  for (let i = 0; i <= NU; i++) loop.push([i, NV]);
  for (let j = NV - 1; j >= 0; j--) loop.push([NU, j]);
  for (let i = NU - 1; i >= 0; i--) loop.push([i, 0]);
  for (let j = 1; j < NV; j++) loop.push([0, j]);
  const n = loop.length;
  const T = loop.map(([i, j]) => point(us[i], vOf(j), true)), B = loop.map(([i, j]) => point(us[i], vOf(j), false));
  const outward = T.map((p, k) => {
    const a = T[(k - 1 + n) % n], b = T[(k + 1) % n];
    let ox = b[1] - a[1], oy = -(b[0] - a[0]);
    if (Math.hypot(ox, oy) < 1e-7) { ox = p[0]; oy = p[1] - L / 2; }
    const l = Math.hypot(ox, oy) || 1; return [ox / l, oy / l];
  });
  const rings = [loop.map(([i, j]) => id(t0, i, j))];
  for (let r = 1; r < NW; r++) {
    const phi = Math.PI * r / NW, ring = [];
    loop.forEach(([i, j], k) => {
      const t = T[k], b = B[k], h = (t[2] - b[2]) / 2, rad = h * 1.05, o = outward[k];
      ring.push(pos.length / 3);
      pos.push(t[0] + o[0] * rad * Math.sin(phi), t[1] + o[1] * rad * Math.sin(phi), b[2] + h + h * Math.cos(phi));
      uv.push(j / NV, us[i]);
    });
    rings.push(ring);
  }
  rings.push(loop.map(([i, j]) => id(b0, i, j)));
  for (let r = 0; r < NW; r++) for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n, a = rings[r][k], b = rings[r][k2], c2 = rings[r + 1][k2], d = rings[r + 1][k];
    idx.push(a, d, c2, a, c2, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
  const surf = (u, vv) => {
    const e = .008; u = Math.min(1 - e, Math.max(e, u)); const v = vv * 2 - 1;
    const p = V3(point(u, v, true));
    const dx = V3(point(u, Math.min(1, v + e), true)).sub(V3(point(u, Math.max(-1, v - e), true)));
    const dy = V3(point(u + e, v, true)).sub(V3(point(u - e, v, true)));
    return { p, n: dx.cross(dy).normalize() };
  };
  const halfWidth = u => Math.abs(point(u, 1, true)[0]);
  return { geo, surf, halfWidth, L, W, ut: S.ut };
}

/* ------------------------------------------------------------------ */
/*  Texturas pintadas (lienzo: arriba = punta, abajo = cutícula)       */
/* ------------------------------------------------------------------ */
const TW = 256, TH = 512;
const Y = u => TH * (1 - u);
function lienzo(fill) { const c = document.createElement('canvas'); c.width = TW; c.height = TH; const x = c.getContext('2d'); if (fill) { x.fillStyle = fill; x.fillRect(0, 0, TW, TH); } return [c, x]; }
function vgrad(x, stops) { const g = x.createLinearGradient(0, TH, 0, 0); for (const [o, c] of stops) g.addColorStop(o, c); return g; }
function smilePath(x, ut, k, close) {
  x.beginPath();
  if (close) { x.moveTo(0, 0); x.lineTo(TW, 0); }
  for (let i = 0; i <= 48; i++) {
    const vv = close ? 1 - i / 48 : i / 48, yy = Y(ut - k * (2 * vv - 1) ** 2);
    i || close ? x.lineTo(vv * TW, yy) : x.moveTo(vv * TW, yy);
  }
  if (close) x.closePath();
}
const smileU = (ut, k, vv) => ut - k * (2 * vv - 1) ** 2;
const SMILE_K = .17;

/* Lámina de "piel de naranja" muy suave para la capa de brillo (top coat) */
let PEEL = null;
function peel() {
  if (PEEL) return PEEL;
  const N = 128, r = rng(77), h = new Float32Array(N * N);
  for (const [cells, amp] of [[8, 1], [16, .5], [32, .25]]) {
    const g = []; for (let i = 0; i < cells * cells; i++) g.push(r());
    const at = (i, j) => g[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy);
      const sx = smooth(0, 1, fx - ix), sy = smooth(0, 1, fy - iy);
      const v = (at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy;
      h[y * N + x] += v * amp;
    }
  }
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let xx = 0; xx < N; xx++) {
    const dx = h[y * N + (xx + 1) % N] - h[y * N + (xx - 1 + N) % N], dy = h[((y + 1) % N) * N + xx] - h[((y - 1 + N) % N) * N + xx];
    const nx = -dx * 2, ny = -dy * 2, l = Math.hypot(nx, ny, 1), o = (y * N + xx) * 4;
    img.data[o] = (nx / l * .5 + .5) * 255; img.data[o + 1] = (ny / l * .5 + .5) * 255; img.data[o + 2] = (1 / l * .5 + .5) * 255; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  PEEL = new THREE.CanvasTexture(c); PEEL.wrapS = PEEL.wrapT = THREE.RepeatWrapping; PEEL.repeat.set(2, 4);
  return PEEL;
}

/* Valores base (aspereza, metal) y extras del material por estilo */
const BASE_RM = { solido: [.36, 0], degradado: [.36, 0], aura: [.28, .14], francesa: [.36, 0], ojo_de_gato: [.3, 0], marmol: [.34, 0],
  cromo: [.06, 1], glaseado: [.22, .28], jelly: [.08, 0], lechoso: [.42, 0] };

function pintar(look, i, ut, r, brillo, colorBrillo) {
  const { estilo, color1: c1, color2: c2, color3: c3 } = look;
  const [A, ax] = lienzo(c1);
  let R = null, rx = null, N = null, nx = null;
  const rm = () => { if (!R) { const [rr, m] = BASE_RM[estilo]; [R, rx] = lienzo(`rgb(0,${rr * 255 | 0},${m * 255 | 0})`); } return rx; };
  let anisoRot = 0;

  if (estilo === 'solido') {
    ax.fillStyle = vgrad(ax, [[0, mix(c1, '#ffffff', .08)], [.5, c1], [1, mix(c1, '#000000', .04)]]); ax.fillRect(0, 0, TW, TH);
  } else if (estilo === 'jelly') {
    // gel translúcido: más claro en la cutícula, color profundo hacia la punta y un brillo interno
    ax.fillStyle = vgrad(ax, [[0, mix(c1, '#ffffff', .45)], [.35, c1], [.85, c2], [1, mix(c2, '#000000', .12)]]); ax.fillRect(0, 0, TW, TH);
    const g = ax.createRadialGradient(TW * .42, TH * .4, 0, TW * .42, TH * .4, TW * .6);
    g.addColorStop(0, rgba('#ffffff', .32)); g.addColorStop(1, rgba('#ffffff', 0)); ax.fillStyle = g; ax.fillRect(0, 0, TW, TH);
  } else if (estilo === 'degradado') {
    ax.fillStyle = vgrad(ax, [[0, c1], [.3, c1], [.78, c2], [1, c2]]); ax.fillRect(0, 0, TW, TH);
    // grano de esponja del degradado
    for (let k = 0; k < 900; k++) {
      const u = .25 + r() * .6, t = smooth(.3, .78, u);
      ax.fillStyle = rgba(r() < t ? c2 : c1, .18); ax.beginPath(); ax.arc(r() * TW, Y(u), .6 + r() * 1.6, 0, 7); ax.fill();
    }
  } else if (estilo === 'aura') {
    ax.save(); ax.translate(TW * .5, TH * .5); ax.scale(1, 1.85);
    const g = ax.createRadialGradient(0, 0, 0, 0, 0, TW * .56);
    g.addColorStop(0, c3); g.addColorStop(.32, c2); g.addColorStop(.72, rgba(c2, .3)); g.addColorStop(1, rgba(c1, 0));
    ax.fillStyle = g; ax.beginPath(); ax.arc(0, 0, TW * .56, 0, 7); ax.fill(); ax.restore();
  } else if (estilo === 'francesa') {
    ax.fillStyle = vgrad(ax, [[0, mix(c1, '#ffffff', .1)], [1, c1]]); ax.fillRect(0, 0, TW, TH);
    const fg = ax.createLinearGradient(0, 0, 0, Y(ut - SMILE_K)); fg.addColorStop(0, mix(c2, '#000000', .12)); fg.addColorStop(1, c2);
    ax.fillStyle = fg; smilePath(ax, ut, SMILE_K, true); ax.fill();
    if (c3 !== c2) {
      ax.strokeStyle = c3; ax.lineWidth = 5; smilePath(ax, ut, SMILE_K, false); ax.stroke();
      const x = rm(); x.strokeStyle = 'rgb(0,40,255)'; x.lineWidth = 7; smilePath(x, ut, SMILE_K, false); x.stroke();
    }
  } else if (estilo === 'ojo_de_gato') {
    ax.fillStyle = vgrad(ax, [[0, mix(c1, '#ffffff', .06)], [1, mix(c1, '#000000', .25)]]); ax.fillRect(0, 0, TW, TH);
    const ang = -.5 + (i - 2) * .06, cy = TH * (.5 + (i - 2) * .025);
    anisoRot = Math.PI / 2 + ang;
    const band = (x, stops) => {
      x.save(); x.translate(TW * .5, cy); x.rotate(ang);
      const g = x.createLinearGradient(0, -TH * .2, 0, TH * .2); for (const [o, cc] of stops) g.addColorStop(o, cc);
      x.fillStyle = g; x.fillRect(-TW * 2, -TH * .2, TW * 4, TH * .4); x.restore();
    };
    band(ax, [[0, rgba(c2, 0)], [.36, rgba(c2, .55)], [.5, mix(c2, '#ffffff', .35)], [.58, c3], [.7, rgba(c3, .3)], [1, rgba(c3, 0)]]);
    band(rm(), [[0, 'rgba(0,40,230,0)'], [.4, 'rgba(0,40,230,.7)'], [.54, 'rgba(0,30,250,1)'], [.7, 'rgba(0,40,230,.5)'], [1, 'rgba(0,40,230,0)']]);
    const rr = rng(600 + i);
    for (let k = 0; k < 360; k++) {
      const along = rr() * 2 - 1, across = (rr() + rr() + rr() - 1.5) * .45;
      const px = TW * .5 + Math.cos(ang) * along * TW * 1.2 - Math.sin(ang) * across * TH * .4;
      const py = cy + Math.sin(ang) * along * TW * 1.2 + Math.cos(ang) * across * TH * .4, rad = .6 + rr() * 1.3;
      ax.fillStyle = k % 3 ? mix(c3, '#ffffff', .5) : '#ffffff'; ax.beginPath(); ax.arc(px, py, rad, 0, 7); ax.fill();
      rx.fillStyle = 'rgb(0,15,255)'; rx.beginPath(); rx.arc(px, py, rad + .4, 0, 7); rx.fill();
    }
  } else if (estilo === 'marmol') {
    ax.fillStyle = vgrad(ax, [[0, mix(c1, '#ffffff', .12)], [1, c1]]); ax.fillRect(0, 0, TW, TH);
    const vein = (x, color, w, alpha) => {
      x.strokeStyle = color; x.globalAlpha = alpha; x.lineWidth = w; x.lineCap = 'round';
      let px = r() * TW, py = TH * (.15 + r() * .7), a = r() * 6.28;
      x.beginPath(); x.moveTo(px, py);
      for (let s = 0; s < 14; s++) { a += (r() - .5) * 1.1; const nx2 = px + Math.cos(a) * 28, ny2 = py + Math.sin(a) * 28; x.quadraticCurveTo((px + nx2) / 2 + (r() - .5) * 18, (py + ny2) / 2 + (r() - .5) * 18, nx2, ny2); px = nx2; py = ny2; }
      x.stroke(); x.globalAlpha = 1;
    };
    for (let k = 0; k < 4; k++) vein(ax, rgba(c2, 1), 10 + r() * 12, .08);
    for (let k = 0; k < 5; k++) vein(ax, c2, 1.2 + r() * 2.2, .55 + r() * .3);
    // venas metálicas del color 3 (mismo trazo en color y en metal)
    for (let k = 0; k < 2; k++) {
      const seed = r() * 1e9 | 0;
      const draw = (x, color, w, rnd) => { x.strokeStyle = color; x.lineWidth = w; x.lineCap = 'round';
        let px = rnd() * TW, py = TH * (.15 + rnd() * .7), a = rnd() * 6.28; x.beginPath(); x.moveTo(px, py);
        for (let s = 0; s < 10; s++) { a += (rnd() - .5) * 1.1; const qx = px + Math.cos(a) * 26, qy = py + Math.sin(a) * 26; x.lineTo(qx, qy); px = qx; py = qy; }
        x.stroke(); };
      draw(ax, c3, 2.4, rng(seed)); draw(rm(), 'rgb(0,35,255)', 3.4, rng(seed));
    }
  } else if (estilo === 'cromo') {
    ax.fillStyle = vgrad(ax, [[0, mix(c1, '#ffffff', .15)], [1, c1]]); ax.fillRect(0, 0, TW, TH);
  } else if (estilo === 'glaseado') {
    ax.fillStyle = vgrad(ax, [[0, c1], [1, mix(c1, '#ffffff', .12)]]); ax.fillRect(0, 0, TW, TH);
    const g = ax.createRadialGradient(TW * .4, TH * .45, 0, TW * .4, TH * .45, TH * .5);
    g.addColorStop(0, rgba(c2, .35)); g.addColorStop(1, rgba(c2, 0)); ax.fillStyle = g; ax.fillRect(0, 0, TW, TH);
  } else if (estilo === 'lechoso') {
    ax.fillStyle = vgrad(ax, [[0, mix(c1, '#ffffff', .25)], [1, mix(c1, '#ffffff', .05)]]); ax.fillRect(0, 0, TW, TH);
  }

  // Glitter: hojuelas con color, metal y normal propias
  const cuantos = { ninguno: 0, fino: 240, medio: 560, mucho: 1150 }[brillo] || 0;
  if (cuantos) {
    const x = rm();
    [N, nx] = lienzo('rgb(128,128,255)');
    const haciaPunta = estilo === 'degradado' || estilo === 'francesa' || estilo === 'jelly';
    for (let k = 0; k < cuantos; k++) {
      let u = r();
      if (haciaPunta) u = 1 - Math.pow(r(), 1.8) * .85;
      if (haciaPunta && r() < .25) u = r();
      const px = r() * TW, py = Y(u), s = 1.1 + r() * 1.9, rot = r() * 3;
      const th = r() * .7, ph = r() * 6.28, nn = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
      const tint = r() < .7 ? colorBrillo : mix(colorBrillo, '#ffffff', .6);
      for (const [cx, fill] of [[ax, tint], [x, 'rgb(0,22,255)'], [nx, `rgb(${(nn[0] * .5 + .5) * 255 | 0},${(nn[1] * .5 + .5) * 255 | 0},${(nn[2] * .5 + .5) * 255 | 0})`]]) {
        cx.save(); cx.translate(px, py); cx.rotate(rot); cx.fillStyle = fill; cx.fillRect(-s / 2, -s / 2, s, s); cx.restore();
      }
    }
  }
  return { A, R, N, anisoRot };
}

function materialUña(look, i, ut, r, brillo, colorBrillo, anis) {
  const { A, R, N, anisoRot } = pintar(look, i, ut, r, brillo, colorBrillo);
  const tex = (c, color) => { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anis; return t; };
  const [rough, metal] = BASE_RM[look.estilo];
  const p = { map: tex(A, true), roughness: rough, metalness: metal, clearcoat: 1, clearcoatRoughness: .025,
    clearcoatNormalMap: peel(), clearcoatNormalScale: new THREE.Vector2(.07, .07) };
  if (R) { const t = tex(R, false); Object.assign(p, { roughnessMap: t, metalnessMap: t, roughness: 1, metalness: 1 }); }
  if (N) { p.normalMap = tex(N, false); p.normalScale = new THREE.Vector2(1, 1); }
  const e = look.estilo;
  if (e === 'aura') Object.assign(p, { iridescence: .45, iridescenceIOR: 1.4 });
  if (e === 'glaseado') Object.assign(p, { iridescence: 1, iridescenceIOR: 1.42, iridescenceThicknessMinimum: 150, iridescenceThicknessMaximum: 420, sheen: .5, sheenColor: col(look.color2) });
  if (e === 'ojo_de_gato') Object.assign(p, { anisotropy: .3, anisotropyRotation: anisoRot, iridescence: .3 });
  // jelly sin transmisión: así los adornos transparentes de encima (gotas, cristal) siguen viendo la uña
  if (e === 'jelly') Object.assign(p, { sheen: .35, sheenColor: col(mix(look.color1, '#ffffff', .6)), specularIntensity: 1, ior: 1.6 });
  if (e === 'lechoso') Object.assign(p, { sheen: .7, sheenColor: col('#ffffff') });
  if (e === 'cromo') Object.assign(p, { clearcoatRoughness: .02, envMap: ENV_CROMO, envMapIntensity: 1.15 });
  const m = new THREE.MeshPhysicalMaterial(p);
  return m;
}

/* ------------------------------------------------------------------ */
/*  Adornos: geometrías y materiales compartidos                       */
/* ------------------------------------------------------------------ */
const MATS = {}, GEO = {};
let ENV_CROMO = null; // estudio más claro solo para los espejos (cromo y cristales)
const cached = (k, f) => MATS[k] || (MATS[k] = f());
const crystalMat = tint => cached('cr' + tint, () => new THREE.MeshPhysicalMaterial({
  color: mix(tint, '#ffffff', .25), metalness: 1, roughness: .02, flatShading: true, clearcoat: .6, envMap: ENV_CROMO,
  iridescence: 1, iridescenceIOR: 2, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 900, envMapIntensity: 1.25 }));
const pearlMat = tint => cached('pe' + tint, () => new THREE.MeshPhysicalMaterial({
  color: mix(tint, '#fff6f2', .55), roughness: .2, metalness: .08, clearcoat: 1, clearcoatRoughness: .08,
  iridescence: .65, iridescenceIOR: 1.5, iridescenceThicknessMinimum: 250, iridescenceThicknessMaximum: 520, sheen: .6, sheenColor: col('#ffd9ec') }));
const chromeMat = tint => cached('ch' + tint, () => new THREE.MeshPhysicalMaterial({ color: mix(tint, '#ffffff', .2), metalness: 1, roughness: .06, clearcoat: .5, envMap: ENV_CROMO, envMapIntensity: 1.1 }));
const jellyMat = tint => cached('je' + tint, () => new THREE.MeshPhysicalMaterial({
  color: tint, roughness: .14, clearcoat: 1, clearcoatRoughness: .03, sheen: .3, sheenColor: col('#ffffff'), transmission: .25, thickness: .3, attenuationColor: col(tint), attenuationDistance: .6 }));
const matteMat = tint => cached('ma' + tint, () => new THREE.MeshPhysicalMaterial({ color: tint, roughness: .62, sheen: .8, sheenColor: col('#ffffff') }));
const petalMat = (tint, kind) => cached('pt' + kind + tint, () => new THREE.MeshPhysicalMaterial({
  color: tint, roughness: kind === 'mate' ? .55 : .3, clearcoat: kind === 'mate' ? 0 : .8, clearcoatRoughness: .08, sheen: 1, sheenColor: col('#ffffff'), vertexColors: true,
  ...(kind === 'perla' ? { iridescence: .5, iridescenceIOR: 1.5 } : {}) }));
const dropMat = () => cached('drop', () => new THREE.MeshPhysicalMaterial({
  color: '#ffffff', transmission: 1, roughness: 0, ior: 1.36, thickness: .7, clearcoat: 1, specularIntensity: 1, envMapIntensity: 2.4 }));
const wingMat = (tint, kind) => cached('wi' + kind + tint, () => kind === 'cromo' || kind === 'dorado' ? chromeMat(kind === 'dorado' ? '#e8c27a' : tint) : new THREE.MeshPhysicalMaterial({
  color: tint, roughness: .12, metalness: .15, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 600,
  transmission: kind === 'cristal' ? .5 : 0, thickness: .1, side: THREE.DoubleSide }));
function matFor(kind, tint) {
  if (kind === 'cromo') return chromeMat(tint);
  if (kind === 'dorado') return chromeMat('#e8c27a');
  if (kind === 'perla') return pearlMat(tint);
  if (kind === 'mate') return matteMat(tint);
  if (kind === 'cristal') return cached('gl' + tint, () => new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0, transmission: .85, thickness: .5, ior: 1.5, clearcoat: 1, attenuationColor: col(tint), attenuationDistance: .5, envMapIntensity: 1.6 }));
  return jellyMat(tint);
}

function normalizar(g, width = 1, zk = 1) {
  g.computeBoundingBox(); const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2);
  const k = width / (b.max.x - b.min.x); g.scale(k, k, k * zk); g.computeVertexNormals(); return g;
}
const gemGeo = () => GEO.gem || (GEO.gem = (() => {
  const pts = [[.001, -.42], [1, -.02], [1, .05], [.84, .17], [.58, .27], [.001, .27]].map(([a, b]) => new THREE.Vector2(a, b));
  const g = new THREE.LatheGeometry(pts, 12); g.rotateX(Math.PI / 2); return g;
})());
const sphereGeo = () => GEO.sphere || (GEO.sphere = new THREE.SphereGeometry(1, 32, 22));
const domeGeo = () => GEO.dome || (GEO.dome = (() => { const g = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2); g.rotateX(Math.PI / 2); return g; })());
const heartGeo = () => GEO.heart || (GEO.heart = (() => {
  const s = new THREE.Shape(); s.moveTo(0, -.95);
  s.bezierCurveTo(-.25, -.68, -1, -.3, -1, .22); s.bezierCurveTo(-1, .72, -.42, .92, 0, .5);
  s.bezierCurveTo(.42, .92, 1, .72, 1, .22); s.bezierCurveTo(1, -.3, .25, -.68, 0, -.95);
  return normalizar(new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelThickness: .4, bevelSize: .24, bevelSegments: 10, curveSegments: 32 }), 1, .8);
})());
const starGeo = () => GEO.star || (GEO.star = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .46 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return normalizar(new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelThickness: .26, bevelSize: .12, bevelSegments: 6 }), 1, .9);
})());
const bowGeo = () => GEO.bow || (GEO.bow = (() => {
  const loopR = new THREE.Shape(); loopR.moveTo(.06, .03);
  loopR.bezierCurveTo(.42, .66, 1.06, .66, 1.03, .12); loopR.bezierCurveTo(1.0, -.38, .5, -.44, .06, -.07);
  const tailR = new THREE.Shape(); tailR.moveTo(.05, -.1);
  tailR.quadraticCurveTo(.3, -.42, .54, -.96); tailR.lineTo(.38, -.87); tailR.lineTo(.27, -1.02); tailR.quadraticCurveTo(.12, -.52, -.04, -.14);
  const mirror = s => new THREE.Shape(s.getPoints(28).map(p => new THREE.Vector2(-p.x, p.y)).reverse());
  const knot = new THREE.Shape(); knot.absellipse(0, -.02, .19, .23, 0, Math.PI * 2, false, 0);
  const ex = (shapes, d, bt, bs) => { const g = new THREE.ExtrudeGeometry(shapes, { depth: d, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 7, curveSegments: 28 }); g.translate(0, 0, -d / 2); return g; };
  return { loops: ex([loopR, mirror(loopR)], .04, .17, .1), tails: ex([tailR, mirror(tailR)], .02, .08, .05), knot: ex([knot], .06, .15, .08) };
})());
const petalGeo = () => GEO.petal || (GEO.petal = (() => {
  const g = new THREE.SphereGeometry(1, 28, 18); g.scale(.5, .3, .15); g.translate(.5, 0, 0);
  const p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const t = smooth(0, .75, p.getX(i)); c.push(1, .55 + .45 * t, .72 + .28 * t); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
})());
const wingGeo = side => GEO['wing' + side] || (GEO['wing' + side] = (() => {
  const up = new THREE.Shape(); up.moveTo(0, .02); up.bezierCurveTo(.25, .5, .95, .85, 1.0, .42); up.bezierCurveTo(1.04, .1, .5, -.02, 0, .02);
  const lo = new THREE.Shape(); lo.moveTo(0, -.02); lo.bezierCurveTo(.3, -.08, .78, -.2, .7, -.6); lo.bezierCurveTo(.6, -.86, .18, -.5, 0, -.02);
  const shapes = side > 0 ? [up, lo] : [up, lo].map(sh => new THREE.Shape(sh.getPoints(24).map(p => new THREE.Vector2(-p.x, p.y)).reverse()));
  return new THREE.ExtrudeGeometry(shapes, { depth: .015, bevelEnabled: true, bevelThickness: .03, bevelSize: .025, bevelSegments: 3, curveSegments: 24 });
})());
const bodyGeo = () => GEO.body || (GEO.body = (() => { const g = new THREE.CapsuleGeometry(.07, .7, 6, 12); return g; })());

function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; }
const PIEZA = {
  cristal: (s, a) => { const m = mesh(gemGeo(), crystalMat(a.color)); m.scale.setScalar(s); m.userData.lift = 0; return m; },
  perla: (s, a) => { const m = mesh(sphereGeo(), pearlMat(a.color)); m.scale.setScalar(s); m.userData.lift = s * .45; return m; },
  tachuela: (s, a) => { const m = mesh(sphereGeo(), a.material === 'dorado' ? chromeMat('#e8c27a') : chromeMat(a.color)); m.scale.set(s, s, s * .7); m.userData.lift = s * .2; return m; },
  corazon: (s, a) => { const m = mesh(heartGeo(), matFor(a.material, a.color)); m.scale.setScalar(s); m.userData.lift = s * .12; return m; },
  estrella: (s, a) => { const m = mesh(starGeo(), matFor(a.material, a.color)); m.scale.setScalar(s); m.userData.lift = s * .1; return m; },
  mono: (s, a) => {
    const g = bowGeo(), grp = new THREE.Group(), mt = matFor(a.material, a.color);
    for (const [geo, z] of [[g.tails, -.05], [g.loops, 0], [g.knot, .1]]) { const m = mesh(geo, mt); m.position.z = z; grp.add(m); }
    const k = s / 2.0; grp.scale.set(k, k, k * .85); grp.userData.lift = .1 * k; return grp;
  },
  flor: (s, a) => {
    const grp = new THREE.Group(), m = petalMat(a.color, a.material);
    for (let i = 0; i < 5; i++) { const piv = new THREE.Group(); piv.rotation.z = i * Math.PI * 2 / 5 + Math.PI / 2; const p = mesh(petalGeo(), m); p.rotation.y = -.26; p.position.z = .04; piv.add(p); grp.add(piv); }
    const center = mesh(gemGeo(), crystalMat(luz(a.color) > .8 ? '#ffc8de' : '#ffffff')); center.scale.setScalar(.22); center.position.z = .12; grp.add(center);
    grp.scale.setScalar(s / 2); grp.userData.lift = s * .03; return grp;
  },
  mariposa: (s, a) => {
    const grp = new THREE.Group(), mt = wingMat(a.color, a.material);
    for (const side of [1, -1]) { const piv = new THREE.Group(); piv.rotation.y = -side * .38; piv.add(mesh(wingGeo(side), mt)); grp.add(piv); }
    const body = mesh(bodyGeo(), chromeMat('#3a2b3a')); body.position.z = .05; grp.add(body);
    grp.scale.setScalar(s / 2); grp.userData.lift = s * .06; return grp;
  },
  gota: (s, a, r) => { const m = mesh(domeGeo(), dropMat()); m.castShadow = false; m.scale.set(s, s * (1 + r() * .25), s * .72); m.userData.lift = -s * .04; return m; },
};
const TAM = {
  cristal: [.06, .09, .13], perla: [.035, .055, .08], tachuela: [.035, .05, .07], corazon: [.22, .34, .48], estrella: [.18, .28, .4],
  mono: [.45, .7, .92], flor: [.3, .46, .66], mariposa: [.4, .58, .8], gota: [.06, .09, .13], linea_cromada: [.012, .017, .024],
};

function place(nail, obj, u, vv, spin = 0) {
  const { p, n } = nail.surf(u, vv);
  obj.position.copy(p).addScaledVector(n, obj.userData.lift || 0);
  obj.quaternion.setFromUnitVectors(Z, n).multiply(new THREE.Quaternion().setFromAxisAngle(Z, spin));
  nail.group.add(obj); return obj;
}

/* Líneas cromadas 3D (gel en relieve) que siguen la superficie */
function chromeLines(nail, a, r, count, own) {
  const mt = a.material === 'dorado' ? chromeMat('#e8c27a') : a.material === 'cromo' || a.material === 'cristal' ? chromeMat(a.color) : matFor(a.material, a.color);
  const rad = TAM.linea_cromada[TAMANOS.indexOf(a.tamano)] * nail.W;
  for (let k = 0; k < Math.min(count, 4); k++) {
    const u0 = .16 + r() * .2, u1 = .72 + r() * .18, amp = .18 + r() * .18, ph = r() * 6.28, off = (r() - .5) * .3, freq = 1.2 + r() * 1.2;
    const pts = [];
    for (let s = 0; s <= 40; s++) {
      const t = s / 40, u = u0 + (u1 - u0) * t, hw = nail.halfWidth(u) / (nail.W / 2);
      const vv = .5 + (off + Math.sin(ph + t * Math.PI * freq) * amp) * Math.min(1, hw) * .9;
      const { p, n } = nail.surf(u, Math.min(.92, Math.max(.08, vv)));
      pts.push(p.addScaledVector(n, rad * .55));
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, rad, 10, false);
    own.push(geo);
    const m = mesh(geo, mt); nail.group.add(m);
    for (const end of [pts[0], pts[pts.length - 1]]) { const cap = mesh(sphereGeo(), mt); cap.scale.setScalar(rad); cap.position.copy(end); nail.group.add(cap); }
  }
}

const FINGERS = [
  { W: 1.14, Lf: .9,   x: -2.4,  y: -.82, rz: .6 },
  { W: .93,  Lf: 1,    x: -1.13, y: .1,   rz: .12 },
  { W: .98,  Lf: 1.05, x: .02,   y: .42,  rz: 0 },
  { W: .92,  Lf: 1,    x: 1.13,  y: .18,  rz: -.1 },
  { W: .76,  Lf: .88,  x: 2.15,  y: -.36, rz: -.24 },
];
const NOMBRE_DEDO = ['pulgar', 'indice', 'medio', 'anular', 'menique'];
function acentos(f) { return { ninguno: [], anular: [3], anular_y_pulgar: [0, 3], medio_y_anular: [2, 3], alternos: [1, 3] }[f.acento.dedos] || []; }
function dedosDe(a, acc) {
  if (a.dedos === 'todos') return [0, 1, 2, 3, 4];
  if (a.dedos === 'acentos') return acc.length ? acc : [3];
  if (a.dedos === 'alternos') return [1, 3];
  const i = NOMBRE_DEDO.indexOf(a.dedos); return i >= 0 ? [i] : [3];
}

function decorar(nail, a, r, own, francesa) {
  const kind = a.tipo, sz = TAM[kind] ? TAM[kind][TAMANOS.indexOf(a.tamano)] * nail.W : .07;
  if (kind === 'linea_cromada') return chromeLines(nail, a, r, a.cantidad, own);
  const n = a.cantidad, items = [];
  const big = ['corazon', 'mono', 'flor', 'mariposa', 'estrella'].includes(kind);
  const fit = (u, s) => Math.min(s, nail.halfWidth(u) * (big ? 1.5 : .8));
  const spin = () => big ? (r() - .5) * .5 : r() * 6;
  const P = a.posicion;
  if (P === 'disperso' || kind === 'gota' && P !== 'vertical') {
    const placed = [];
    for (let tries = 0; placed.length < n && tries < 300; tries++) {
      const u = .16 + r() * .68, hw = nail.halfWidth(u);
      const s = Math.min(sz * (kind === 'gota' ? .7 + r() * .6 : 1), hw * .6);
      if (s < sz * .35) continue;
      const vv = .5 + (r() * 2 - 1) * Math.max(0, (hw - s * 1.1) / hw) * .5;
      const { p } = nail.surf(u, vv);
      if (placed.some(q => q.p.distanceTo(p) < q.s + s + .02)) continue;
      placed.push({ p, s }); items.push([u, vv, s]);
    }
  } else if (P === 'linea_francesa') {
    const ut = francesa ? nail.ut : nail.ut - .04, m = Math.max(n, 3);
    for (let k = 0; k < m; k++) { const vv = .14 + .72 * k / (m - 1); items.push([smileU(ut, SMILE_K, vv) - .015, vv, Math.min(sz, nail.halfWidth(.6) * .22)]); }
  } else if (P === 'vertical') {
    for (let k = 0; k < n; k++) { const u = n === 1 ? .5 : .24 + .5 * k / (n - 1); items.push([u, .5, fit(u, sz * (1 - .25 * k / Math.max(1, n - 1)))]); }
  } else {
    const u0 = P === 'cuticula' ? .2 + (big ? sz * .45 : 0) : P === 'punta' ? Math.min(.8, nail.ut + .02) : .5;
    if (n === 1) items.push([u0, .5, fit(u0, sz)]);
    else if (big) { for (let k = 0; k < Math.min(n, 3); k++) { const u = u0 + (k - (Math.min(n, 3) - 1) / 2) * sz * .9 / nail.L; items.push([u, .5 + (k % 2 ? .12 : -.08), fit(u, sz * (k ? .7 : 1))]); } }
    else if (n <= 3) { for (let k = 0; k < n; k++) { const vv = .5 + (k - (n - 1) / 2) * .22; items.push([u0, vv, fit(u0, sz)]); } }
    else {
      items.push([u0, .5, fit(u0, sz * 1.15)]);
      for (let k = 1; k < n; k++) { const ang = (k - 1) / (n - 1) * Math.PI * 2 + .4, d = sz * 1.9 * (1 + .25 * (k % 2)); items.push([u0 + Math.sin(ang) * d / nail.L, .5 + Math.cos(ang) * d / nail.W, fit(u0, sz * (.5 + r() * .35))]); }
    }
  }
  for (const [u, vv, s] of items) {
    if (u < .08 || u > .95 || vv < .06 || vv > .94) continue;
    place(nail, PIEZA[kind](s, a, r), u, vv, spin());
  }
}

/* ------------------------------------------------------------------ */
/*  Estudio de foto (reflejos tipo softbox)                            */
/* ------------------------------------------------------------------ */
function estudio(pared = '#8c8284') {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 14, 20), new THREE.MeshBasicMaterial({ color: col(pared), side: THREE.BackSide }));
  s.add(room);
  const panel = (w, h, pos, intensity, tint = '#ffffff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col(tint).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(9, 5, [0, 6.8, 1], 3.2);            // cenital
  panel(1.4, 9, [-8, 1, 2], 5);             // tira izquierda
  panel(1.4, 9, [8, 1, -1], 3.4, '#fff2f6');// tira derecha
  panel(4, 4, [-3.5, 3, 8], 4.2);           // caja de luz principal
  panel(8, 2, [0, -6.5, 4], 1.3, '#ffe9ee');// rebote del piso
  panel(7, 5, [-2.5, -1.5, 9.5], 1.5, '#fff3f6'); // reflector frontal (lo que ve el cromo)
  panel(3, 6, [4.5, 1.5, 9], 2.2);          // segundo reflector frontal
  return s;
}

/* ------------------------------------------------------------------ */
/*  Motor                                                              */
/* ------------------------------------------------------------------ */
export class Motor {
  constructor() {
    const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    gl.setPixelRatio(1);
    gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl = gl;
    const pm = new THREE.PMREMGenerator(gl);
    this.env = pm.fromScene(estudio(), .02).texture;
    ENV_CROMO = pm.fromScene(estudio('#cdc2c5'), .02).texture; pm.dispose();
    this.anis = Math.min(8, gl.capabilities.getMaxAnisotropy());
  }

  /** Arma la escena de un diseño. Devuelve un objeto con scene, pivot, size y dispose(). */
  armar(ficha, seed = 'x') {
    const f = limpiar(ficha), r = rng(seed + JSON.stringify(f));
    const scene = new THREE.Scene(); scene.environment = this.env;
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-2.4, 4, 7);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 4;
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 3.4, bottom: -3.4, near: .5, far: 20 });
    key.shadow.bias = -.0004; key.shadow.normalBias = .012;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xfff0f5, .35); fill.position.set(4, -1, 4); scene.add(fill);
    const own = [];
    const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: .13 }));
    back.position.z = -.75; back.receiveShadow = true; scene.add(back); own.push(back.geometry, back.material);

    const set = new THREE.Group(), acc = acentos(f);
    FINGERS.forEach((fg, i) => {
      const nail = buildNail(f.forma, fg.W, fg.Lf);
      const look = acc.includes(i) ? f.acento : f.base;
      const mat = materialUña(look, i, nail.ut, r, f.brillo, f.color_brillo, this.anis);
      const m = mesh(nail.geo, mat);
      own.push(nail.geo, mat, ...['map', 'roughnessMap', 'normalMap'].map(k => mat[k]).filter(Boolean));
      nail.group = new THREE.Group(); nail.group.add(m);
      for (const a of f.adornos) if (dedosDe(a, acc).includes(i)) decorar(nail, a, r, own, look.estilo === 'francesa');
      nail.group.position.set(fg.x, fg.y - nail.L * .5, 0);
      nail.group.rotation.set(-.12, 0, fg.rz);
      set.add(nail.group);
    });
    const box = new THREE.Box3().setFromObject(set), center = box.getCenter(new THREE.Vector3());
    set.position.sub(center);
    const pivot = new THREE.Group(); pivot.add(set); scene.add(pivot);
    return { ficha: f, scene, pivot, size: box.getSize(new THREE.Vector3()),
      dispose: () => { for (const o of own) o && o.dispose && o.dispose(); key.shadow.dispose(); } };
  }

  /** Dibuja una escena en un <canvas> 2D. Todas las tarjetas comparten un solo WebGL:
   *  se pinta en la esquina del lienzo compartido y se copia, sin cambiarle el tamaño a cada rato. */
  dibujar(obra, cam, canvas, ctx) {
    const gl = this.gl, el = gl.domElement, w = canvas.width, h = canvas.height;
    if (el.width < w || el.height < h) gl.setSize(Math.max(el.width, w), Math.max(el.height, h), false);
    gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h); gl.setScissorTest(true);
    gl.render(obra.scene, cam);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(el, 0, el.height - h, w, h, 0, 0, w, h);
  }
  /** Libera el lienzo grande (por ejemplo al cerrar la vista de cerca). */
  reducir() { this.gl.setSize(1, 1, false); }
}

export function encuadrar(cam, size, aspect, margin = 1.06) {
  cam.aspect = aspect;
  const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const dist = Math.max(size.y / 2 / t, size.x / 2 / (t * aspect)) * margin + size.z * .5;
  cam.position.set(0, dist * .1, dist); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  return dist;
}
export { THREE };
