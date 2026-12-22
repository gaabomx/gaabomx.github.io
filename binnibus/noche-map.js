/* Mapa Noche: calles como luces de la ciudad. De día se aclara solo, según el modo del celular.
   Usa los mosaicos de OpenFreeMap (datos de OpenStreetMap). Se carga después de lib/leaflet-gl.js y antes de crear el mapa. */
(function () {
  "use strict";
  const mq = matchMedia("(prefers-color-scheme: light)");
  // cada color: [de noche, de día]
  const K = {
    bg: ["#17131F", "#F4F0F8"], verde: ["#191B22", "#E6EFE3"], agua: ["#152C40", "#BFDDF2"], casa: ["#1F1A2B", "#ECE6F4"], alto: ["#2B2439", "#E1D9EE"],
    andador: ["#322B42", "#E7E0F5"], calle: ["#494060", "#DDD4F3"], media: ["#5F557A", "#D3C8F6"], avenida: ["#7A6F98", "#C5B7F5"], auto: ["#8B7FAE", "#B8A7F3"],
    luz: ["#A898DD", "#FFFFFF"], tren: ["#2E273C", "#DCD3EA"], pista: ["#262033", "#E3DBF0"], letra: ["#A79CBB", "#675B7E"], letra2: ["#8A7F9F", "#83779A"], halo: ["#17131F", "#F4F0F8"], banqueta: ["#2A2438", "#FFFFFF"], raya: ["#8E83AC", "#FFFFFF"], cerro: ["#08060D", "#9C92B4"], cumbre: ["#352D49", "#FFFFFF"], agual: ["#6F9CC4", "#4F86B4"]
  };
  const i = () => mq.matches ? 1 : 0, ex = (...s) => ["interpolate", ["exponential", 1.5], ["zoom"], ...s];
  // ancho que a partir del zoom 16 crece igual que el terreno: w16 es el ancho en pixeles al zoom 16 (1 px = 1.14 m)
  const real = (...s) => { const w = s.pop(); return ["interpolate", ["exponential", 2], ["zoom"], ...s, 16, w, 20, w * 16]; };
  const cls = (...c) => ["match", ["get", "class"], c, true, false];
  const NAME = ["coalesce", ["get", "name:es"], ["get", "name"]];
  const src = { source: "omt" }, round = { "line-cap": "round", "line-join": "round" };
  const P = {}; // capa -> {propiedad: clave de color}
  const L = (id, type, layer, col, o) => { P[id] = col; const paint = Object.assign({}, o.paint); for (const p in col) paint[p] = K[col[p]][i()];
    const l = Object.assign({ id, type }, layer ? Object.assign({ "source-layer": layer }, src) : {}, o, { paint }); return l; };
  const road = (id, col, classes, w, z, extra, rw) => L(id, "line", "transportation", { "line-color": col }, Object.assign({ minzoom: z, filter: cls(...classes), layout: round, paint: { "line-width": rw ? real(...rw) : w ? ex(...w) : 1 } }, extra));
  const text = (id, layer, col, size, z, filter, layout, paint) => L(id, "symbol", layer, { "text-color": col, "text-halo-color": "halo" }, { minzoom: z, ...(filter ? { filter } : {}),
    layout: Object.assign({ "text-field": NAME, "text-font": ["Noto Sans Regular"], "text-size": size, "text-max-width": 8, "text-padding": 6 }, layout), paint: Object.assign({ "text-halo-width": 1.6, "text-halo-blur": .4 }, paint) });
  const style = () => ({ version: 8, transition: { duration: 900, delay: 0 }, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: { omt: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
      relieve: { type: "raster-dem", encoding: "terrarium", tileSize: 256, maxzoom: 13, tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"] } },
    layers: [
      L("bg", "background", null, { "background-color": "bg" }, {}),
      L("verde", "fill", "landcover", { "fill-color": "verde" }, { filter: cls("wood", "grass", "farmland", "wetland"), paint: { "fill-opacity": .7 } }),
      L("parque", "fill", "park", { "fill-color": "verde" }, { paint: { "fill-opacity": .8 } }),
      // relieve: la luz sobre los cerros (Fortín, Monte Albán, la Sierra)
      L("cerros", "hillshade", null, { "hillshade-shadow-color": "cerro", "hillshade-highlight-color": "cumbre", "hillshade-accent-color": "cerro" }, { source: "relieve", maxzoom: 17, paint: { "hillshade-illumination-direction": 112, "hillshade-illumination-anchor": "map", "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 8, .5, 13, .42, 15.5, .24, 17, 0] } }),
      L("agua", "fill", "water", { "fill-color": "agua" }, {}),
      L("rio", "line", "waterway", { "line-color": "agua" }, { layout: round, paint: { "line-width": ex(9, 1, 14, 5, 18, 26) } }),
      L("pista", "line", "aeroway", { "line-color": "pista" }, { minzoom: 11, paint: { "line-width": ex(11, 2, 15, 26, 18, 90) } }),
      L("casa", "fill", "building", { "fill-color": "casa" }, { minzoom: 14.2, maxzoom: 15.4, paint: { "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14.2, 0, 14.9, .8] } }),
      road("tren", "tren", ["rail", "transit"], [11, .6, 16, 3], 11),
      road("andador", "andador", ["path", "track"], [15, .6, 18, 4], 15),
      road("banq-a", "banqueta", ["primary", "trunk", "motorway"], null, 15.6, { layout: { "line-cap": "butt", "line-join": "round" } }, [15.6, 9, 14]),
      road("banq-b", "banqueta", ["secondary", "tertiary"], null, 15.6, { layout: { "line-cap": "butt", "line-join": "round" } }, [15.6, 7, 11.6]),
      road("banq-c", "banqueta", ["minor"], null, 15.8, { layout: { "line-cap": "butt", "line-join": "round" } }, [15.8, 5.2, 8]),
      road("servicio", "andador", ["service"], [14, .5, 18, 8], 14, null, [14, .5, 3.4]),
      road("calle", "calle", ["minor"], [12, .4, 14, 1.1, 16, 3.6, 18, 12], 12, null, [12, .4, 14, 1.1, 5.2]),
      road("terciaria", "media", ["tertiary"], [11, .6, 14, 1.9, 16, 5, 18, 15], 11, null, [11, .6, 14, 1.9, 7]),
      road("secundaria", "media", ["secondary"], [9.5, .7, 14, 2.6, 16, 6.5, 18, 18], 9.5, null, [9.5, .7, 14, 2.6, 8.8]),
      road("resplandor", "avenida", ["primary", "trunk", "motorway"], [9, 4, 14, 11, 16, 20, 18, 40], 9, { paint: { "line-width": ex(9, 4, 14, 11, 16, 20, 18, 40), "line-blur": ex(9, 4, 14, 11, 18, 36), "line-opacity": .2 } }),
      road("avenida", "avenida", ["primary"], [8, .7, 14, 3.4, 16, 8, 18, 22], 8, null, [8, .7, 14, 3.4, 10.5]),
      road("carretera", "auto", ["trunk", "motorway"], [6, .8, 14, 4, 16, 9, 18, 24], 6, null, [6, .8, 14, 4, 11.5]),
      road("raya", "raya", ["secondary", "tertiary", "primary"], null, 16.2, { layout: { "line-cap": "butt" }, paint: { "line-width": ["interpolate", ["exponential", 2], ["zoom"], 16, .16, 20, 2.6], "line-dasharray": [12, 16], "line-opacity": ["interpolate", ["linear"], ["zoom"], 16.2, 0, 16.8, .75] } }),
      L("building-3d", "fill-extrusion", "building", { "fill-extrusion-color": "alto" }, { minzoom: 15.2, paint: {
        "fill-extrusion-height": ["max", 5, ["coalesce", ["get", "render_height"], 0]], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0], "fill-extrusion-opacity": .82, "fill-extrusion-vertical-gradient": true } }),
      text("n-calle", "transportation_name", "letra2", ["interpolate", ["linear"], ["zoom"], 13, 10.5, 17, 13.5], 15.4, cls("minor", "service", "track", "path", "pedestrian"), { "symbol-placement": "line", "text-max-width": 99, "text-letter-spacing": .01, "symbol-spacing": 320 }),
      text("n-avenida", "transportation_name", "letra2", ["interpolate", ["linear"], ["zoom"], 13, 11, 17, 14], 13.6, cls("primary", "secondary", "tertiary", "trunk", "motorway"), { "symbol-placement": "line", "text-max-width": 99, "symbol-spacing": 340 }),
      text("n-agua", "waterway", "agual", 12, 13, null, { "symbol-placement": "line", "text-font": ["Noto Sans Italic"] }),
      text("n-lugar", "poi", "letra2", 11.5, 15.6, ["all", ["<=", ["coalesce", ["get", "rank"], 99], 25], ["!", cls("bus", "parking", "bicycle_parking", "toilets", "bollard", "gate")]], { "text-anchor": "top", "text-max-width": 9 }),
      text("n-barrio", "place", "letra", ["interpolate", ["linear"], ["zoom"], 12, 11.5, 16, 14.5], 12.4, cls("suburb", "neighbourhood", "quarter", "hamlet"), {}),
      text("n-pueblo", "place", "letra", ["interpolate", ["linear"], ["zoom"], 9, 11, 14, 15.5], 9, cls("village", "town"), { "text-font": ["Noto Sans Bold"] }),
      text("n-ciudad", "place", "letra", ["interpolate", ["linear"], ["zoom"], 6, 12, 12, 18], 5, cls("city"), { "text-font": ["Noto Sans Bold"] }, {})
    ] });
  const mode = () => { try { return localStorage.getItem("bb-mapa") === "sat" ? "sat" : "mapa"; } catch (e) { return "mapa"; } };
  window.BB_GL = { pitch: 0, tilesBelow: "building-3d", attribution: "© OpenStreetMap, OpenFreeMap, imágenes © Esri, relieve Terrain Tiles", style: style(), mode,
    rasterVisible: u => /World_Imagery/.test(u) && mode() === "sat",
    onLoad(gl) { this.applyMode(gl); mq.addEventListener("change", () => this.applyMode(gl)); },
    applyMode(gl) { const n = i(), sat = mode() === "sat";
      for (const id in P) { if (!gl.getLayer(id)) continue; for (const p in P[id]) { let v = K[P[id][p]][n]; if (sat && p === "text-color") v = "#ffffff"; if (sat && p === "text-halo-color") v = "rgba(16,12,22,.85)"; gl.setPaintProperty(id, p, v); } }
      if (gl.getLayer("building-3d")) gl.setPaintProperty("building-3d", "fill-extrusion-opacity", sat ? 0 : .82); }
  };
})();
