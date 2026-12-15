// Diseños: colección fija, generador de cada ronda (cambia cada 4 días) e intérprete rápido de ideas.
import { limpiar, rng, FORMAS } from './motor.js';

/* ------------------------------------------------------------------ */
/*  Colección (los 6 originales + 6 nuevos)                            */
/* ------------------------------------------------------------------ */
const A = (tipo, dedos, posicion, cantidad, tamano, color, material = 'cristal') => ({ tipo, dedos, posicion, cantidad, tamano, color, material });
const SIN = { dedos: 'ninguno', estilo: 'solido', color1: '#ffffff', color2: '#ffffff', color3: '#ffffff' };

export const COLECCION = [
  { id: 'c1', nombre: 'Aura cromada', forma: 'almendra',
    descripcion: 'Almendra · aura rosa y lila con brillo fino · anular cromado con cristales',
    base: { estilo: 'aura', color1: '#f7c9dd', color2: '#c38bea', color3: '#fff4fb' }, brillo: 'fino', color_brillo: '#ffffff',
    acento: { dedos: 'anular', estilo: 'cromo', color1: '#f6c3de', color2: '#ffffff', color3: '#ffffff' },
    adornos: [A('cristal', 'acentos', 'cuticula', 5, 'mediano', '#ffffff'), A('corazon', 'medio', 'cuticula', 1, 'chico', '#f4a6cb', 'perla')] },
  { id: 'c2', nombre: 'Francesa morada con perlas', forma: 'cuadrada',
    descripcion: 'Cuadrada corta · base nude rosa, punta morada y filo dorado · perlas en la línea',
    base: { estilo: 'francesa', color1: '#f6d5dc', color2: '#8e5bc9', color3: '#e8c27a' }, brillo: 'ninguno', color_brillo: '#ffffff',
    acento: SIN, adornos: [A('perla', 'todos', 'linea_francesa', 5, 'chico', '#ffffff', 'perla')] },
  { id: 'c3', nombre: 'Jardín 3D', forma: 'ovalada',
    descripcion: 'Ovalada · rosa lechoso que pasa a rosa intenso · flores y mariposa 3D',
    base: { estilo: 'lechoso', color1: '#f8dbe6', color2: '#ffffff', color3: '#ffffff' }, brillo: 'ninguno', color_brillo: '#ffffff',
    acento: { dedos: 'medio_y_anular', estilo: 'degradado', color1: '#f8dbe6', color2: '#e57fb8', color3: '#ffffff' },
    adornos: [A('flor', 'acentos', 'centro', 1, 'grande', '#ff8fc0', 'jelly'), A('mariposa', 'indice', 'centro', 1, 'mediano', '#a77bf0', 'cristal'),
      A('perla', 'menique', 'cuticula', 3, 'chico', '#ffffff', 'perla')] },
  { id: 'c4', nombre: 'Gotas de cristal', forma: 'stiletto',
    descripcion: 'Stiletto · degradado jelly de rosa a morado · gotas de agua 3D transparentes',
    base: { estilo: 'jelly', color1: '#f0a8d8', color2: '#8f45c9', color3: '#ffffff' }, brillo: 'fino', color_brillo: '#ffd6f2',
    acento: SIN, adornos: [A('gota', 'todos', 'disperso', 4, 'grande', '#ffffff'), A('cristal', 'medio', 'cuticula', 1, 'chico', '#ffffff')] },
  { id: 'c5', nombre: 'Moños coquette', forma: 'coffin',
    descripcion: 'Coffin · rosa bebé con mármol blanco y oro · moños 3D y corazón jelly',
    base: { estilo: 'solido', color1: '#f5a9c9', color2: '#ffffff', color3: '#ffffff' }, brillo: 'ninguno', color_brillo: '#ffffff',
    acento: { dedos: 'anular_y_pulgar', estilo: 'marmol', color1: '#fbeef3', color2: '#d8a5c4', color3: '#e8c27a' },
    adornos: [A('mono', 'acentos', 'cuticula', 1, 'grande', '#e0558f', 'jelly'), A('corazon', 'medio', 'centro', 1, 'mediano', '#d6336c', 'jelly'),
      A('perla', 'indice', 'cuticula', 1, 'chico', '#ffffff', 'perla')] },
  { id: 'c6', nombre: 'Ojo de gato galaxia', forma: 'almendra_larga',
    descripcion: 'Almendra larga · ciruela con brillo magnético morado · líneas cromadas y estrella',
    base: { estilo: 'ojo_de_gato', color1: '#2a1840', color2: '#b77bff', color3: '#ffd6ff' }, brillo: 'ninguno', color_brillo: '#ffffff',
    acento: SIN, adornos: [A('linea_cromada', 'alternos', 'centro', 2, 'mediano', '#efe2ff', 'cromo'), A('estrella', 'medio', 'cuticula', 1, 'mediano', '#ffffff', 'cromo'),
      A('cristal', 'menique', 'cuticula', 1, 'chico', '#ffffff')] },
  { id: 'c7', nombre: 'Mariposas lila', forma: 'almendra',
    descripcion: 'Almendra · lila glaseado perla · mariposas 3D iridiscentes y cristales',
    base: { estilo: 'glaseado', color1: '#e2cff6', color2: '#ffd1ea', color3: '#ffffff' }, brillo: 'ninguno', color_brillo: '#ffffff',
    acento: { dedos: 'anular', estilo: 'degradado', color1: '#e2cff6', color2: '#9d6fe0', color3: '#ffffff' },
    adornos: [A('mariposa', 'acentos', 'centro', 1, 'grande', '#c9a6ff', 'cristal'), A('mariposa', 'pulgar', 'centro', 1, 'mediano', '#f59ccb', 'jelly'),
      A('cristal', 'todos', 'cuticula', 1, 'chico', '#ffffff')] },
  { id: 'c8', nombre: 'Cromo rosa espejo', forma: 'ovalada',
    descripcion: 'Ovalada · cromo rosa efecto espejo · anular lila con cristales',
    base: { estilo: 'cromo', color1: '#f7bfd9', color2: '#ffffff', color3: '#ffffff' }, brillo: 'ninguno', color_brillo: '#ffffff',
    acento: { dedos: 'anular', estilo: 'cromo', color1: '#cfa8f4', color2: '#ffffff', color3: '#ffffff' },
    adornos: [A('cristal', 'acentos', 'cuticula', 3, 'mediano', '#ffffff'), A('estrella', 'medio', 'punta', 1, 'chico', '#ffffff', 'perla')] },
  { id: 'c9', nombre: 'Mármol rosa con oro', forma: 'cuadrada',
    descripcion: 'Cuadrada · mármol blanco con vetas rosas y oro · tachuelas doradas',
    base: { estilo: 'marmol', color1: '#fbeef3', color2: '#e3a0c2', color3: '#e8c27a' }, brillo: 'ninguno', color_brillo: '#ffffff',
    acento: { dedos: 'medio_y_anular', estilo: 'solido', color1: '#f2a1c4', color2: '#ffffff', color3: '#ffffff' },
    adornos: [A('tachuela', 'acentos', 'cuticula', 3, 'mediano', '#e8c27a', 'dorado')] },
  { id: 'c10', nombre: 'Glitter ombré', forma: 'coffin',
    descripcion: 'Coffin · degradado de rosa claro a morado con mucho brillo · cristal en la cutícula',
    base: { estilo: 'degradado', color1: '#f9dbe7', color2: '#b05fd6', color3: '#ffffff' }, brillo: 'mucho', color_brillo: '#f8d0ff',
    acento: SIN, adornos: [A('cristal', 'todos', 'cuticula', 1, 'chico', '#ffffff')] },
  { id: 'c11', nombre: 'Líneas cromadas', forma: 'almendra_larga',
    descripcion: 'Almendra larga · jelly lila con relieves cromados en 3D',
    base: { estilo: 'jelly', color1: '#efc2ef', color2: '#a874dc', color3: '#ffffff' }, brillo: 'ninguno', color_brillo: '#ffffff',
    acento: SIN, adornos: [A('linea_cromada', 'todos', 'centro', 2, 'mediano', '#ffffff', 'cromo'), A('perla', 'anular', 'cuticula', 1, 'chico', '#ffffff', 'perla')] },
  { id: 'c12', nombre: 'Corazones jelly', forma: 'ovalada',
    descripcion: 'Ovalada · rosa lechoso con francesa fucsia · corazones jelly en 3D',
    base: { estilo: 'lechoso', color1: '#fbe3ee', color2: '#ffffff', color3: '#ffffff' }, brillo: 'ninguno', color_brillo: '#ffffff',
    acento: { dedos: 'alternos', estilo: 'francesa', color1: '#fbe3ee', color2: '#e0458f', color3: '#e0458f' },
    adornos: [A('corazon', 'todos', 'centro', 1, 'mediano', '#e0457b', 'jelly'), A('corazon', 'acentos', 'cuticula', 1, 'chico', '#ffffff', 'perla')] },
];

