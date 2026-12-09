"""Junta los acuerdos, resoluciones e informes del Consejo General del INE
desde las páginas de sesiones de portal.ine.mx y les pone la clave
(INE/CGxx/AAAA), que se lee del encabezado de cada documento.

Escribe ine/data.json. Lo corre la acción "INE acuerdos" de GitHub.
Uso: python ine/scraper.py 2026 [2025 ...]
"""
import io
import json
import re
import sys
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import requests
from bs4 import BeautifulSoup
from pypdf import PdfReader

PORTAL = "https://portal.ine.mx"
REPO = "https://repositoriodocumental.ine.mx"
OUT = Path(__file__).with_name("data.json")
S = requests.Session()
S.headers["User-Agent"] = "Mozilla/5.0 (consulta de acuerdos INE; gaabomx.github.io)"

MESES = {m: i for i, m in enumerate(
    "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(), 1)}
ESTADOS = {}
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
        if m and tipo_w.startswith("icon-box"):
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

    quitados = [p["punto"] for p in puntos if p["doc"] and ajeno(p["doc"])]
    puntos = [p for p in puntos if not (p["doc"] and ajeno(p["doc"]))]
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


LIMITE_PDFS = 200  # documentos nuevos por corrida, para no cargar al servidor del INE


def clave_de_pdf(url, anio):
    """Primera clave INE/CGnnn/AAAA del año de la sesión en la primera página."""
    r = get(url, tries=2, silencio=True)
    if r is None:
        return None, "sin respuesta"
    if len(r.content) > 40_000_000:
        return None, "muy grande"
    try:
        texto = PdfReader(io.BytesIO(r.content)).pages[0].extract_text() or ""
    except Exception as e:  # PDF dañado o escaneado
        return None, f"no se pudo leer ({type(e).__name__})"
    texto = re.sub(r"\s+", "", texto)
    m = re.search(rf"INE/CG(\d+)/{anio}", texto)
    return (f"INE/CG{m.group(1)}/{anio}" if m else None), "sin clave en la primera página"


def claves_de_pdfs(pendientes):
    if not pendientes:
        return {}
    print(f"leyendo la clave de {len(pendientes)} documentos…")
    nuevas, fallas, bloqueos = {}, [], 0
    for h, url, anio in pendientes:
        ESTADOS.clear()
        clave, motivo = clave_de_pdf(url, anio)
        if 403 in ESTADOS or 429 in ESTADOS:
            bloqueos += 1
            if bloqueos >= 3:
                print("  ! el repositorio no deja descargar documentos; se dejan sin clave")
                break
        if clave:
            nuevas[h] = clave
        else:
            fallas.append((url.rsplit("/", 1)[-1], motivo))
        time.sleep(1)
    print(f"  claves nuevas: {len(nuevas)}; sin leer: {len(fallas)}")
    for f in fallas[:40]:
        print("   -", *f)
    return nuevas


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
    for anio in anios:
        rutas = sesiones(anio)
        print(f"{anio}: {len(rutas)} sesiones")
        with ThreadPoolExecutor(6) as ex:
            res = list(ex.map(lambda p: parsea_sesion(p, anio), rutas))
        for p, s in zip(rutas, res):
            if s is None:
                print("  ! sin página:", p)
                continue
            print(f"  {s['fecha']} {s['tipo']:<15} {len(s['puntos']):>3} puntos  {p}")
            datos["sesiones"].append(s)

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

    # Las claves que faltan se leen del encabezado del propio documento (primera página),
    # una sola vez por documento: quedan guardadas en claves.json.
    pendientes = []
    for s in datos["sesiones"]:
        for p in s["puntos"]:
            h = handle_de(p["doc"] or "")
            if h and h not in claves and p["tipo"] in ("Acuerdo", "Resolución") and \
                    (p["doc"] or "").lower().endswith(".pdf"):
                pendientes.append((h, p["doc"], (s["fecha"] or "")[:4]))
    nuevas = claves_de_pdfs(pendientes[:LIMITE_PDFS])
    if nuevas:
        claves.update(nuevas)
        archivo_claves.write_text(json.dumps(dict(sorted(claves.items())), ensure_ascii=False, indent=1),
                                  encoding="utf-8")
        metas = {h: {"clave": c} for h, c in claves.items()}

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
