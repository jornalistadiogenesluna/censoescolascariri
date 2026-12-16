#!/usr/bin/env python3
"""
ETL & Geoprocessing Pipeline — Atlas da Educação Básica na Região do Cariri (2016–2025)
- Reprojects municipiosCariri.geojson from EPSG:10857 (SIRGAS 2000 / Brazil Albers Equal Area)
  to EPSG:4326 (WGS 84) using QGIS/GDAL ogr2ogr.
- Extracts and aggregates Cariri-filtered views and tables from escolas_rurais_app.db:
    * tb_resumo_municipio_periodo (29 municipalities)
    * tb_resumo_municipio_ano (290 municipality-year rows)
    * tb_escolas_rurais_mapa (VIEW: 6,445 school-year rows, 900 unique rural schools)
    * tb_analise_geral_ano_uf (Ceará benchmark 2016-2025)
    * tb_resumo_anual_mat_doc_esc (Brasil benchmark 2016-2025)
- Outputs:
    * public/data/cariri_municipios_wgs84.geojson
    * public/data/cariri_dados.json
"""

import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
WORKSPACE_DIR = BASE_DIR.parent
DB_PATH = WORKSPACE_DIR / "escolas_rurais_app.db"
SRC_GEOJSON = WORKSPACE_DIR / "municipiosCariri.geojson"

OUT_DATA_DIR = BASE_DIR / "public" / "data"
OUT_GEOJSON = OUT_DATA_DIR / "cariri_municipios_wgs84.geojson"
OUT_JSON = OUT_DATA_DIR / "cariri_dados.json"

QGIS_O4W_ENV = r"C:\Program Files\QGIS 3.44.15\bin\o4w_env.bat"


def reproject_geojson():
    OUT_DATA_DIR.mkdir(parents=True, exist_ok=True)
    raw_reproj = OUT_DATA_DIR / "_tmp_wgs84.geojson"
    if raw_reproj.exists():
        raw_reproj.unlink()

    cmd = (
        f'call "{QGIS_O4W_ENV}" >nul && '
        f'ogr2ogr -f GeoJSON -s_srs EPSG:10857 -t_srs EPSG:4326 '
        f'-simplify 50 -lco COORDINATE_PRECISION=5 -lco RFC7946=YES '
        f'"{raw_reproj}" "{SRC_GEOJSON}"'
    )
    print("[GIS] Reprojecting EPSG:10857 -> EPSG:4326 via QGIS/GDAL ogr2ogr...")
    res = subprocess.run(cmd, shell=True, capture_output=True, text=True, errors="replace")
    if res.returncode != 0:
        print("STDOUT:", res.stdout)
        print("STDERR:", res.stderr)
        sys.exit(1)

    with open(raw_reproj, "r", encoding="utf-8") as f:
        gj = json.load(f)
    raw_reproj.unlink()

    # Verify WGS84 bounds
    lons, lats = [], []
    def walk(c):
        if isinstance(c[0], (int, float)):
            lons.append(c[0]); lats.append(c[1])
        else:
            for s in c:
                walk(s)

    for feat in gj["features"]:
        walk(feat["geometry"]["coordinates"])

    print(f"[GIS] Reprojected {len(gj['features'])} features.")
    print(f"[GIS] WGS84 BBox: lon=[{min(lons):.5f}, {max(lons):.5f}], lat=[{min(lats):.5f}, {max(lats):.5f}], vertices={len(lons)}")
    assert -42.0 < min(lons) < -37.0 and -9.0 < min(lats) < -5.5, "Unexpected WGS84 bounds!"
    return gj


