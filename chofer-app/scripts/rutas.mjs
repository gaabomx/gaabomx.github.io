// Genera chofer-app/app/src/main/assets/rutas.json: [{c: clave, n: nombre, d: [letreros]}]
//
// Los letreros salen igual que en binnibus/index.html, para que el camión del
// chofer quede pegado a su recorrido en el mapa de los pasajeros:
//   1) los "to" de OpenStreetMap guardados en Supabase (bb_rutas_todas), sin "Base ";
//   2) si la ruta no está ahí, los from/to de binnibus/stops.js;
//   3) si tampoco, los extremos del recorrido de binnibus/routes.js.
// Si no hay internet, se conservan los letreros del rutas.json anterior.
//
// Uso: node chofer-app/scripts/rutas.mjs [copia-de-bb_rutas_todas.json]
import fs from "node:fs";
import vm from "node:vm";

const raiz = new URL("../../", import.meta.url);
const salida = new URL("chofer-app/app/src/main/assets/rutas.json", raiz);
const SBR = "https://gwissessaumhyyoinhjz.supabase.co/rest/v1/rpc/";
const SBK = "sb_publishable_WllAMZGS7m9_jx-SGCyr_Q_H5riVU2x";

const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ["binnibus/routes.js", "binnibus/stops.js"])
  vm.runInContext(fs.readFileSync(new URL(f, raiz), "utf8"), ctx);
const R = ctx.window.R || [];
const STOPS = ctx.window.STOPS || {};

let todas = null;
if (process.argv[2]) todas = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
else {
  try {
    const r = await fetch(SBR + "bb_rutas_todas", {
      method: "POST",
      headers: { apikey: SBK, Authorization: "Bearer " + SBK, "Content-Type": "application/json" },
      body: "{}",
    });
    if (r.ok) todas = await r.json();
    else console.warn("bb_rutas_todas respondió", r.status);
  } catch (e) {
    console.warn("Sin conexión a Supabase:", e.message);
  }
}

let previo = {};
try {
  for (const x of JSON.parse(fs.readFileSync(salida, "utf8"))) previo[x.c] = x.d;
} catch {}

const osm = {};
if (todas) for (const v of Object.values(todas)) {
  if (!v || !v.ref || !v.to) continue;
  const to = String(v.to).replace(/^Base /, "").trim();
  (osm[v.ref] ||= []).includes(to) || osm[v.ref].push(to);
}

const uniq = (a) => a.map((s) => s.trim()).filter((s, i, x) => s && x.indexOf(s) === i);
const out = R.map(([c, n, , recorrido]) => {
  let d;
  if (osm[c]) d = osm[c];
  else if (!todas && previo[c]?.length) d = previo[c];
  else if (STOPS[c]) d = [STOPS[c].to, STOPS[c].from];
  else {
    const p = String(recorrido || "").split(/\s+[–-]\s+/);
    d = p.length > 1 ? [p[p.length - 1], p[0]] : [];
  }
  return { c, n, d: uniq(d) };
});

fs.mkdirSync(new URL(".", salida), { recursive: true });
fs.writeFileSync(salida, JSON.stringify(out, null, 1) + "\n");
console.log(`rutas.json: ${out.length} rutas${todas ? " (con letreros de OSM)" : " (sin conexión)"}`);