/* ------------------------------------------------------------------ */
/*  Rondas: 6 diseños nuevos cada 4 días                               */
/* ------------------------------------------------------------------ */
export const EPOCA = Date.UTC(2026, 11, 15, 6, 0, 0); // 15 dic 2026, 00:00 en Ciudad de México
export const PERIODO = 4 * 24 * 3600 * 1000;

export function rondaActual(ahora = Date.now()) {
  const i = Math.max(0, Math.floor((ahora - EPOCA) / PERIODO));
  return { numero: i + 1, inicio: EPOCA + i * PERIODO, fin: EPOCA + (i + 1) * PERIODO };
}

const PALETAS = [
  { nombre: 'rosa pastel', claro: '#fbe1ea', medio: '#f4b3cc', fuerte: '#e37aa6', oscuro: '#9e3a6b' },
  { nombre: 'lila',        claro: '#efe3fb', medio: '#d3b5f2', fuerte: '#a97be0', oscuro: '#5e3a91' },
  { nombre: 'frambuesa',   claro: '#fbd9e4', medio: '#ef8fb4', fuerte: '#d1407c', oscuro: '#7f1d4a' },
  { nombre: 'uva',         claro: '#ece0f6', medio: '#c19be3', fuerte: '#8a4fc4', oscuro: '#3e1f63' },
  { nombre: 'malva',       claro: '#f3e2ea', medio: '#d9a9c2', fuerte: '#b27397', oscuro: '#5e3550' },
  { nombre: 'fucsia',      claro: '#fde0f0', medio: '#f78fcf', fuerte: '#e0329a', oscuro: '#7c1156' },
  { nombre: 'ciruela',     claro: '#efdbe8', medio: '#c68bb5', fuerte: '#8d3f7b', oscuro: '#3d1838' },
  { nombre: 'nude rosa',   claro: '#f8e6e1', medio: '#eec6c2', fuerte: '#d49a9b', oscuro: '#8a5a5f' },
];
const ORO = '#e8c27a', BLANCO = '#ffffff';
const de = (r, lista) => lista[Math.floor(r() * lista.length)];
const otra = (p, r) => de(r, PALETAS.filter(q => q !== p));

