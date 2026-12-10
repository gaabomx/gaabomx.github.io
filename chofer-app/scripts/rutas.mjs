// Genera chofer-app/app/src/main/assets/rutas.json: [{c: clave, n: nombre, d: [va hacia...]}]
// a partir de binnibus/routes.js (window.R: [clave, nombre, significado, recorrido, ...]).
// Las opciones de "Va hacia" son los extremos del recorrido (separado por " – ").
//
// Uso: node chofer-app/scripts/rutas.mjs
import fs from "node:fs";
import vm from "node:vm";

const raiz = new URL("../../", import.meta.url);
const salida = new URL("chofer-app/app/src/main/assets/rutas.json", raiz);

const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL("binnibus/routes.js", raiz), "utf8"), ctx);
const R = ctx.window.R || [];
if (!R.length) throw new Error("routes.js no trae rutas (window.R vacío)");

const out = R.map(([c, n, , recorrido]) => {
  const p = String(recorrido || "").split(" – ").map((s) => s.trim()).filter(Boolean);
  const d = p.length > 1 ? [p[0], p[p.length - 1]] : p;
  return { c, n, d: d.filter((s, i, a) => a.indexOf(s) === i) };
});

fs.mkdirSync(new URL(".", salida), { recursive: true });
fs.writeFileSync(salida, JSON.stringify(out, null, 1) + "\n");
console.log(`rutas.json: ${out.length} rutas`);