def extract_database(gj):
    cariri_codes = sorted(int(f["properties"]["CD_MUN"]) for f in gj["features"])
    area_by_code = {int(f["properties"]["CD_MUN"]): float(f["properties"]["AREA_KM2"]) for f in gj["features"]}
    rgi_by_code = {int(f["properties"]["CD_MUN"]): f["properties"]["NM_RGI"] for f in gj["features"]}

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    ph = ",".join("?" for _ in cariri_codes)

    # 1. Period summary (29 municipalities)
    periodo_rows = cur.execute(
        f"SELECT * FROM tb_resumo_municipio_periodo WHERE CO_MUNICIPIO IN ({ph}) ORDER BY NO_MUNICIPIO",
        cariri_codes,
    ).fetchall()
    periodo = {}
    for r in periodo_rows:
        d = dict(r)
        cod = int(d["CO_MUNICIPIO"])
        d["AREA_KM2"] = round(area_by_code[cod], 3)
        d["NM_RGI"] = rgi_by_code[cod]
        d["densidade_ativas_2025_100km2"] = round((d["ativas_2025"] or 0) / d["AREA_KM2"] * 100, 2)
        d["razao_aluno_docente_2016"] = round(d["matriculas_2016"] / d["docentes_2016"], 2) if d["docentes_2016"] else 0.0
        d["razao_aluno_docente_2025"] = round(d["matriculas_2025"] / d["docentes_2025"], 2) if d["docentes_2025"] else 0.0
        periodo[str(cod)] = d

    # 2. Annual municipality summary (290 rows) + dependency counts from tb_escolas_rurais_mapa
    dep_rows = cur.execute(
        f"""
        SELECT ano, CO_MUNICIPIO,
               SUM(CASE WHEN TP_DEPENDENCIA = 1 THEN 1 ELSE 0 END) AS dep_federal,
               SUM(CASE WHEN TP_DEPENDENCIA = 2 THEN 1 ELSE 0 END) AS dep_estadual,
               SUM(CASE WHEN TP_DEPENDENCIA = 3 THEN 1 ELSE 0 END) AS dep_municipal,
               SUM(CASE WHEN TP_DEPENDENCIA = 4 THEN 1 ELSE 0 END) AS dep_privada
        FROM tb_escolas_rurais_mapa
        WHERE CO_MUNICIPIO IN ({ph})
        GROUP BY ano, CO_MUNICIPIO
        """,
        cariri_codes,
    ).fetchall()
    dep_map = {(int(r["ano"]), int(r["CO_MUNICIPIO"])): dict(r) for r in dep_rows}

    anual_rows = cur.execute(
        f"SELECT * FROM tb_resumo_municipio_ano WHERE CO_MUNICIPIO IN ({ph}) ORDER BY ano, NO_MUNICIPIO",
        cariri_codes,
    ).fetchall()
    anual = {}  # { "2016": { "2300101": {...} } }
    for r in anual_rows:
        d = dict(r)
        ano = str(d["ano"])
        cod = int(d["CO_MUNICIPIO"])
        dep = dep_map.get((int(d["ano"]), cod), {})
        d["dep_federal"] = dep.get("dep_federal", 0)
        d["dep_estadual"] = dep.get("dep_estadual", 0)
        d["dep_municipal"] = dep.get("dep_municipal", 0)
        d["dep_privada"] = dep.get("dep_privada", 0)
        d["AREA_KM2"] = round(area_by_code[cod], 3)
        d["NM_RGI"] = rgi_by_code[cod]
        d["razao_aluno_docente"] = round(d["total_matriculas"] / d["total_docentes"], 2) if d["total_docentes"] else 0.0
        d["densidade_ativas_100km2"] = round((d["ativas"] or 0) / d["AREA_KM2"] * 100, 2)
        anual.setdefault(ano, {})[str(cod)] = d

    # 3. Cariri regional annual series (computed from tb_escolas_rurais_mapa)
    serie_cariri_rows = cur.execute(
        f"""
        SELECT ano,
               COUNT(*) AS total_escolas,
               SUM(CASE WHEN TP_SITUACAO_FUNCIONAMENTO = 1 THEN 1 ELSE 0 END) AS ativas,
               SUM(CASE WHEN TP_SITUACAO_FUNCIONAMENTO IN (2, 3) THEN 1 ELSE 0 END) AS inativas,
               SUM(CASE WHEN TP_SITUACAO_FUNCIONAMENTO = 2 THEN 1 ELSE 0 END) AS paralisadas,
               SUM(CASE WHEN TP_SITUACAO_FUNCIONAMENTO = 3 THEN 1 ELSE 0 END) AS extintas,
               SUM(CASE WHEN TP_DEPENDENCIA = 1 THEN 1 ELSE 0 END) AS federais,
               SUM(CASE WHEN TP_DEPENDENCIA = 2 THEN 1 ELSE 0 END) AS estaduais,
               SUM(CASE WHEN TP_DEPENDENCIA = 3 THEN 1 ELSE 0 END) AS municipais,
               SUM(CASE WHEN TP_DEPENDENCIA = 4 THEN 1 ELSE 0 END) AS privadas,
               SUM(qt_matriculas) AS matriculas,
               SUM(qt_docentes) AS docentes,
               SUM(qt_funcionarios) AS funcionarios,
               SUM(CASE WHEN alerta_censo != 'REGULAR' THEN 1 ELSE 0 END) AS alertas
        FROM tb_escolas_rurais_mapa
        WHERE CO_MUNICIPIO IN ({ph})
        GROUP BY ano
        ORDER BY ano
        """,
        cariri_codes,
    ).fetchall()
    serie_cariri = []
    for r in serie_cariri_rows:
        d = dict(r)
        d["razao_aluno_docente"] = round(d["matriculas"] / d["docentes"], 2) if d["docentes"] else 0.0
        serie_cariri.append(d)

    # 4. Benchmarks: Ceará (tb_analise_geral_ano_uf) and Brasil (tb_resumo_anual_mat_doc_esc)
    ce_rows = cur.execute(
        "SELECT ano, total_escolas_rurais, escolas_rurais_ativas, escolas_rurais_inativas, total_matriculas_rurais, total_docentes_rurais FROM tb_analise_geral_ano_uf WHERE NO_UF = 'Ceará' ORDER BY ano"
    ).fetchall()
    br_rows = cur.execute(
        "SELECT ano, total_escolas_rurais, escolas_rurais_ativas, escolas_rurais_inativas, total_matriculas_rurais, total_docentes_rurais, razao_aluno_docente FROM tb_resumo_anual_mat_doc_esc ORDER BY ano"
    ).fetchall()

    # 5. Compact school-level records from VIEW tb_escolas_rurais_mapa (6,445 rows)
    # Compact array format: [ano, co_entidade, no_entidade, co_municipio, tp_dep, tp_sit, mat, doc, func, alerta_flag]
    esc_rows = cur.execute(
        f"""
        SELECT ano, CO_ENTIDADE, NO_ENTIDADE, CO_MUNICIPIO, TP_DEPENDENCIA,
               TP_SITUACAO_FUNCIONAMENTO, qt_matriculas, qt_docentes, qt_funcionarios, alerta_censo
        FROM tb_escolas_rurais_mapa
        WHERE CO_MUNICIPIO IN ({ph})
        ORDER BY ano DESC, CO_MUNICIPIO, NO_ENTIDADE
        """,
        cariri_codes,
    ).fetchall()
    escolas = [
        [
            int(r["ano"]),
            int(r["CO_ENTIDADE"]),
            r["NO_ENTIDADE"],
            int(r["CO_MUNICIPIO"]),
            int(r["TP_DEPENDENCIA"] or 0),
            int(r["TP_SITUACAO_FUNCIONAMENTO"] or 0),
            int(r["qt_matriculas"] or 0),
            int(r["qt_docentes"] or 0),
            int(r["qt_funcionarios"] or 0),
            0 if r["alerta_censo"] == "REGULAR" else 1,
        ]
        for r in esc_rows
    ]

    # Enrich GeoJSON properties with key period summary fields for direct GIS/QGIS compatibility
    for feat in gj["features"]:
        cod = str(feat["properties"]["CD_MUN"])
        p = periodo.get(cod, {})
        feat["properties"].update({
            "escolas_unicas_periodo": p.get("escolas_unicas_periodo", 0),
            "ativas_2016": p.get("ativas_2016", 0),
            "ativas_2025": p.get("ativas_2025", 0),
            "saldo_ativas_2016_2025": p.get("saldo_ativas_2016_2025", 0),
            "var_pct_ativas_2016_2025": p.get("var_pct_ativas_2016_2025", 0.0),
            "matriculas_2016": p.get("matriculas_2016", 0),
            "matriculas_2025": p.get("matriculas_2025", 0),
            "var_pct_matriculas_2016_2025": p.get("var_pct_matriculas_2016_2025", 0.0),
            "docentes_2016": p.get("docentes_2016", 0),
            "docentes_2025": p.get("docentes_2025", 0),
        })

    # Write enriched WGS84 GeoJSON
    with open(OUT_GEOJSON, "w", encoding="utf-8") as f:
        json.dump(gj, f, ensure_ascii=False, separators=(",", ":"))

    payload = {
        "metadata": {
            "titulo": "Atlas da Educação Básica na Região do Cariri - 2016-2025",
            "fonte": "Censo Escolar da Educação Básica (INEP/MEC) — Escolas Rurais (2016–2025)",
            "crs_original": "EPSG:10857 (SIRGAS 2000 / Brazil Albers Equal Area)",
            "crs_web": "EPSG:4326 (WGS 84)",
            "total_municipios": len(cariri_codes),
            "anos": [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025],
            "total_escolas_unicas": len({e[1] for e in escolas}),
            "total_registros_view": len(escolas),
            "views_utilizadas": [
                "tb_escolas_rurais_mapa",
                "tb_resumo_municipio_periodo",
                "tb_resumo_municipio_ano",
                "tb_analise_geral_ano_uf",
                "tb_resumo_anual_mat_doc_esc",
            ],
            "escolas_schema": [
                "ano", "co_entidade", "no_entidade", "co_municipio",
                "tp_dependencia", "tp_situacao", "matriculas", "docentes", "funcionarios", "alerta"
            ],
        },
        "periodo": periodo,
        "anual": anual,
        "serie_cariri": serie_cariri,
        "benchmarks": {
            "ceara": [dict(r) for r in ce_rows],
            "brasil": [dict(r) for r in br_rows],
        },
        "escolas": escolas,
    }

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    print(f"[ETL] Saved {OUT_GEOJSON} ({OUT_GEOJSON.stat().st_size / 1024:.1f} KB)")
    print(f"[ETL] Saved {OUT_JSON} ({OUT_JSON.stat().st_size / 1024:.1f} KB)")
    conn.close()


if __name__ == "__main__":
    gj = reproject_geojson()
    extract_database(gj)
    print("[DONE] ETL & GIS pipeline completed successfully.")
