# Atlas da Educação Rural na Região do Cariri (2016–2025)

[![Deploy Atlas do Cariri no GitHub Pages](https://github.com/jornalistadiogenesluna/censo_escolas_cariri/actions/workflows/deploy-gh-pages.yml/badge.svg)](https://github.com/jornalistadiogenesluna/censo_escolas_cariri/actions/workflows/deploy-gh-pages.yml)

Web App cartográfico e analítico sobre a evolução das **escolas rurais da Educação Básica** nos **29 municípios da Região do Cariri (Ceará)** entre **2016 e 2025**, a partir dos microdados consolidados do Censo Escolar (INEP/MEC) e da malha municipal oficial (IBGE).

---

## Principais Funcionalidades

1. **Mapa Coroplético Interativo (Leaflet + EPSG:4326)**
   - 9 indicadores temáticos (Escolas Ativas, Matrículas, Docentes, Razão Aluno/Docente, Inativas, Densidade por 100 km², Saldo 2016–2025, Variação % de Escolas e Matrículas).
   - Linha do tempo interativa (**2016–2025**) com botão de reprodução automática.
   - Classificação estatística selecionável: **Quebras Naturais (Jenks)** e **Quantis (5 classes)** + escalas divergentes centradas em zero para saldos/variações.
   - Filtro por Região Geográfica Imediata (**RGI Juazeiro do Norte** e **RGI Brejo Santo**).
   - 4 mapas-base (CartoDB Claro, CartoDB Escuro, OpenStreetMap e Satélite Esri), rótulos opcionais e exportação de GeoJSON enriquecido pronto para QGIS.
2. **Perfil Municipal & Escolas (`tb_escolas_rurais_mapa`)**
   - Clique em qualquer município para inspecionar KPIs decenais, série histórica de 10 anos e lista pesquisável das escolas rurais daquele município/ano.
3. **Análise Regional & Benchmark (Cariri × Ceará × Brasil)**
   - Série histórica empilhada (Ativas, Paralisadas, Extintas) × Matrículas, índice comparativo base `2016 = 100` (Cariri vs. Ceará vs. Brasil) e distribuição por dependência administrativa.
4. **Ranking Municipal & Catálogo Completo (900 escolas únicas / 6.445 registros)**
   - Tabelas ordenáveis, busca por nome/código INEP, filtros combinados e exportação direta em **CSV (UTF-8 com BOM)**.
5. **Analista IA Geoespacial (`@google/genai` — `gemini-4-hydrogen`)**
   - Diagnósticos determinísticos automáticos + consulta interativa opcional via chave própria da Gemini API armazenada apenas em `sessionStorage` (100% client-side, compatível com planos gratuitos).

---

## Metodologia Geoespacial e Views Utilizadas

- **Projeção original (`municipiosCariri.geojson`)**: `EPSG:10857` (SIRGAS 2000 / Brazil Albers Equal Area).
- **Reprojeção Web (QGIS 3.44 / GDAL `ogr2ogr`)**: `EPSG:4326` (WGS 84), precisão de 5 casas decimais (~1,1 m), padrão RFC 7946.
- **Views e tabelas filtradas do banco `escolas_rurais_app.db`** (para os 29 códigos IBGE do Cariri):
  - `tb_escolas_rurais_mapa` *(VIEW)* — 6.445 registros escola-ano (900 escolas rurais únicas)
  - `tb_resumo_municipio_periodo` — síntese decenal 2016–2025 dos 29 municípios
  - `tb_resumo_municipio_ano` — 290 registros anuais (29 municípios × 10 anos)
  - `tb_analise_geral_ano_uf` — benchmark estadual (Ceará)
  - `tb_resumo_anual_mat_doc_esc` — benchmark nacional (Brasil)

---

## Estrutura de Pastas

```text
atlas-educacao-cariri/
├── public/                              # Raiz de hospedagem (GitHub Pages e Firebase Spark)
│   ├── index.html
│   ├── 404.html
│   ├── .nojekyll
│   ├── css/styles.css
│   ├── js/
│   │   ├── app.js
│   │   ├── map.js
│   │   ├── charts.js
│   │   └── gemini-analyst.js
│   └── data/
│       ├── cariri_municipios_wgs84.geojson
│       └── cariri_dados.json
├── standalone/
│   └── atlas-educacao-cariri-standalone.html  # Versão HTML única autocontida (abre direto no navegador)
├── scripts/
│   └── build_data.py                    # Pipeline reproduzível ETL + GDAL/QGIS
├── .github/workflows/deploy-gh-pages.yml
├── firebase.json                        # Configuração Firebase Hosting (Plano Spark gratuito)
├── .firebaserc
└── README.md
```

---

## Como Executar Localmente

### Opção 1 — Versão HTML Única (sem servidor)
Abra diretamente no navegador o arquivo:
`standalone/atlas-educacao-cariri-standalone.html`

### Opção 2 — Web App Modular
```bash
cd public
python -m http.server 8080
# Acesse http://localhost:8080
```

---

## Regra Fundamental de Deploy

> **PROIBIDO DEPLOY NO FIREBASE HOSTING:** Este projeto **não deve** ser publicado no Firebase Hosting. A única hospedagem autorizada é o **GitHub Pages** (`https://jornalistadiogenesluna.github.io/censo_escolas_cariri/`).

---

## Deploy no GitHub Pages

- **Repositório oficial:** `https://github.com/jornalistadiogenesluna/censo_escolas_cariri`
- **URL publicada (GitHub Pages):** `https://jornalistadiogenesluna.github.io/censo_escolas_cariri/`

1. Envie os arquivos da raiz de `atlas-educacao-cariri/` para a raiz da branch `main` do repositório.
2. No GitHub, acesse **Settings → Pages → Build and deployment → Source** e selecione **GitHub Actions**.
3. O workflow `.github/workflows/deploy-gh-pages.yml` publicará automaticamente a pasta `public/` a cada push na branch `main`.
