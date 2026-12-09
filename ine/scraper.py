"""Junta los acuerdos, resoluciones e informes del Consejo General del INE
desde las páginas de sesiones de portal.ine.mx y les pone la clave
(INE/CGxx/AAAA) cuando está en ine/claves.json. El Repositorio Documental del
INE tiene protección contra robots, así que no se consulta en automático.

Escribe ine/data.json. Lo corre la acción "INE acuerdos" de GitHub.
Uso: python ine/scraper.py 2026 [2025 ...]
"""
import json
import os
import re
import sys
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import requests
from bs4 import BeautifulSoup

PORTAL = "https://portal.ine.mx"
REPO = "https://repositoriodocumental.ine.mx"
OUT = Path(__file__).with_name("data.json")
S = requests.Session()
S.headers["User-Agent"] = "Mozilla/5.0 (consulta de acuerdos INE; gaabomx.github.io)"

MESES = {m: i for i, m in enumerate(
    "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(), 1)}
ESTADOS = {}
LIGERA = os.environ.get("LIGERA") == "1"
DIAS_RECIENTES = 21
TIPO_CODIGO = {"ap": "Acuerdo", "rp": "Resolución", "ip": "Informe", "dp": "Dictamen"}


def get(url, tries=4, silencio=False, **kw):
    for i in range(tries):
        try:
            r = S.get(url, timeout=60, **kw)
            ESTADOS[r.status_code] = ESTADOS.get(r.status_code, 0) + 1
            if r.status_code in (403, 404, 429):
                return None
                return None
            r.raise_for_status()
            return r
        except requests.RequestException as e:
            if i == tries - 1:
                if not silencio:
                    print("  ! falló", url, e)
                return None
            time.sleep(3 * (i + 1))


def portal_path(href):
    return re.sub(r"^https?://(www\.|portal\.)?ine\.mx", "", href)


def limpia(t):
    return re.sub(r"\s+", " ", (t or "").replace("\xa0", " ")).strip()


def sesiones(anio):
    r = get(f"{PORTAL}/sesiones-del-consejo-general-{anio}/")
    if not r:
        return []
    soup = BeautifulSoup(r.text, "html.parser")
    vistos, urls = set(), []
    for a in soup.find_all("a", href=True):
        p = portal_path(a["href"])
        if re.search(r"/sesion-[a-z-]*del-consejo-general", p) and p not in vistos:
            vistos.add(p)
            urls.append(p)
    return urls


def fecha_de_titulo(titulo, anio):
    t = unicodedata.normalize("NFC", titulo.lower())
    m = re.search(r"(\d{1,2})\s+de\s+([a-záéíóú]+)(?:\s+de\s+(\d{4}))?", t)
    if not m or m.group(2) not in MESES:
        return None
    return f"{int(m.group(3) or anio):04d}-{MESES[m.group(2)]:02d}-{int(m.group(1)):02d}"


def handle_de(url):
    m = re.search(r"repositoriodocumental\.ine\.mx/xmlui/bitstream/handle/(\d+/\d+)/", url)
    return m.group(1) if m else None


def oculto(el):
    cls = " ".join(el.get("class", []))
    return "elementor-hidden-desktop" in cls


def parsea_sesion(path, anio):
    time.sleep(1.5)
    r = get(PORTAL + path)
    if not r:
        return None
    soup = BeautifulSoup(r.text, "html.parser")
    h1 = soup.find("h1")
    titulo = limpia(h1.get_text()) if h1 else path
    tipo_sesion = "Ordinaria" if "ordinaria" in titulo.lower() and "extra" not in titulo.lower() else \
        "Especial" if "especial" in titulo.lower() else "Extraordinaria"
    cont = soup.select_one(".elementor-widget-theme-post-content") or soup
    widgets = [w for w in cont.select(".elementor-widget") if not w.find_parent(class_="elementor-widget") or
               w.find_parent(class_="elementor-widget") is cont]
    sesion = {"url": PORTAL + path, "titulo": titulo, "tipo": tipo_sesion,
              "fecha": fecha_de_titulo(titulo, anio), "docs": []}
    puntos, actual = [], None
    for w in widgets:
        if oculto(w):
            continue
        tipo_w = w.get("data-widget_type", "")
        texto = limpia(w.get_text(" "))
        # Cada caja trae el mismo enlace dos veces (ícono vacío y título): se juntan por href.
        por_href = {}
        for a in w.find_all("a", href=True):
            href = a["href"].strip()
            if href and not href.startswith("#"):
                t = limpia(a.get_text(" "))
                if len(t) > len(por_href.get(href, "")):
                    por_href[href] = t
                else:
                    por_href.setdefault(href, "")
        links = [(t, h) for h, t in por_href.items()]
        m = re.match(r"^Punto\s+(\d+(?:\.\d+)*[a-z]?|[ÚU]nico)(?!\w)", texto, re.I)
        if m and (tipo_w.startswith("icon-box") or len(texto) < 40):
            num = "Único" if m.group(1).lower() in ("único", "unico") else m.group(1)
            actual = {"punto": num, "doc": links[0][1] if links else None,
                      "asunto": "", "anexos": []}
            puntos.append(actual)
            continue
        if actual is None:
            for etiqueta, href in links:
                if etiqueta and not any(d["url"] == href for d in sesion["docs"]):
                    sesion["docs"].append({"nombre": etiqueta, "url": href})
            continue
        if tipo_w.startswith("text-editor") and not actual["asunto"]:
            actual["asunto"] = texto
            continue
        for etiqueta, href in links:
            if href == actual["doc"]:
                continue
            if not any(a["url"] == href for a in actual["anexos"]):
                actual["anexos"].append({"nombre": etiqueta or href.rsplit("/", 1)[-1], "url": href})

    # Algunas páginas traen cajas copiadas de otra sesión (puntos completos de otra fecha,
    # o un voto del PT de 2025 repetido en cada punto). Se reconocen por la fecha que
    # viene en el nombre del archivo (CGex202607-09-ap-1.pdf = 9 de julio).
    md = (sesion["fecha"] or "")[5:]

    def ajeno(url):
        f = fecha_archivo(url)
        return bool(f and md and f != md)

    sesion["docs"] = [d for d in sesion["docs"] if not ajeno(d["url"])]
    quitados = []  # los puntos copiados se quitan en main(), comparando entre sesiones
    if os.environ.get("DEBUG_URL") and os.environ["DEBUG_URL"] in path:
        print("  DEBUG", path)
        for w in widgets:
            print("     ", w.get("data-widget_type", "?"), "|", limpia(w.get_text(" "))[:70], "|",
                  [a["href"].rsplit("/", 1)[-1] for a in w.find_all("a", href=True)][:2])
    cuenta = {}
    for p in puntos:
        for a in p["anexos"]:
            cuenta[a["url"]] = cuenta.get(a["url"], 0) + 1
    for p in puntos:
        p["anexos"] = [a for a in p["anexos"] if not (cuenta[a["url"]] > 1 and ajeno(a["url"]))]
    if quitados:
        print(f"  · {path}: quité puntos copiados de otra sesión: {quitados}")
    if not puntos:
        print(f"  · {path}: sin puntos. Estructura:")
        for w in widgets[:25]:
            print("     ", w.get("data-widget_type", "?"), "|", limpia(w.get_text(" "))[:90], "|",
                  [a["href"].rsplit("/", 1)[-1] for a in w.find_all("a", href=True)][:3])
    sesion["puntos"] = puntos
    return sesion


def fecha_archivo(url):
    m = re.search(r"/CG\d?[a-z]*\d{4}(\d{2})-(\d{1,2})[-_]", url or "")
    return f"{m.group(1)}-{int(m.group(2)):02d}" if m else None


def tipo_por_archivo(url):
    m = re.search(r"-(ap|rp|ip|dp)-", (url or "").rsplit("/", 1)[-1])
    return TIPO_CODIGO.get(m.group(1)) if m else None


def tipo_por_asunto(asunto):
    a = asunto.lower()
    for k, t in (("proyecto de acuerdo", "Acuerdo"), ("proyecto de resoluci", "Resolución"), ("acuerdo", "Acuerdo"),
                 ("resoluci", "Resolución"), ("informe", "Informe"), ("dictamen", "Dictamen"), ("acta", "Acta")):
        if a.startswith(k):
            return t
    return "Otro"


def main():
    anios = [int(a) for a in sys.argv[1:]] or [datetime.now().year]
    datos = {"generado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
             "fuente": PORTAL, "anios": anios, "sesiones": []}
    # Si el portal no responde bien una página (p. ej. por su protección contra tráfico),
    # se conserva lo que ya se tenía de esa sesión en vez de borrarlo.
    previas = {}
    if OUT.exists():
        try:
            previas = {s["url"]: s for s in json.loads(OUT.read_text(encoding="utf-8"))["sesiones"]}
        except (ValueError, KeyError):
            previas = {}
    for anio in anios:
        rutas = sesiones(anio)
        print(f"{anio}: {len(rutas)} sesiones")
        if not rutas and previas:
            print("  ! no se pudo leer la lista de sesiones; se conservan los datos anteriores")
            return
        # Corrida ligera (la automática): solo se vuelven a leer las sesiones nuevas o de los
        # últimos DIAS_RECIENTES días; las demás ya no cambian y se toman de lo guardado.
        hoy = datetime.now(timezone.utc).date()
        def reciente(p):
            vieja = previas.get(PORTAL + p)
            if not LIGERA or not vieja or not vieja.get("fecha") or not vieja.get("puntos"):
                return True
            return (hoy - datetime.strptime(vieja["fecha"], "%Y-%m-%d").date()).days <= DIAS_RECIENTES
        leer = [p for p in rutas if reciente(p)]
        if LIGERA:
            print(f"  corrida ligera: se leen {len(leer)} sesiones nuevas o recientes")
        with ThreadPoolExecutor(2) as ex:
            leidas = dict(zip(leer, ex.map(lambda p: parsea_sesion(p, anio), leer)))
        res = [leidas[p] if p in leidas else previas[PORTAL + p] for p in rutas]
        # Segunda vuelta, más despacio, para las páginas que el portal no entregó bien.
        malas = [i for i, s in enumerate(res) if s is None or not s["fecha"]]
        if malas:
            print(f"  reintentando {len(malas)} páginas más despacio…")
            time.sleep(60)
            for i in malas:
                time.sleep(4)
                res[i] = parsea_sesion(rutas[i], anio)
        for p, s in zip(rutas, res):
            vieja = previas.get(PORTAL + p)
            if (s is None or not s["fecha"]) and vieja:
                print("  ! no se leyó bien, se conserva lo anterior:", p)
                s = vieja
            elif s is not None and not s["puntos"] and vieja and vieja["puntos"]:
                print("  ! salió vacía, se conserva lo anterior:", p)
                s = vieja
            if s is None or not s["fecha"]:
                print("  ! sin página:", p)
                continue
            print(f"  {s['fecha']} {s['tipo']:<15} {len(s['puntos']):>3} puntos  {p}")
            datos["sesiones"].append(s)

    # Los años que no se volvieron a leer se conservan tal cual (la corrida diaria lee solo el actual).
    nuevas = {s["url"] for s in datos["sesiones"]}
    for url, s in previas.items():
        if url not in nuevas and s.get("fecha") and int(s["fecha"][:4]) not in anios:
            datos["sesiones"].append(s)
    datos["anios"] = sorted({int(s["fecha"][:4]) for s in datos["sesiones"] if s.get("fecha")})

    # Cajas de plantilla sin llenar ("pegar el punto", "Lorem ipsum…").
    for s in datos["sesiones"]:
        s["puntos"] = [p for p in s["puntos"] if p["doc"] or p["anexos"] or
                       not re.search(r"\bpegar\b|lorem ipsum|^\W*$", p["asunto"] or "", re.I)]

    # Puntos copiados de otra sesión: su documento es de otra fecha y ese mismo documento
    # está como punto en la sesión de su fecha. (Un punto "Actas" cuyo documento es el acta
    # de una sesión anterior no se toca: esa acta no es un punto de la otra sesión.)
    dueno = {}
    for i, s in enumerate(datos["sesiones"]):
        md = (s["fecha"] or "")[5:]
        for p in s["puntos"]:
            if p["doc"] and fecha_archivo(p["doc"]) == md:
                dueno.setdefault(p["doc"], set()).add(i)
    for i, s in enumerate(datos["sesiones"]):
        md = (s["fecha"] or "")[5:]
        fuera = [p["punto"] for p in s["puntos"] if p["doc"] and fecha_archivo(p["doc"]) not in (None, md)
                 and dueno.get(p["doc"], set()) - {i}]
        if fuera:
            print(f"  · {s['url'].rsplit('/', 2)[-2]}: quité puntos copiados de otra sesión: {fuera}")
            s["puntos"] = [p for p in s["puntos"] if not (
                p["doc"] and fecha_archivo(p["doc"]) not in (None, md) and dueno.get(p["doc"], set()) - {i})]

    # Anexos copiados de otra sesión: su archivo es de otra fecha y además aparece
    # en dos o más sesiones (p. ej. el mismo .zip del 25 de junio en varias páginas).
    apariciones = {}
    for i, s in enumerate(datos["sesiones"]):
        for p in s["puntos"]:
            for a in p["anexos"]:
                apariciones.setdefault(a["url"], set()).add(i)
    quitados = 0
    for s in datos["sesiones"]:
        md = (s["fecha"] or "")[5:]
        for p in s["puntos"]:
            antes = len(p["anexos"])
            p["anexos"] = [a for a in p["anexos"] if not (
                len(apariciones[a["url"]]) > 1 and fecha_archivo(a["url"]) not in (None, md))]
            quitados += antes - len(p["anexos"])
    print("anexos copiados de otras sesiones quitados:", quitados)

    # El Repositorio Documental no deja consultas automáticas (responde 403), así que la
    # clave sale de ine/claves.json (registro del repositorio -> clave), que se llena a mano.
    # Cada documento lleva el enlace a su ficha en el repositorio, donde viene la clave.
    archivo_claves = OUT.with_name("claves.json")
    claves = json.loads(archivo_claves.read_text(encoding="utf-8")) if archivo_claves.exists() else {}
    metas = {h: {"clave": c} for h, c in claves.items()}

    for s in datos["sesiones"]:
        for p in s["puntos"]:
            tipo_a = tipo_por_asunto(p["asunto"])
            p["tipo"] = tipo_a if tipo_a != "Otro" else (tipo_por_archivo(p["doc"]) or "Otro")

    sin_clave = 0
    for s in datos["sesiones"]:
        for p in s["puntos"]:
            h = handle_de(p["doc"] or "")
            p["ficha"] = f"{REPO}/xmlui/handle/{h}" if h else ""
            m = metas.get(h) or {}
            p["clave"] = m.get("clave", "")
            p["fecha"] = m.get("fecha") or s["fecha"]
            if not p["asunto"] and m.get("titulo"):
                p["asunto"] = m["titulo"]
            for a in p["anexos"]:
                ma = metas.get(handle_de(a["url"] or "")) or {}
                if ma.get("clave") and ma["clave"] != p["clave"]:
                    a["clave"] = ma["clave"]
            if p["tipo"] in ("Acuerdo", "Resolución") and not p["clave"]:
                sin_clave += 1
    datos["sesiones"].sort(key=lambda s: (s["fecha"] or "", s["url"]))
    n = sum(len(s["puntos"]) for s in datos["sesiones"])
    print(f"listo: {len(datos['sesiones'])} sesiones, {n} puntos, {sin_clave} acuerdos/resoluciones sin clave")
    OUT.write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