const RECETAS = [
  (p, r) => ({ nombre: `Aura ${p.nombre}`, forma: de(r, ['almendra', 'almendra_larga', 'ovalada']),
    base: { estilo: 'aura', color1: p.claro, color2: p.fuerte, color3: BLANCO }, brillo: de(r, ['ninguno', 'fino']), color_brillo: BLANCO,
    acento: { dedos: 'anular', estilo: de(r, ['cromo', 'glaseado']), color1: p.medio, color2: p.claro, color3: BLANCO },
    adornos: [A('cristal', 'acentos', 'cuticula', 3 + Math.floor(r() * 3), 'mediano', BLANCO)] }),
  (p, r) => ({ nombre: `Francesa ${p.nombre}`, forma: de(r, ['cuadrada', 'almendra', 'coffin']),
    base: { estilo: 'francesa', color1: '#f6dde0', color2: p.fuerte, color3: r() < .5 ? ORO : p.fuerte }, brillo: 'ninguno', color_brillo: BLANCO,
    acento: SIN, adornos: [A(r() < .6 ? 'perla' : 'cristal', 'todos', 'linea_francesa', 5, 'chico', BLANCO, 'perla')] }),
  (p, r) => ({ nombre: `Ojo de gato ${p.nombre}`, forma: de(r, ['almendra_larga', 'stiletto', 'almendra']),
    base: { estilo: 'ojo_de_gato', color1: p.oscuro, color2: p.fuerte, color3: p.claro }, brillo: 'ninguno', color_brillo: BLANCO,
    acento: SIN, adornos: [A(r() < .5 ? 'estrella' : 'linea_cromada', 'alternos', 'cuticula', 1, 'mediano', BLANCO, 'cromo'), A('cristal', 'medio', 'cuticula', 1, 'chico', BLANCO)] }),
  (p, r) => ({ nombre: `Moños ${p.nombre}`, forma: de(r, ['coffin', 'cuadrada', 'ovalada']),
    base: { estilo: 'glaseado', color1: p.claro, color2: '#ffe3f1', color3: BLANCO }, brillo: 'ninguno', color_brillo: BLANCO,
    acento: { dedos: 'medio_y_anular', estilo: 'solido', color1: p.medio, color2: BLANCO, color3: BLANCO },
    adornos: [A('mono', 'acentos', 'cuticula', 1, 'grande', r() < .5 ? BLANCO : p.fuerte, r() < .5 ? 'perla' : 'jelly'), A('perla', 'pulgar', 'cuticula', 3, 'chico', BLANCO, 'perla')] }),
  (p, r) => ({ nombre: `Flores en ${p.nombre}`, forma: de(r, ['ovalada', 'almendra', 'cuadrada']),
    base: { estilo: 'degradado', color1: '#fbeff3', color2: p.medio, color3: BLANCO }, brillo: 'fino', color_brillo: BLANCO,
    acento: { dedos: 'anular_y_pulgar', estilo: 'lechoso', color1: p.claro, color2: BLANCO, color3: BLANCO },
    adornos: [A('flor', 'acentos', 'centro', 1, 'grande', p.fuerte, 'jelly'), A('flor', 'indice', 'cuticula', 1, 'chico', BLANCO, 'perla')] }),
  (p, r) => ({ nombre: `Mármol ${p.nombre} y oro`, forma: de(r, ['cuadrada', 'coffin', 'almendra']),
    base: { estilo: 'marmol', color1: '#fbf1f4', color2: p.medio, color3: ORO }, brillo: 'ninguno', color_brillo: BLANCO,
    acento: { dedos: 'anular', estilo: 'solido', color1: p.fuerte, color2: BLANCO, color3: BLANCO },
    adornos: [A('tachuela', 'acentos', 'cuticula', 3, 'mediano', ORO, 'dorado')] }),
  (p, r) => ({ nombre: `Gotas ${p.nombre}`, forma: de(r, ['stiletto', 'almendra_larga', 'almendra']),
    base: { estilo: 'jelly', color1: p.medio, color2: p.oscuro, color3: BLANCO }, brillo: 'fino', color_brillo: p.claro,
    acento: SIN, adornos: [A('gota', 'todos', 'disperso', 3 + Math.floor(r() * 2), 'grande', BLANCO)] }),
  (p, r) => ({ nombre: `Mariposas ${p.nombre}`, forma: de(r, ['almendra', 'coffin', 'almendra_larga']),
    base: { estilo: 'cromo', color1: p.medio, color2: BLANCO, color3: BLANCO }, brillo: 'ninguno', color_brillo: BLANCO,
    acento: { dedos: 'anular', estilo: 'lechoso', color1: p.claro, color2: BLANCO, color3: BLANCO },
    adornos: [A('mariposa', 'acentos', 'centro', 1, 'grande', p.fuerte, 'cristal'), A('cristal', 'medio', 'cuticula', 1, 'chico', BLANCO)] }),
  (p, r) => ({ nombre: `Relieve ${p.nombre}`, forma: de(r, ['almendra', 'ovalada', 'stiletto']),
    base: { estilo: 'lechoso', color1: p.claro, color2: BLANCO, color3: BLANCO }, brillo: 'ninguno', color_brillo: BLANCO,
    acento: { dedos: 'alternos', estilo: 'aura', color1: p.claro, color2: p.fuerte, color3: BLANCO },
    adornos: [A('linea_cromada', 'todos', 'centro', 2, 'mediano', r() < .5 ? BLANCO : ORO, r() < .5 ? 'cromo' : 'dorado')] }),
  (p, r) => { const q = otra(p, r); return { nombre: `Corazones ${p.nombre}`, forma: de(r, ['ovalada', 'cuadrada', 'coffin']),
    base: { estilo: 'solido', color1: p.medio, color2: BLANCO, color3: BLANCO }, brillo: 'ninguno', color_brillo: BLANCO,
    acento: { dedos: 'anular_y_pulgar', estilo: 'degradado', color1: p.claro, color2: q.medio, color3: BLANCO },
    adornos: [A('corazon', 'acentos', 'centro', 1, 'mediano', p.fuerte, 'jelly'), A('corazon', 'medio', 'cuticula', 1, 'chico', BLANCO, 'perla')],
    brilloAcento: true }; },
  (p, r) => ({ nombre: `Brillo ${p.nombre}`, forma: de(r, ['coffin', 'almendra_larga', 'stiletto']),
    base: { estilo: 'degradado', color1: p.claro, color2: p.fuerte, color3: BLANCO }, brillo: 'mucho', color_brillo: '#ffe0f4',
    acento: SIN, adornos: [A('estrella', 'acentos', 'cuticula', 1, 'chico', BLANCO, 'cromo'), A('cristal', 'todos', 'cuticula', 1, 'chico', BLANCO)] }),
];

