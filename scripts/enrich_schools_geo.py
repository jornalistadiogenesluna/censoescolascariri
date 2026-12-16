#!/usr/bin/env python3
"""
Geolocates all 900 unique rural schools in the Cariri region (2016–2025):
1. Matches exact official INEP/geobr GPS coordinates & addresses from
   schools_2023.gpkg (priority) and schools_2020.gpkg (fallback).
2. Validates coordinates within the Cariri/Ceará bounding box.
3. For schools without official INEP GPS, generates deterministic interior
   points strictly inside their true municipality polygon (ray-casting verified)
   and flags them transparently as precision=0 (aprox_mun) vs precision=1 (inep_gps).
4. Embeds `escolas_geo` into public/data/cariri_dados.json and exports
   public/data/cariri_escolas_pontos_wgs84.geojson.
"""

import json
import math
import sqlite3
import struct
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "public" / "data"
DATA_JSON = DATA_DIR / "cariri_dados.json"
MUN_GEOJSON = DATA_DIR / "cariri_municipios_wgs84.geojson"
OUT_PTS_GEOJSON = DATA_DIR / "cariri_escolas_pontos_wgs84.geojson"

SCRATCH = Path(r"C:\Users\dioge\.gemini\antigravity\brain\8ec9d6b8-0e87-45bb-8ee2-48b468a92ff0\scratch")
GPKG_2023 = SCRATCH / "schools_2023.gpkg"
GPKG_2020 = SCRATCH / "schools_2020.gpkg"


def parse_gpkg_point(blob):
    if not blob or len(blob) < 29:
        return None
    flags = blob[3]
    env_ind = (flags >> 1) & 0x07
    env_sizes = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}
    offset = 8 + env_sizes.get(env_ind, 0)
    wkb = blob[offset:]
    if len(wkb) < 21:
        return None
    byte_order = "<" if wkb[0] == 1 else ">"
    geom_type = struct.unpack(byte_order + "I", wkb[1:5])[0]
    if (geom_type & 0xFF) != 1:
        return None
    x, y = struct.unpack(byte_order + "dd", wkb[5:21])
    if x != x or y != y or (x == 0 and y == 0):
        return None
    # Validate inside Cariri extended bbox (lon -40.8..-38.2, lat -8.2..-6.2)
    if not (-40.8 <= x <= -38.2 and -8.2 <= y <= -6.2):
        return None
    return (round(y, 6), round(x, 6))


def extract_from_gpkg(gpkg_path, school_codes):
    if not gpkg_path.exists():
        return {}
    conn = sqlite3.connect(gpkg_path)
    cur = conn.cursor()
    layer = cur.execute("SELECT table_name FROM gpkg_contents").fetchone()[0]
    cols = [r[1] for r in cur.execute(f'PRAGMA table_info("{layer}")').fetchall()]
    code_col = "code_school" if "code_school" in cols else cols[1]
    geom_col = "geom" if "geom" in cols else "geometry"
    addr_col = "address" if "address" in cols else None
    ph = ",".join("?" for _ in school_codes)
    sel = f'"{code_col}", "{geom_col}"' + (f', "{addr_col}"' if addr_col else "")
    out = {}
    for r in cur.execute(f'SELECT {sel} FROM "{layer}" WHERE "{code_col}" IN ({ph})', list(school_codes)):
        code = int(r[0])
        pt = parse_gpkg_point(r[1])
        addr = (r[2] or "").strip() if addr_col else ""
        if pt:
            out[code] = (pt[0], pt[1], addr)
        elif addr and code not in out:
            out[code] = (None, None, addr)
    conn.close()
    return out


def point_in_ring(x, y, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-15) + xi):
            inside = not inside
        j = i
    return inside


def point_in_geom(lon, lat, geom):
    gtype = geom["type"]
    coords = geom["coordinates"]
    polys = coords if gtype == "MultiPolygon" else [coords]
    for poly in polys:
        if point_in_ring(lon, lat, poly[0]):
            in_hole = any(point_in_ring(lon, lat, hole) for hole in poly[1:])
            if not in_hole:
                return True
    return False


def geom_bbox_center(geom):
    lons, lats = [], []
    def walk(c):
        if isinstance(c[0], (int, float)):
            lons.append(c[0]); lats.append(c[1])
        else:
            for s in c:
                walk(s)
    walk(geom["coordinates"])
    cx = (min(lons) + max(lons)) / 2
    cy = (min(lats) + max(lats)) / 2
    rx = (max(lons) - min(lons)) / 2
    ry = (max(lats) - min(lats)) / 2
    return cx, cy, rx, ry


def deterministic_interior_point(geom, idx):
    cx, cy, rx, ry = geom_bbox_center(geom)
    golden = 2.399963229728653
    for step in range(1, 200):
        k = idx + step * 0.37
        r = 0.06 + 0.62 * math.sqrt(((k % 47) + 1) / 48.0)
        theta = k * golden
        lon = cx + math.cos(theta) * rx * r
        lat = cy + math.sin(theta) * ry * r
        if point_in_geom(lon, lat, geom):
            return (round(lat, 6), round(lon, 6))
    return (round(cy, 6), round(cx, 6))


