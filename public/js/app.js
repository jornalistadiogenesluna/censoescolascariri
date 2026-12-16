/* ==========================================================================
   Main Application Controller — Atlas da Educação Básica do Cariri (2016–2025)
   ========================================================================== */

(() => {
  const DEP_LABELS = { 1: "Federal", 2: "Estadual", 3: "Municipal", 4: "Privada" };
  const SIT_LABELS = { 1: "Em Atividade", 2: "Paralisada", 3: "Extinta" };
  const LOC_LABELS = { 1: "Urbana", 2: "Rural" };
  const SIT_BADGE = { 1: "badge-ativa", 2: "badge-paralisada", 3: "badge-extinta" };

  let DATA = null;
  let GEOJSON = null;

  const state = {
    tab: "map",
    year: 2025,
    indicator: "ativas",
    rgi: "ALL",
    classMethod: "jenks",
    pinFilter: "ALL",
    selectedMun: null,
    playing: false,
    playTimer: null,
    rankingSort: { col: "val", dir: "desc" },
    catalogPage: 1,
    catalogPageSize: 50,
  };

  const fmtInt = (n) => (n == null || Number.isNaN(Number(n)) ? "—" : Math.round(Number(n)).toLocaleString("pt-BR"));
  const fmtPct = (n) => (n == null || Number.isNaN(Number(n)) ? "—" : `${n > 0 ? "+" : ""}${Number(n).toFixed(1).replace(".", ",")}%`);
  const fmtDec = (n, d = 1) => (n == null || Number.isNaN(Number(n)) ? "—" : Number(n).toFixed(d).replace(".", ","));
  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  async function loadResources() {
    if (window.__ATLAS_DATA__ && window.__ATLAS_GEOJSON__) {
      DATA = window.__ATLAS_DATA__;
      GEOJSON = window.__ATLAS_GEOJSON__;
      return;
    }
    const [gjRes, dataRes] = await Promise.all([
      fetch("data/cariri_municipios_wgs84.geojson"),
      fetch("data/cariri_dados.json"),
    ]);
    if (!gjRes.ok || !dataRes.ok) {
      throw new Error("Falha ao carregar os dados geográficos.");
    }
    GEOJSON = await gjRes.json();
    DATA = await dataRes.json();
  }

  function getFilteredMunCodes() {
    return Object.keys(DATA.periodo).filter((cod) => {
      if (state.rgi === "ALL") return true;
      return DATA.periodo[cod].NM_RGI === state.rgi;
    });
  }

  function aggregateYear(year, codes) {
    const bucket = DATA.anual[String(year)] || {};
    const out = {
      ano: year,
      total_escolas: 0,
      ativas: 0,
      urbanas_ativas: 0,
      rurais_ativas: 0,
      inativas: 0,
      paralisadas: 0,
      extintas: 0,
      matriculas: 0,
      matriculas_urbanas: 0,
      matriculas_rurais: 0,
      docentes: 0,
      docentes_urbanos: 0,
      docentes_rurais: 0,
      municipais: 0,
      estaduais: 0,
      federais: 0,
      privadas: 0,
    };
    for (const c of codes) {
      const r = bucket[c];
      if (!r) continue;
      out.total_escolas += r.total_escolas || 0;
      out.ativas += r.ativas || 0;
      out.urbanas_ativas += r.urbanas_ativas || 0;
      out.rurais_ativas += r.rurais_ativas || 0;
      out.inativas += r.inativas || 0;
      out.paralisadas += r.paralisadas || 0;
      out.extintas += r.extintas || 0;
      out.matriculas += r.total_matriculas || 0;
      out.matriculas_urbanas += r.matriculas_urbanas || 0;
      out.matriculas_rurais += r.matriculas_rurais || 0;
      out.docentes += r.total_docentes || 0;
      out.docentes_urbanos += r.docentes_urbanos || 0;
      out.docentes_rurais += r.docentes_rurais || 0;
      out.municipais += r.dep_municipal || 0;
      out.estaduais += r.dep_estadual || 0;
      out.federais += r.dep_federal || 0;
      out.privadas += r.dep_privada || 0;
    }
    out.razao = out.docentes > 0 ? out.matriculas / out.docentes : 0;
    return out;
  }

  function renderMapKPIs() {
    const codes = getFilteredMunCodes();
    const cur = aggregateYear(state.year, codes);
    const y16 = aggregateYear(2016, codes);
    const y25 = aggregateYear(2025, codes);
    const saldo = y25.ativas - y16.ativas;
    const pct = y16.ativas > 0 ? (saldo / y16.ativas) * 100 : 0;

    document.getElementById("kpi-ativas").textContent = fmtInt(cur.ativas);
    document.getElementById("kpi-ativas-sub").textContent = `${fmtInt(cur.urbanas_ativas)} urb. · ${fmtInt(cur.rurais_ativas)} rur.`;
    document.getElementById("kpi-matriculas").textContent = fmtInt(cur.matriculas);
    document.getElementById("kpi-matriculas-sub").textContent = `${fmtInt(cur.matriculas_urbanas)} urb. · ${fmtInt(cur.matriculas_rurais)} rur.`;
    document.getElementById("kpi-docentes").textContent = fmtInt(cur.docentes);
    document.getElementById("kpi-docentes-sub").textContent = `Razão ${fmtDec(cur.razao)} al./doc.`;
    document.getElementById("kpi-inativas").textContent = fmtInt(cur.inativas);
    document.getElementById("kpi-inativas-sub").textContent = `${fmtInt(cur.paralisadas)} paral. · ${fmtInt(cur.extintas)} ext.`;
    document.getElementById("kpi-saldo").textContent = `${saldo > 0 ? "+" : ""}${fmtInt(saldo)}`;
    document.getElementById("kpi-saldo").className = `k-val tabular ${saldo < 0 ? "delta-neg" : saldo > 0 ? "delta-pos" : ""}`;
    document.getElementById("kpi-saldo-sub").textContent = `2016–2025 (${fmtPct(pct)})`;
  }

  function renderSidebarRanking() {
    const listEl = document.getElementById("sidebar-ranking-list");
    const badgeEl = document.getElementById("sidebar-ranking-badge");
    if (!listEl || !badgeEl) return;

    const ind = AtlasMap.INDICATORS[state.indicator];
    const codes = getFilteredMunCodes();
    const rows = codes
      .map((cd) => ({
        cd,
        nome: DATA.periodo[cd].NO_MUNICIPIO,
        val: AtlasMap.getValueForMun(DATA, cd, state.indicator, state.year),
      }))
      .sort((a, b) => (b.val ?? -Infinity) - (a.val ?? -Infinity));

    const maxAbs = Math.max(...rows.map((r) => Math.abs(Number(r.val) || 0)), 1);
    badgeEl.textContent = ind.type === "anual" ? `${state.year} · ${rows.length} mun.` : `2016–2025 · ${rows.length} mun.`;

    listEl.innerHTML = rows
      .map((r, i) => {
        const num = Number(r.val) || 0;
        const pct = Math.max(4, Math.min(100, (Math.abs(num) / maxAbs) * 100));
        const barCls = ind.diverging ? (num > 0 ? "pos" : num < 0 ? "neg" : "") : "";
        const valCls = ind.diverging ? (num > 0 ? "delta-pos" : num < 0 ? "delta-neg" : "") : "";
        const isSel = state.selectedMun === r.cd;
        return `
          <div class="mini-rank-row ${isSel ? "selected" : ""}" data-cd="${r.cd}" title="Clique para selecionar ${r.nome}">
            <span class="mini-rank-pos">${i + 1}º</span>
            <div class="mini-rank-main">
              <span class="mini-rank-name">${r.nome}</span>
              <div class="mini-rank-bar-bg">
                <div class="mini-rank-bar ${barCls}" style="width:${pct.toFixed(1)}%"></div>
              </div>
            </div>
            <span class="mini-rank-val tabular ${valCls}">${ind.format(r.val)}</span>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll(".mini-rank-row[data-cd]").forEach((row) => {
      row.addEventListener("click", () => {
        const cd = row.dataset.cd;
        state.selectedMun = state.selectedMun === cd ? null : cd;
        if (state.selectedMun) {
          AtlasMap.focusMunicipality(state.selectedMun);
        } else {
          AtlasMap.resetZoom();
        }
        updateAll();
      });
    });
  }

  function renderSidebar() {
    renderSidebarRanking();
    const titleEl = document.getElementById("sidebar-title");
    const metaEl = document.getElementById("sidebar-meta");
    const clearBtn = document.getElementById("btn-clear-mun");
    const statsEl = document.getElementById("sidebar-stats");
    const schoolsSection = document.getElementById("sidebar-schools-section");
    const schoolListEl = document.getElementById("sidebar-school-list");
    const schoolCountEl = document.getElementById("sidebar-school-count");

    if (!state.selectedMun || !DATA.periodo[state.selectedMun]) {
      // Regional overview
      const codes = getFilteredMunCodes();
      const cur = aggregateYear(state.year, codes);
      const y16 = aggregateYear(2016, codes);
      const y25 = aggregateYear(2025, codes);
      const saldo = y25.ativas - y16.ativas;
      const pctAtivas = y16.ativas ? (saldo / y16.ativas) * 100 : 0;
      const pctMat = y16.matriculas ? ((y25.matriculas - y16.matriculas) / y16.matriculas) * 100 : 0;

      titleEl.textContent = state.rgi === "ALL" ? "Região do Cariri" : `RGI ${state.rgi}`;
      metaEl.textContent = `${codes.length} municípios · Censo Escolar ${state.year} · Clique em um município no mapa`;
      clearBtn.style.display = "none";

      statsEl.innerHTML = `
        <div class="stat-card">
          <div class="s-label">Ativas (${state.year})</div>
          <div class="s-val tabular">${fmtInt(cur.ativas)}</div>
          <div class="s-delta ${saldo < 0 ? "delta-neg" : "delta-pos"}">2016–25: ${saldo > 0 ? "+" : ""}${saldo} (${fmtPct(pctAtivas)})</div>
        </div>
        <div class="stat-card">
          <div class="s-label">Matrículas (${state.year})</div>
          <div class="s-val tabular">${fmtInt(cur.matriculas)}</div>
          <div class="s-delta ${pctMat < 0 ? "delta-neg" : "delta-pos"}">2016–25: ${fmtPct(pctMat)}</div>
        </div>
        <div class="stat-card">
          <div class="s-label">Docentes (${state.year})</div>
          <div class="s-val tabular">${fmtInt(cur.docentes)}</div>
          <div class="s-delta delta-neu">Razão ${fmtDec(cur.razao)} al./doc.</div>
        </div>
        <div class="stat-card">
          <div class="s-label">Inativas (${state.year})</div>
          <div class="s-val tabular">${fmtInt(cur.inativas)}</div>
          <div class="s-delta delta-neu">${fmtInt(cur.paralisadas)} paral. · ${fmtInt(cur.extintas)} ext.</div>
        </div>
      `;

      const series = DATA.metadata.anos.map((a) => aggregateYear(a, codes));
      AtlasCharts.renderSidebarChart("sidebar-chart", series, titleEl.textContent);
      schoolsSection.style.display = "none";
      return;
    }

    // Selected Municipality Profile
    const cd = state.selectedMun;
    const p = DATA.periodo[cd];
    const a = DATA.anual[String(state.year)]?.[cd] || {};

    titleEl.textContent = p.NO_MUNICIPIO;
    metaEl.innerHTML = `IBGE <span class="mono">${p.CO_MUNICIPIO}</span> · RGI ${p.NM_RGI} · ${fmtDec(p.AREA_KM2, 1)} km²`;
    clearBtn.style.display = "inline-flex";

    statsEl.innerHTML = `
      <div class="stat-card">
        <div class="s-label">Ativas (${state.year})</div>
        <div class="s-val tabular">${fmtInt(a.ativas)}</div>
        <div class="s-delta ${p.saldo_ativas_2016_2025 < 0 ? "delta-neg" : p.saldo_ativas_2016_2025 > 0 ? "delta-pos" : "delta-neu"}">
          16→25: ${p.ativas_2016}→${p.ativas_2025} (${fmtPct(p.var_pct_ativas_2016_2025)})
        </div>
      </div>
      <div class="stat-card">
        <div class="s-label">Matrículas (${state.year})</div>
        <div class="s-val tabular">${fmtInt(a.total_matriculas)}</div>
        <div class="s-delta ${p.var_pct_matriculas_2016_2025 < 0 ? "delta-neg" : "delta-pos"}">
          16→25: ${fmtPct(p.var_pct_matriculas_2016_2025)}
        </div>
      </div>
      <div class="stat-card">
        <div class="s-label">Docentes (${state.year})</div>
        <div class="s-val tabular">${fmtInt(a.total_docentes)}</div>
        <div class="s-delta delta-neu">Razão ${fmtDec(a.razao_aluno_docente)} al./doc.</div>
      </div>
      <div class="stat-card">
        <div class="s-label">Densidade / Inativas</div>
        <div class="s-val tabular">${fmtDec(a.densidade_ativas_100km2, 2)}</div>
        <div class="s-delta delta-neu">esc./100 km² · ${fmtInt(a.inativas)} inativas</div>
      </div>
    `;

    const munSeries = DATA.metadata.anos.map((yr) => {
      const r = DATA.anual[String(yr)]?.[cd];
      return { ano: yr, ativas: r ? r.ativas : 0, matriculas: r ? r.total_matriculas : 0 };
    });
    AtlasCharts.renderSidebarChart("sidebar-chart", munSeries, p.NO_MUNICIPIO);

    // Schools list from VIEW tb_escolas_rurais_mapa for selected municipality & year
    schoolsSection.style.display = "flex";
    const searchVal = (document.getElementById("sidebar-school-search")?.value || "").toLowerCase().trim();
    const munSchools = DATA.escolas.filter(
      (e) => e[0] === state.year && String(e[3]) === cd && (!searchVal || e[2].toLowerCase().includes(searchVal))
    );
    schoolCountEl.textContent = `${munSchools.length} escolas (${state.year})`;
    if (munSchools.length === 0) {
      schoolListEl.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted);padding:8px 0;">Nenhuma escola encontrada com esse filtro em ${state.year}.</div>`;
    } else {
      schoolListEl.innerHTML = munSchools
        .map((e) => {
          const [, codEnt, nome, , dep, sit, mat, doc, loc] = e;
          const geo = DATA.escolas_geo?.[String(codEnt)];
          const isGps = geo && geo[2] === 1;
          return `
            <div class="school-item clickable" data-ent="${Number(codEnt)}" title="Clique para localizar no mapa">
              <div class="school-item-top">
                <span>📍 ${esc(nome)}</span>
                <span class="badge ${SIT_BADGE[sit] || "badge-neutral"}">${esc(SIT_LABELS[sit] || "—")}</span>
              </div>
              <div class="school-item-meta">
                <span class="mono">INEP ${Number(codEnt)}</span>
                <span><b>${esc(LOC_LABELS[loc] || "—")}</b></span>
                <span>${esc(DEP_LABELS[dep] || "—")}</span>
                <span>Matr.: <b>${fmtInt(mat)}</b></span>
                <span>Doc.: <b>${fmtInt(doc)}</b></span>
                <span class="badge badge-neutral">${isGps ? "QGIS Geo" : "Aprox."}</span>
              </div>
            </div>
          `;
        })
        .join("");

      schoolListEl.querySelectorAll(".school-item[data-ent]").forEach((el) => {
        el.addEventListener("click", () => AtlasMap.focusSchool(el.dataset.ent));
      });
    }
  }

  function renderAnalyticsTab() {
    const codes = getFilteredMunCodes();
    const y16 = aggregateYear(2016, codes);
    const y25 = aggregateYear(2025, codes);
    const cur = aggregateYear(state.year, codes);

    const saldoAtivas = y25.ativas - y16.ativas;
    const pctAtivas = y16.ativas ? (saldoAtivas / y16.ativas) * 100 : 0;
    const pctMat = y16.matriculas ? ((y25.matriculas - y16.matriculas) / y16.matriculas) * 100 : 0;

    document.getElementById("an-kpi-row").innerHTML = `
      <div class="kpi-big">
        <div class="label">Escolas Únicas Catalogadas (2016–2025)</div>
        <div class="value tabular">${fmtInt(DATA.metadata.total_escolas_unicas)}</div>
        <div class="sub">${fmtInt(DATA.metadata.total_registros_view)} registros escola-ano (Urbanas + Rurais)</div>
      </div>
      <div class="kpi-big">
        <div class="label">Escolas Ativas — Urb. + Rur. (2016 → 2025)</div>
        <div class="value tabular">${fmtInt(y16.ativas)} → ${fmtInt(y25.ativas)}</div>
        <div class="sub ${saldoAtivas < 0 ? "delta-neg" : "delta-pos"}">2025: ${fmtInt(y25.urbanas_ativas)} urb. · ${fmtInt(y25.rurais_ativas)} rur. (${fmtPct(pctAtivas)})</div>
      </div>
      <div class="kpi-big">
        <div class="label">Matrículas — Urb. + Rur. (2016 → 2025)</div>
        <div class="value tabular">${fmtInt(y16.matriculas)} → ${fmtInt(y25.matriculas)}</div>
        <div class="sub ${pctMat < 0 ? "delta-neg" : "delta-pos"}">2025: ${fmtInt(y25.matriculas_urbanas)} urb. · ${fmtInt(y25.matriculas_rurais)} rur. (${fmtPct(pctMat)})</div>
      </div>
      <div class="kpi-big">
        <div class="label">Razão Alunos / Docente (${state.year})</div>
        <div class="value tabular">${fmtDec(cur.razao)}</div>
        <div class="sub">${fmtInt(cur.docentes)} docentes · ${fmtInt(cur.matriculas)} matrículas</div>
      </div>
    `;

    const serieFiltered = DATA.metadata.anos.map((yr) => aggregateYear(yr, codes));
    AtlasCharts.renderRegionalSeriesChart("chart-regional-series", serieFiltered);
    AtlasCharts.renderInactivitySeriesChart("chart-benchmark", serieFiltered);
    AtlasCharts.renderDependencyChart("chart-dependency", cur);

    // Annual summary table
    const tbody = document.getElementById("tbody-anual-cariri");
    tbody.innerHTML = serieFiltered
      .map(
        (r) => `
        <tr>
          <td class="mono"><b>${r.ano}</b></td>
          <td class="num tabular"><b>${fmtInt(r.urbanas_ativas)}</b></td>
          <td class="num tabular"><b>${fmtInt(r.rurais_ativas)}</b></td>
          <td class="num tabular">${fmtInt(r.inativas)}</td>
          <td class="num tabular">${fmtInt(r.matriculas_urbanas)}</td>
          <td class="num tabular">${fmtInt(r.matriculas_rurais)}</td>
          <td class="num tabular">${fmtInt(r.docentes)}</td>
          <td class="num tabular">${fmtDec(r.razao)}</td>
        </tr>
      `
      )
      .join("");
  }

  function renderRankingTab() {
    const ind = AtlasMap.INDICATORS[state.indicator];
    const codes = getFilteredMunCodes();
    const search = (document.getElementById("ranking-search")?.value || "").toLowerCase().trim();

    let rows = codes.map((cd) => {
      const p = DATA.periodo[cd];
      const a = DATA.anual[String(state.year)]?.[cd] || {};
      const val = AtlasMap.getValueForMun(DATA, cd, state.indicator, state.year);
      return {
        cd,
        nome: p.NO_MUNICIPIO,
        rgi: p.NM_RGI,
        area: p.AREA_KM2,
        ativas: a.ativas || 0,
        inativas: a.inativas || 0,
        matriculas: a.total_matriculas || 0,
        docentes: a.total_docentes || 0,
        razao: a.razao_aluno_docente || 0,
        saldo: p.saldo_ativas_2016_2025,
        varPct: p.var_pct_ativas_2016_2025,
        val,
      };
    });

    if (search) {
      rows = rows.filter((r) => r.nome.toLowerCase().includes(search) || r.rgi.toLowerCase().includes(search));
    }

    document.getElementById("ranking-subtitle").textContent =
      `Indicador ativo: ${ind.label}${ind.type === "anual" ? ` (${state.year})` : ""} · ${rows.length} municípios`;

    AtlasCharts.renderRankingChart("chart-ranking", rows, ind);

    const { col, dir } = state.rankingSort;
    rows.sort((a, b) => {
      const va = a[col];
      const vb = b[col];
      if (typeof va === "string") return dir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
      return dir === "asc" ? (va ?? 0) - (vb ?? 0) : (vb ?? 0) - (va ?? 0);
    });

    const tbody = document.getElementById("tbody-ranking");
    tbody.innerHTML = rows
      .map(
        (r, i) => `
        <tr class="clickable" data-cd="${r.cd}">
          <td class="mono">${i + 1}</td>
          <td><b>${r.nome}</b></td>
          <td>${r.rgi}</td>
          <td class="num tabular"><b>${ind.format(r.val)}</b></td>
          <td class="num tabular">${fmtInt(r.ativas)}</td>
          <td class="num tabular">${fmtInt(r.inativas)}</td>
          <td class="num tabular">${fmtInt(r.matriculas)}</td>
          <td class="num tabular">${fmtInt(r.docentes)}</td>
          <td class="num tabular ${r.saldo < 0 ? "delta-neg" : r.saldo > 0 ? "delta-pos" : ""}">${r.saldo > 0 ? "+" : ""}${r.saldo} (${fmtPct(r.varPct)})</td>
          <td class="num tabular">${fmtDec(r.area, 1)}</td>
        </tr>
      `
      )
      .join("");

    tbody.querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        state.selectedMun = tr.dataset.cd;
        switchTab("map");
        AtlasMap.focusMunicipality(state.selectedMun);
        updateAll();
      });
    });
  }

  function populateCatalogMunSelect() {
    const sel = document.getElementById("cat-mun");
    if (!sel || sel.options.length > 1) return;
    const muns = Object.values(DATA.periodo).sort((a, b) => a.NO_MUNICIPIO.localeCompare(b.NO_MUNICIPIO));
    muns.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = String(m.CO_MUNICIPIO);
      opt.textContent = m.NO_MUNICIPIO;
      sel.appendChild(opt);
    });
  }

  function getFilteredCatalogRows() {
    const q = (document.getElementById("cat-search")?.value || "").toLowerCase().trim();
    const mun = document.getElementById("cat-mun")?.value || "ALL";
    const loc = document.getElementById("cat-loc")?.value || "ALL";
    const sit = document.getElementById("cat-sit")?.value || "ALL";
    const dep = document.getElementById("cat-dep")?.value || "ALL";
    const yearMode = document.getElementById("cat-year-mode")?.value || "SELECTED";

    return DATA.escolas.filter((e) => {
      if (yearMode === "SELECTED" && e[0] !== state.year) return false;
      if (mun !== "ALL" && String(e[3]) !== mun) return false;
      if (loc !== "ALL" && String(e[8]) !== loc) return false;
      if (sit !== "ALL" && String(e[5]) !== sit) return false;
      if (dep !== "ALL" && String(e[4]) !== dep) return false;
      if (q && !e[2].toLowerCase().includes(q) && !String(e[1]).includes(q)) return false;
      return true;
    });
  }

  function renderCatalogTab() {
    populateCatalogMunSelect();
    const rows = getFilteredCatalogRows();
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / state.catalogPageSize));
    if (state.catalogPage > totalPages) state.catalogPage = totalPages;

    const start = (state.catalogPage - 1) * state.catalogPageSize;
    const pageRows = rows.slice(start, start + state.catalogPageSize);

    document.getElementById("cat-count").textContent =
      `${fmtInt(total)} registros encontrados · Página ${state.catalogPage} de ${totalPages}`;

    const tbody = document.getElementById("tbody-catalog");
    tbody.innerHTML = pageRows
      .map((e) => {
        const [ano, codEnt, nome, codMun, dep, sit, mat, doc, loc] = e;
        const munNome = DATA.periodo[String(codMun)]?.NO_MUNICIPIO || codMun;
        const geo = DATA.escolas_geo?.[String(codEnt)];
        const isGps = geo && geo[2] === 1;
        return `
          <tr>
            <td class="mono">${Number(ano)}</td>
            <td class="mono">${Number(codEnt)}</td>
            <td><b>${esc(nome)}</b></td>
            <td>${esc(munNome)}</td>
            <td>${esc(DEP_LABELS[dep] || "—")}</td>
            <td><span class="badge ${SIT_BADGE[sit] || "badge-neutral"}">${esc(SIT_LABELS[sit] || "—")}</span></td>
            <td class="num tabular">${fmtInt(mat)}</td>
            <td class="num tabular">${fmtInt(doc)}</td>
            <td><span class="badge badge-neutral">${esc(LOC_LABELS[loc] || "—")}</span></td>
            <td><span class="badge ${isGps ? "badge-ativa" : "badge-neutral"}">${isGps ? "QGIS Geo" : "Aprox."}</span></td>
          </tr>
        `;
      })
      .join("");

    document.getElementById("cat-prev").disabled = state.catalogPage <= 1;
    document.getElementById("cat-next").disabled = state.catalogPage >= totalPages;
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportRankingCSV() {
    const codes = getFilteredMunCodes();
    const header = [
      "CO_MUNICIPIO", "NO_MUNICIPIO", "NM_RGI", "AREA_KM2", "ANO",
      "ATIVAS", "INATIVAS", "PARALISADAS", "EXTINTAS", "MATRICULAS",
      "DOCENTES", "RAZAO_ALUNO_DOCENTE", "SALDO_ATIVAS_2016_2025", "VAR_PCT_ATIVAS_2016_2025"
    ];
    const lines = [header.join(";")];
    codes.forEach((cd) => {
      const p = DATA.periodo[cd];
      const a = DATA.anual[String(state.year)]?.[cd] || {};
      lines.push([
        p.CO_MUNICIPIO, `"${p.NO_MUNICIPIO}"`, `"${p.NM_RGI}"`, p.AREA_KM2, state.year,
        a.ativas || 0, a.inativas || 0, a.paralisadas || 0, a.extintas || 0,
        a.total_matriculas || 0, a.total_docentes || 0, a.razao_aluno_docente || 0,
        p.saldo_ativas_2016_2025, p.var_pct_ativas_2016_2025
      ].join(";"));
    });
    downloadFile(`atlas_cariri_municipios_${state.year}.csv`, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8;");
  }

  function exportCatalogCSV() {
    const rows = getFilteredCatalogRows();
    const header = ["ANO", "CO_ENTIDADE", "NO_ENTIDADE", "CO_MUNICIPIO", "NO_MUNICIPIO", "DEPENDENCIA", "SITUACAO", "MATRICULAS", "DOCENTES", "FUNCIONARIOS", "ALERTA_CENSO"];
    const lines = [header.join(";")];
    rows.forEach((e) => {
      const [ano, codEnt, nome, codMun, dep, sit, mat, doc, func, alerta] = e;
      const munNome = DATA.periodo[String(codMun)]?.NO_MUNICIPIO || codMun;
      lines.push([
        ano, codEnt, `"${String(nome).replace(/"/g, '""')}"`, codMun, `"${munNome}"`,
        DEP_LABELS[dep] || "", SIT_LABELS[sit] || "", mat, doc, func,
        alerta ? "ATIVA_SEM_EQUIPE_OU_ALUNOS" : "REGULAR"
      ].join(";"));
    });
    downloadFile(`atlas_cariri_escolas_${state.year}.csv`, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8;");
  }

  function exportGeoJSON() {
    downloadFile("cariri_municipios_wgs84_atlas_2016_2025.geojson", JSON.stringify(GEOJSON), "application/geo+json;charset=utf-8;");
  }

  function switchTab(tabId) {
    state.tab = tabId;
    document.querySelectorAll(".nav-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
    document.querySelectorAll(".view-panel").forEach((p) => p.classList.toggle("active", p.id === `view-${tabId}`));
    if (tabId === "analytics") renderAnalyticsTab();
    if (tabId === "ranking") renderRankingTab();
    if (tabId === "catalog") renderCatalogTab();
    if (tabId === "map" && window.dispatchEvent) {
      setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    }
  }

  function updateAll() {
    document.getElementById("year-display").textContent = state.year;
    document.getElementById("year-slider").value = state.year;
    renderMapKPIs();
    AtlasMap.render(DATA, state);
    renderSidebar();
    if (state.tab === "analytics") renderAnalyticsTab();
    if (state.tab === "ranking") renderRankingTab();
    if (state.tab === "catalog") renderCatalogTab();
  }

  function togglePlay() {
    const btn = document.getElementById("btn-play");
    if (state.playing) {
      clearInterval(state.playTimer);
      state.playing = false;
      btn.innerHTML = "&#9654;";
      btn.title = "Reproduzir série 2016–2025";
    } else {
      state.playing = true;
      btn.innerHTML = "&#10074;&#10074;";
      btn.title = "Pausar animação";
      if (state.year >= 2025) state.year = 2016;
      updateAll();
      state.playTimer = setInterval(() => {
        state.year = state.year >= 2025 ? 2016 : state.year + 1;
        updateAll();
      }, 1100);
    }
  }

  function bindEvents() {
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    document.getElementById("sel-indicator").addEventListener("change", (e) => {
      state.indicator = e.target.value;
      updateAll();
    });

    document.getElementById("sel-rgi").addEventListener("change", (e) => {
      state.rgi = e.target.value;
      if (state.selectedMun && state.rgi !== "ALL" && DATA.periodo[state.selectedMun]?.NM_RGI !== state.rgi) {
        state.selectedMun = null;
      }
      updateAll();
    });

    document.getElementById("sel-class").addEventListener("change", (e) => {
      state.classMethod = e.target.value;
      AtlasMap.render(DATA, state);
    });

    document.getElementById("sel-basemap").addEventListener("change", (e) => {
      AtlasMap.setBasemap(e.target.value);
    });

    document.getElementById("sel-pins").addEventListener("change", (e) => {
      state.pinFilter = e.target.value;
      AtlasMap.render(DATA, state);
    });

    document.getElementById("year-slider").addEventListener("input", (e) => {
      state.year = Number(e.target.value);
      updateAll();
    });

    document.getElementById("btn-play").addEventListener("click", togglePlay);

    const toggleFiltersBtn = document.getElementById("btn-toggle-filters");
    const controlBarEl = document.getElementById("control-bar");
    if (toggleFiltersBtn && controlBarEl) {
      toggleFiltersBtn.addEventListener("click", () => {
        const isOpen = controlBarEl.classList.toggle("filters-open");
        toggleFiltersBtn.classList.toggle("active", isOpen);
        toggleFiltersBtn.setAttribute("aria-expanded", String(isOpen));
        setTimeout(() => {
          if (!state.selectedMun) AtlasMap.resetZoom();
        }, 80);
      });
    }

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.tab === "map" && !state.selectedMun) {
          AtlasMap.resetZoom();
        }
      }, 180);
    });

    const mobileSidebar = document.getElementById("map-sidebar");
    const mobileOpenBtn = document.getElementById("btn-mobile-panel");
    const mobileCloseBtn = document.getElementById("btn-mobile-close-panel");
    if (mobileSidebar && mobileOpenBtn) {
      mobileOpenBtn.addEventListener("click", () => mobileSidebar.classList.add("mobile-open"));
    }
    if (mobileSidebar && mobileCloseBtn) {
      mobileCloseBtn.addEventListener("click", () => mobileSidebar.classList.remove("mobile-open"));
    }

    document.getElementById("btn-map-back").addEventListener("click", () => {
      AtlasMap.goBack((prevMun) => {
        state.selectedMun = prevMun;
        updateAll();
      });
    });

    document.getElementById("btn-clear-mun").addEventListener("click", () => {
      state.selectedMun = null;
      AtlasMap.resetZoom();
      updateAll();
    });

    document.getElementById("sidebar-school-search").addEventListener("input", () => renderSidebar());

    // Dark mode toggle
    document.getElementById("btn-theme").addEventListener("click", () => {
      const root = document.documentElement;
      const isDark = root.getAttribute("data-theme") === "dark";
      root.setAttribute("data-theme", isDark ? "light" : "dark");
      document.getElementById("btn-theme").textContent = isDark ? "🌙 Escuro" : "☀️ Claro";
      updateAll();
    });

    // Ranking sort & search
    document.getElementById("ranking-search").addEventListener("input", () => renderRankingTab());
    document.querySelectorAll("#table-ranking th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const col = th.dataset.sort;
        if (state.rankingSort.col === col) {
          state.rankingSort.dir = state.rankingSort.dir === "asc" ? "desc" : "asc";
        } else {
          state.rankingSort = { col, dir: "desc" };
        }
        renderRankingTab();
      });
    });

    // Exports
    document.getElementById("btn-export-csv").addEventListener("click", exportRankingCSV);
    document.getElementById("btn-export-geojson").addEventListener("click", exportGeoJSON);
    document.getElementById("btn-export-cat-csv").addEventListener("click", exportCatalogCSV);

    // Catalog filters
    ["cat-search", "cat-mun", "cat-loc", "cat-sit", "cat-dep", "cat-year-mode"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        state.catalogPage = 1;
        renderCatalogTab();
      });
    });
    document.getElementById("cat-prev").addEventListener("click", () => {
      if (state.catalogPage > 1) { state.catalogPage--; renderCatalogTab(); }
    });
    document.getElementById("cat-next").addEventListener("click", () => {
      state.catalogPage++; renderCatalogTab();
    });
  }

  async function boot() {
    try {
      await loadResources();
      AtlasMap.init("map", GEOJSON, (cdMun) => {
        state.selectedMun = state.selectedMun === cdMun ? null : cdMun;
        if (state.selectedMun) {
          AtlasMap.focusMunicipality(state.selectedMun);
        } else {
          AtlasMap.resetZoom();
        }
        updateAll();
      });
      bindEvents();
      updateAll();
    } catch {
      document.body.textContent = "Erro ao inicializar a aplicação. Recarregue a página.";
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