function mezclar(lista, r) { const a = [...lista]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** Los 6 diseños de una ronda: siempre los mismos para el mismo número de ronda. */
export function disenosDeRonda(numero) {
  const r = rng('ronda-' + numero);
  const recetas = mezclar(RECETAS, r).slice(0, 6), paletas = mezclar(PALETAS, r).slice(0, 6);
  return recetas.map((receta, k) => {
    const f = receta(paletas[k], r);
    delete f.brilloAcento;
    f.nombre = f.nombre.charAt(0).toUpperCase() + f.nombre.slice(1);
    return { id: `r${numero}-${k + 1}`, ...limpiar(f) };
  });
}

/* ------------------------------------------------------------------ */
/*  Intérprete rápido (sin IA): palabras clave en español → ficha      */
/* ------------------------------------------------------------------ */
// Todo se compara sin acentos y en minúsculas. En cada tabla, lo más específico va primero.
const COLORES = [
  [/rosa (pastel|bebe|claro)|pastel/, '#f6c1d6'], [/rosa (fuerte|intenso|barbie)|barbie/, '#e2559a'], [/palo de rosa|malva/, '#c48aa8'],
  [/morado oscuro|uva|berenjena/, '#5b2a86'], [/fucsia|magenta|chicle/, '#e0329a'], [/frambuesa|cereza/, '#d1407c'],
  [/nude|color piel|natural/, '#efcfc8'], [/rosa|rosad|rosita/, '#f2a6c6'], [/lila|lavanda/, '#cdb2f0'], [/ciruela|vino|guinda/, '#6d1f4f'],
  [/morad|violeta|purpura/, '#9256d0'], [/rojo|roja/, '#c8203c'], [/negr/, '#1f1a20'], [/blanc|nieve/, '#fbf7f8'],
  [/dorad|\boro\b|gold/, ORO], [/platead|plata|silver/, '#d9dde3'], [/azul|celeste|cielo/, '#9cc3ee'], [/verde|menta/, '#a9dcc0'],
  [/amarill|limon/, '#f6e08a'], [/naranja|durazno|coral/, '#f5a582'],
];
const ESTILOS_CLAVE = [
  [/frances|french|\bpuntas?\b/, 'francesa'], [/aura|difuminad/, 'aura'], [/ojo de gato|cat ?eye|magnetic/, 'ojo_de_gato'],
  [/marmol|marble|vetas/, 'marmol'], [/cromo|cromad|espejo|chrome|metalic/, 'cromo'], [/glasead|glazed|\bdona\b|donut|perlad|nacar/, 'glaseado'],
  [/jelly|gelatina|translucid|vitral/, 'jelly'], [/lechos|milky/, 'lechoso'], [/degradad|ombre|baby ?boomer/, 'degradado'],
];
const ADORNOS_CLAVE = [
  [/cristal|piedra|gema|diamante|strass/, 'cristal'], [/perlas?\b/, 'perla'], [/corazon|amor/, 'corazon'],
  [/\bmonos?\b|lazos?\b|liston|coquette/, 'mono'], [/flor|margarita|jardin|primavera/, 'flor'], [/estrella|galax/, 'estrella'],
  [/mariposa/, 'mariposa'], [/gotas?\b|agua|burbuja|lluvia/, 'gota'], [/\blineas?\b|relieve|\bondas?\b|swirl/, 'linea_cromada'], [/tachuela|stud|bolitas?/, 'tachuela'],
];
const FORMAS_CLAVE = [
  [/stiletto|puntiag|afilad/, 'stiletto'], [/coffin|ballerina|bailarina|ataud/, 'coffin'], [/cuadrad|square|recta/, 'cuadrada'],
  [/ovalad|redond|oval/, 'ovalada'], [/almendra larga|largas?\b/, 'almendra_larga'], [/almendra|almond/, 'almendra'],
];

const normal = s => ' ' + String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ') + ' ';
/** Coincidencias con su posición: cada una ocupa su tramo, así "rosa pastel" no cuenta también como "rosa". */
function hallar(t, tabla) {
  const out = [];
  for (const [re, v] of tabla) {
    const g = new RegExp(re.source, 'g'); let m;
    while ((m = g.exec(t))) {
      const a = m.index, b = a + m[0].length;
      if (!m[0].length) { g.lastIndex++; continue; }
      if (out.some(o => a < o.fin && b > o.en)) continue;
      out.push({ v, en: a, fin: b });
    }
  }
  return out.sort((x, y) => x.en - y.en);
}
const unicos = lista => [...new Set(lista.map(o => o.v))];
const buscar = (t, tabla) => unicos(hallar(t, tabla));
const RELLENO = new Set(['quiero', 'unas', 'uñas', 'unos', 'algo', 'me', 'gustaria', 'gustaría', 'diseño', 'diseno', 'de', 'con', 'y', 'en', 'a', 'el', 'la', 'los', 'las', 'un', 'una', 'para', 'sobre', 'tipo', 'estilo', 'que', 'muy']);
const hexAN = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const mezcla = (a, b, k) => '#' + hexAN(a).map((x, i) => Math.round(x + (hexAN(b)[i] - x) * k).toString(16).padStart(2, '0')).join('');
const luzDe = h => { const [r, g, b] = hexAN(h); return (.2126 * r + .7152 * g + .0722 * b) / 255; };

/** Convierte una idea escrita en una ficha. Se usa cuando la IA no está disponible. */
export function interpretar(idea, formaElegida, semilla = 0) {
  const t = normal(idea), r = rng(t + '|' + semilla);
  const pal = de(r, PALETAS);
  const mColores = hallar(t, COLORES), mAdornos = hallar(t, ADORNOS_CLAVE);
  // un color escrito justo después de un adorno ("moños blancos", "flores lilas") es del adorno, no de la base
  const colorDe = {};
  for (const ad of mAdornos) {
    const cerca = mColores.find(mc => !mc.usado && mc.en >= ad.fin && mc.en - ad.fin <= 4);
    if (cerca && !colorDe[ad.v]) { colorDe[ad.v] = cerca.v; cerca.usado = true; }
  }
  const c = unicos(mColores.filter(mc => !mc.usado || mc.v === ORO));
  const estilos = buscar(t, ESTILOS_CLAVE), tipos = unicos(mAdornos), formas = buscar(t, FORMAS_CLAVE);
  const quiereOro = c.includes(ORO);
  const colores = c.filter(x => x !== ORO);
  const c1 = colores[0] || pal.medio, c2 = colores[1] || (colores[0] ? mezcla(c1, '#2a0f3a', .45) : pal.fuerte);

  const estilo = estilos[0] || de(r, ['aura', 'degradado', 'glaseado', 'solido', 'lechoso']);
  const brillo = /mucho brillo|muy brillos|full glitter|escarcha/.test(t) ? 'mucho'
    : /brill|glitter|diamantina|destell/.test(t) ? (/sutil|poco|fino|discret/.test(t) ? 'fino' : 'medio') : 'ninguno';
  const minimal = /minimal|sencill|simple|discret|elegante|natural/.test(t);
  if (!tipos.length && !minimal) tipos.push(de(r, ['cristal', 'perla']));
  const forma = FORMAS[formaElegida] ? formaElegida : formas[0] || de(r, ['almendra', 'ovalada', 'coffin', 'almendra_larga']);

  let base = { estilo, color1: c1, color2: c2, color3: BLANCO };
  if (estilo === 'francesa') base = { estilo, color1: colores[1] ? colores[1] : '#f6dde0', color2: c1, color3: quiereOro ? ORO : c1 };
  if (estilo === 'ojo_de_gato') base = { estilo, color1: luzDe(c1) < .25 ? c1 : mezcla(c1, '#140a1c', .78), color2: luzDe(c1) < .25 ? (colores[1] || pal.fuerte) : c1, color3: mezcla(c1, '#ffffff', .7) };
  if (estilo === 'marmol') base = { estilo, color1: '#fbf3f5', color2: colores.find(x => luzDe(x) < .93) || pal.medio, color3: quiereOro || !colores.length ? ORO : '#d9dde3' };
  if (estilo === 'aura') base = { estilo, color1: mezcla(c1, '#ffffff', .45), color2: c1 === c2 ? pal.fuerte : (colores[1] || c1), color3: BLANCO };
  if (estilo === 'glaseado') base = { estilo, color1: mezcla(c1, '#ffffff', .35), color2: '#ffe3f1', color3: BLANCO };
  if (estilo === 'lechoso') base = { estilo, color1: mezcla(c1, '#ffffff', .55), color2: BLANCO, color3: BLANCO };
  if (estilo === 'degradado') base = { estilo, color1: colores[1] ? c1 : mezcla(c1, '#ffffff', .65), color2: colores[1] || c1, color3: BLANCO };

  const grandes = ['mono', 'flor', 'mariposa', 'corazon', 'estrella'];
  const contraste = luzDe(base.color1) > .7 ? (colores.find(x => luzDe(x) < .7) || pal.fuerte) : BLANCO;
  const adornos = tipos.slice(0, 4).map((tipo, k) => {
    const grande = grandes.includes(tipo);
    const color = colorDe[tipo] || (['perla', 'cristal', 'gota'].includes(tipo) ? BLANCO : tipo === 'tachuela' ? ORO : colores[k + 1] && luzDe(colores[k + 1]) < .85 ? colores[k + 1] : contraste);
    const material = tipo === 'perla' ? 'perla' : tipo === 'tachuela' ? (/plat/.test(t) ? 'cromo' : 'dorado')
      : tipo === 'linea_cromada' ? (quiereOro ? 'dorado' : 'cromo') : tipo === 'cristal' || tipo === 'gota' ? 'cristal' : de(r, ['jelly', 'perla', 'jelly']);
    const dedos = tipo === 'gota' || tipo === 'linea_cromada' ? 'todos' : grande ? 'acentos' : k === 0 ? de(r, ['acentos', 'todos']) : 'acentos';
    const posicion = tipo === 'gota' ? 'disperso' : tipo === 'linea_cromada' ? 'centro' : grande ? 'centro'
      : estilo === 'francesa' && (tipo === 'perla' || tipo === 'cristal') ? 'linea_francesa' : 'cuticula';
    return { tipo, dedos, posicion, cantidad: tipo === 'gota' ? 4 : tipo === 'linea_cromada' ? 2 : grande ? 1 : 3, tamano: grande ? 'grande' : 'mediano', color, material };
  });
  const acento = adornos.some(a => a.dedos === 'acentos') || estilos[1]
    ? { dedos: de(r, ['anular', 'medio_y_anular', 'anular_y_pulgar']),
        estilo: estilos[1] || (estilo === 'cromo' ? 'lechoso' : de(r, ['cromo', 'lechoso', 'glaseado', 'degradado'])),
        color1: mezcla(colores[1] || c1, '#ffffff', .35), color2: colores[1] || c1, color3: BLANCO }
    : SIN;

  const palabras = String(idea || '').replace(/[.,;:!¡¿?"]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  while (palabras.length && RELLENO.has(palabras[0].toLowerCase())) palabras.shift();
  let corto = palabras.slice(0, 5);
  while (corto.length && RELLENO.has(corto[corto.length - 1].toLowerCase())) corto.pop();
  const nombre = corto.length ? (corto.join(' ').charAt(0).toUpperCase() + corto.join(' ').slice(1)).slice(0, 40) : 'Tu diseño';
  return limpiar({ nombre, forma, base, brillo, color_brillo: quiereOro ? '#f3d9a4' : BLANCO, acento, adornos });
}

/* ------------------------------------------------------------------ */
/*  Fichas dentro de un enlace (?f=...)                                */
/* ------------------------------------------------------------------ */
export function aEnlace(f) {
  const json = JSON.stringify(limpiar(f));
  const bytes = new TextEncoder().encode(json);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function deEnlace(s) {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
    return limpiar(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (e) { return null; }
}