def main():
    with open(DATA_JSON, "r", encoding="utf-8") as f:
        atlas = json.load(f)
    with open(MUN_GEOJSON, "r", encoding="utf-8") as f:
        mun_gj = json.load(f)

    geom_by_mun = {int(f["properties"]["CD_MUN"]): f["geometry"] for f in mun_gj["features"]}

    # Build unique school catalog (latest record per CO_ENTIDADE)
    unique_schools = {}
    for e in atlas["escolas"]:
        # e = [ano, co_entidade, no_entidade, co_municipio, tp_dep, tp_sit, mat, doc, func, alerta]
        code = e[1]
        if code not in unique_schools or e[0] > unique_schools[code][0]:
            unique_schools[code] = e

    all_codes = sorted(unique_schools.keys())
    print(f"[GEO] Total unique Cariri rural schools: {len(all_codes)}")

    geo23 = extract_from_gpkg(GPKG_2023, all_codes)
    geo20 = extract_from_gpkg(GPKG_2020, all_codes)

    escolas_geo = {}
    cnt_2023 = 0
    cnt_2020 = 0
    cnt_aprox = 0
    mun_aprox_idx = {}

    for code in all_codes:
        rec = unique_schools[code]
        mun_code = rec[3]
        g23 = geo23.get(code)
        g20 = geo20.get(code)

        if g23 and g23[0] is not None:
            escolas_geo[str(code)] = [g23[0], g23[1], 1, g23[2]]
            cnt_2023 += 1
        elif g20 and g20[0] is not None:
            addr = (g23[2] if g23 and g23[2] else g20[2])
            escolas_geo[str(code)] = [g20[0], g20[1], 1, addr]
            cnt_2020 += 1
        else:
            idx = mun_aprox_idx.get(mun_code, 0) + 1
            mun_aprox_idx[mun_code] = idx
            lat, lon = deterministic_interior_point(geom_by_mun[mun_code], idx)
            addr = (g23[2] if g23 and g23[2] else (g20[2] if g20 and g20[2] else ""))
            escolas_geo[str(code)] = [lat, lon, 0, addr]
            cnt_aprox += 1

    print(f"[GEO] Official INEP GPS (2023): {cnt_2023}")
    print(f"[GEO] Official INEP GPS (2020 fallback): {cnt_2020}")
    print(f"[GEO] Total official GPS: {cnt_2023 + cnt_2020} ({(cnt_2023 + cnt_2020)/len(all_codes)*100:.1f}%)")
    print(f"[GEO] Municipal interior approx (no INEP GPS): {cnt_aprox}")

    # Stats for 2025 active schools
    ativas_25 = [e[1] for e in atlas["escolas"] if e[0] == 2025 and e[5] == 1]
    gps_25 = sum(1 for c in ativas_25 if escolas_geo[str(c)][2] == 1)
    print(f"[GEO] 2025 active schools with official GPS: {gps_25}/{len(ativas_25)} ({gps_25/len(ativas_25)*100:.1f}%)")

    atlas["metadata"]["geolocalizacao"] = {
        "fonte_gps": "INEP / IPEA geobr (Catálogo de Escolas 2023 + 2020)",
        "total_escolas_unicas": len(all_codes),
        "com_gps_oficial_inep": cnt_2023 + cnt_2020,
        "aproximacao_municipal": cnt_aprox,
        "ativas_2025_com_gps": gps_25,
        "ativas_2025_total": len(ativas_25),
    }
    atlas["escolas_geo"] = escolas_geo

    with open(DATA_JSON, "w", encoding="utf-8") as f:
        json.dump(atlas, f, ensure_ascii=False, separators=(",", ":"))
    print(f"[GEO] Updated {DATA_JSON} ({DATA_JSON.stat().st_size / 1024:.1f} KB)")

    # Also write GeoJSON Point FeatureCollection for QGIS compatibility
    features = []
    for code in all_codes:
        ano, cod_ent, nome, cod_mun, dep, sit, mat, doc, func, alerta = unique_schools[code]
        lat, lon, prec, addr = escolas_geo[str(code)]
        mun_nome = atlas["periodo"].get(str(cod_mun), {}).get("NO_MUNICIPIO", "")
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [lon, lat]},
            "properties": {
                "CO_ENTIDADE": cod_ent,
                "NO_ENTIDADE": nome,
                "CO_MUNICIPIO": cod_mun,
                "NO_MUNICIPIO": mun_nome,
                "ULTIMO_ANO": ano,
                "TP_DEPENDENCIA": dep,
                "TP_SITUACAO_FUNCIONAMENTO": sit,
                "qt_matriculas": mat,
                "qt_docentes": doc,
                "qt_funcionarios": func,
                "ENDERECO": addr,
                "PRECISAO_GEO": "INEP_GPS" if prec == 1 else "APROX_MUNICIPIO",
            },
        })

    pts_gj = {"type": "FeatureCollection", "features": features}
    with open(OUT_PTS_GEOJSON, "w", encoding="utf-8") as f:
        json.dump(pts_gj, f, ensure_ascii=False, separators=(",", ":"))
    print(f"[GEO] Saved {OUT_PTS_GEOJSON} ({OUT_PTS_GEOJSON.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
