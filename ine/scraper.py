"""Junta los acuerdos, resoluciones e informes del Consejo General del INE
desde las páginas de sesiones de portal.ine.mx y les pone la clave
(INE/CGxx/AAAA) que viene en el Repositorio Documental del INE.

Escribe ine/data.json. Lo corre la acción "INE acuerdos" de GitHub.
Uso: python ine/scraper.py 2026 [2025 ...]
"""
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

PORTAL = "https://portal.ine.mx"
REPO = "https://repositoriodocumental.ine.mx"
OUT = Path(__file__).with_name("data.json")
S = requests.Session()
S.headers["User-Agent"] = "Mozilla/5.0 (consulta de acuerdos INE; gaabomx.github.io)"

MESES = {m: i for i, m in enumerate(
    "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(), 1)}
TIPO_CODIGO = {"ap": "Acuerdo", "rp": "Resolución", "ip": "Informe", "dp": "Dictamen"}


def get(url, tries=4, **kw):
    for i in range(tries):
        try:
            r = S.get(url, timeout=60, **kw)
            if r.status_code == 404:
                return None
            r.raise_for_status()
            return r
        except requests.RequestException as e:
            if i == tries - 1:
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
        links = [(limpia(a.get_text(" ")), a["href"].strip()) for a in w.find_all("a", href=True)
                 if a["href"].strip() and not a["href"].strip().startswith("#")]
        m = re.match(r"^Punto\s+([\d.]+[a-z]?)\b", texto, re.I)
        if m and tipo_w.startswith("icon-box"):
            actual = {"punto": m.group(1), "doc": links[0][1] if links else None,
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

    # Las plantillas de la página repiten cajas viejas (p. ej. un voto del PT de 2025)
    # en todos los puntos: se quitan los enlaces que salen en 2+ puntos y no son de esta sesión.
    cuenta = {}
    for p in puntos:
        for a in p["anexos"]:
            cuenta[a["url"]] = cuenta.get(a["url"], 0) + 1
    prefijo = None
    for p in puntos:
        if p["doc"]:
            prefijo = re.match(r"(CG[a-z]*\d{6}-\d{2})", p["doc"].rsplit("/", 1)[-1])
            if prefijo:
                prefijo = prefijo.group(1)
                break
    for p in puntos:
        p["anexos"] = [a for a in p["anexos"] if not (
            cuenta[a["url"]] > 1 and prefijo and prefijo not in a["url"])]
    sesion["puntos"] = puntos
    return sesion


def meta_repo(handle):
    r = get(f"{REPO}/rest/handle/{handle}?expand=metadata", headers={"Accept": "application/json"})
    if not r:
        return None
    try:
        j = r.json()
    except ValueError:
        return None
    md = {}
    for m in j.get("metadata", []):
        md.setdefault(m["key"], []).append(m["value"])
    return {
        "clave": "; ".join(md.get("dc.identifier.govdoc", [])),
        "tipo": (md.get("dc.type") or [""])[0],
        "titulo": (md.get("dc.title") or [""])[0],
        "fecha": (md.get("ine.sesion.fecha") or [""])[0],
        "punto": (md.get("ine.sesion.punto") or [""])[0],
    }


def tipo_por_archivo(url):
    m = re.search(r"-(ap|rp|ip|dp)-", (url or "").rsplit("/", 1)[-1])
    return TIPO_CODIGO.get(m.group(1)) if m else None


def tipo_por_asunto(asunto):
    a = asunto.lower()
    for k in ("acuerdo", "resolución", "informe", "dictamen", "proyecto de acuerdo", "proyecto de resolución"):
        if a.startswith(k):
            return {"proyecto de acuerdo": "Acuerdo", "proyecto de resolución": "Resolución"}.get(k, k.capitalize())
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

    # Claves desde el repositorio (documento principal y cada anexo del repositorio).
    handles = set()
    for s in datos["sesiones"]:
        for p in s["puntos"]:
            for u in [p["doc"]] + [a["url"] for a in p["anexos"]]:
                h = handle_de(u or "")
                if h:
                    handles.add(h)
    print("consultando", len(handles), "registros del repositorio…")
    with ThreadPoolExecutor(8) as ex:
        metas = dict(zip(handles, ex.map(meta_repo, handles)))

    sin_clave = 0
    for s in datos["sesiones"]:
        for p in s["puntos"]:
            m = metas.get(handle_de(p["doc"] or "")) or {}
            p["clave"] = m.get("clave", "")
            p["tipo"] = m.get("tipo") or tipo_por_archivo(p["doc"]) or tipo_por_asunto(p["asunto"])
            p["fecha"] = m.get("fecha") or s["fecha"]
            if not p["asunto"] and m.get("titulo"):
                p["asunto"] = m["titulo"]
            for a in p["anexos"]:
                ma = metas.get(handle_de(a["url"])) or {}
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
