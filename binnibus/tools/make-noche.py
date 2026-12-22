#!/usr/bin/env python3
"""Arma la página pública (index.html) con el diseño Noche.
Uso:  python3 binnibus/tools/make-noche.py binnibus/2d.html binnibus/index.html

  2d.html      lógica de la app (planeador, GPS, reportes, estadísticas) y versión sencilla de respaldo
  make-3d.py   cambia el motor del mapa a MapLibre
  noche.html   pantallas      noche.css  estilo
  noche-map.js mapa claro/oscuro   noche.js  une el diseño con la lógica
La interfaz anterior queda escondida en #legacy porque la lógica todavía escribe en ella."""
import sys, re, os, subprocess, tempfile, hashlib

src, dst = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__)); base = os.path.dirname(here)
tmp = os.path.join(base, ".tmp-3d.html")
subprocess.run([sys.executable, os.path.join(here, "make-3d.py"), src, tmp], check=True, stdout=subprocess.DEVNULL)
s = open(tmp, encoding="utf-8").read(); os.remove(tmp)

def cut(a, b, new, what):
    """reemplaza desde a hasta b (sin incluir b)"""
    global s
    i = s.find(a); j = s.find(b, i + len(a)) if i >= 0 else -1
    if i < 0 or j < 0: sys.exit("No encontré: " + what)
    s = s[:i] + new + s[j:]

def rep(old, new, what=None):
    global s
    if old not in s: sys.exit("No encontré: " + (what or old[:80]))
    s = s.replace(old, new, 1)

ver = lambda f: f + "?v=" + hashlib.md5(open(os.path.join(base, f), "rb").read()).hexdigest()[:8]

# 0) arranque: el diseño nuevo se queda siempre que haya gráficos 3D; si el mapa se cierra de golpe baja la calidad (NXL=1)
#    y solo si truena varias veces seguidas se usa 2d.html un rato
i = s.index('<script>/* regreso: esta es'); s = s[:i] + s[s.index("</script>", i) + len("</script>\n"):]
cut("<script>/* versión plana (2D) si:", '<script src="lib/maplibre-gl.js', open(os.path.join(here, "arranque.html"), encoding="utf-8").read().strip() + "\n", "seguro de arranque")
rep('if(!map._loaded&&navigator.onLine!==false)location.replace("2d.html"+location.search+location.hash)', "if(!map._loaded&&navigator.onLine!==false)NXPLANO(10)")

# 1) estilos: fuera los anteriores, entra el de Noche
head_end = s.index("</head>")
i = s.index("<style>\n") if "<style>\n" in s[:head_end] else s.index("<style>", s.index("ld+json"))
j = s.index("</style>", i) + len("</style>")
s = s[:i] + '<link rel="preload" href="lexend.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="stylesheet" href="%s">' % ver("noche.css") + s[j:]
s = re.sub(r'<link[^>]*(fonts\.googleapis|fonts\.gstatic)[^>]*>\n?', "", s)
s = re.sub(r'<meta name="theme-color"[^>]*>\n?', "", s)
rep('<meta charset="utf-8">\n', '<meta charset="utf-8">\n<meta name="theme-color" content="#17131F">\n')

# 2) pantallas nuevas; las anteriores quedan escondidas
cut('<div id="splash"', '<script>var YO=', "", "pantalla de carga anterior")
i = s.index("window.hideSplash=function"); j = s.index("</script>", i)
s = s[:i] + "window.hideSplash=function(){}" + s[j:]
noche = open(os.path.join(base, "noche.html"), encoding="utf-8").read().strip()
i = s.index('<div id="map"></div>'); j = s.index('<script', i)
s = s[:i] + noche + '\n\n<div id="legacy" hidden>\n' + s[i + len('<div id="map"></div>'):j].strip() + "\n</div>\n\n" + s[j:]

# 3) código: el mapa Noche entra antes de crear el mapa y noche.js al final
m = re.search(r'<script src="lib/leaflet-gl\.js[^"]*"></script>', s)
s = s[:m.end()] + '\n<script src="%s"></script>' % ver("noche-map.js") + s[m.end():]
rep('document.querySelectorAll("button,[role=button]").forEach(fix)', 'document.querySelectorAll("#legacy button,#legacy [role=button]").forEach(fix)')
i = s.rindex("</body>"); s = s[:i] + '<script>window.NXCW="%s";window.NXRW="%s"</script>\n<script src="%s"></script>\n<script src="%s"></script>\n' % (ver("lib/ciudad-w.js"), ver("lib/red-w.js"), ver("ciudad.js"), ver("noche.js")) + s[i:]
s = s.replace("GENERADO por tools/make-3d.py desde 2d.html. Edita 2d.html y vuelve a correr el script.", "GENERADO por tools/make-noche.py. Edita 2d.html (lógica) o noche.* (diseño) y vuelve a correr el script.", 1)
open(dst, "w", encoding="utf-8").write(s)
print("ok ->", dst, len(s))
