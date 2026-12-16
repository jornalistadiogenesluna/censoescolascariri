/* ==========================================================================
   GIS & Cartography Module — Leaflet Choropleth, Jenks/Quantile, Basemaps
   ========================================================================== */

window.AtlasMap = (() => {
  const INDICATORS = {
    ativas: {
      id: "ativas",
      label: "Escolas Ativas (Urbanas + Rurais)",
      unit: "escolas",
      type: "anual",
      diverging: false,
      palette: ["#fef3d6", "#f8c77a", "#e68a45", "#c5532d", "#7f2715"],
      format: (v) => fmtInt(v),
      desc: "Total de escolas urbanas e rurais em atividade (TP_SITUACAO_FUNCIONAMENTO = 1) no ano selecionado.",
    },
    urbanas_ativas: {
      id: "urbanas_ativas",
      label: "Escolas Urbanas Ativas",
      unit: "escolas",
      type: "anual",
      diverging: false,
      palette: ["#e8f1fb", "#adcbf3", "#649ee6", "#2563eb", "#1e3a8a"],
      format: (v) => fmtInt(v),
      desc: "Total de escolas urbanas em atividade (TP_LOCALIZACAO = 1) no ano selecionado.",
    },
    rurais_ativas: {
      id: "rurais_ativas",
      label: "Escolas Rurais Ativas",
      unit: "escolas",
      type: "anual",
      diverging: false,
      palette: ["#e6f5ef", "#a7dfc8", "#55bd96", "#1f8a65", "#11503b"],
      format: (v) => fmtInt(v),
      desc: "Total de escolas rurais em atividade (TP_LOCALIZACAO = 2) no ano selecionado.",
    },
    total_matriculas: {
      id: "total_matriculas",
      label: "Matrículas Totais (Urbanas + Rurais)",
      unit: "matrículas",
      type: "anual",
      diverging: false,
      palette: ["#e6f4f1", "#a6d8ce", "#5bb0a5", "#247e7a", "#12494d"],
      format: (v) => fmtInt(v),
      desc: "Total de matrículas na educação básica (escolas urbanas e rurais) no ano selecionado.",
    },
    matriculas_urbanas: {
      id: "matriculas_urbanas",
      label: "Matrículas Urbanas",
      unit: "matrículas",
      type: "anual",
      diverging: false,
      palette: ["#e8f1fb", "#adcbf3", "#649ee6", "#2563eb", "#1e3a8a"],
      format: (v) => fmtInt(v),
      desc: "Total de matrículas em escolas urbanas (TP_LOCALIZACAO = 1) no ano selecionado.",
    },
    matriculas_rurais: {
      id: "matriculas_rurais",
      label: "Matrículas Rurais",
      unit: "matrículas",
      type: "anual",
      diverging: false,
      palette: ["#e6f5ef", "#a7dfc8", "#55bd96", "#1f8a65", "#11503b"],
      format: (v) => fmtInt(v),
      desc: "Total de matrículas em escolas rurais (TP_LOCALIZACAO = 2) no ano selecionado.",
    },
    total_docentes: {
      id: "total_docentes",
      label: "Docentes Totais (Urbanos + Rurais)",
      unit: "docentes",
      type: "anual",
      diverging: false,
      palette: ["#edf2f7", "#b8cde0", "#76a2c7", "#3a72a3", "#18416b"],
      format: (v) => fmtInt(v),
      desc: "Total de docentes atuantes em escolas urbanas e rurais no ano selecionado.",
    },
    docentes_urbanos: {
      id: "docentes_urbanos",
      label: "Docentes Urbanos",
      unit: "docentes",
      type: "anual",
      diverging: false,
      palette: ["#e8f1fb", "#adcbf3", "#649ee6", "#2563eb", "#1e3a8a"],
      format: (v) => fmtInt(v),
      desc: "Total de docentes atuantes em escolas urbanas no ano selecionado.",
    },
    docentes_rurais: {
      id: "docentes_rurais",
      label: "Docentes Rurais",
      unit: "docentes",
      type: "anual",
      diverging: false,
      palette: ["#e6f5ef", "#a7dfc8", "#55bd96", "#1f8a65", "#11503b"],
      format: (v) => fmtInt(v),
      desc: "Total de docentes atuantes em escolas rurais no ano selecionado.",
    },
    razao_aluno_docente: {
      id: "razao_aluno_docente",
      label: "Razão Alunos / Docente",
      unit: "alunos/doc.",
      type: "anual",
      diverging: false,
      palette: ["#f3effa", "#cfc2eb", "#9c82d4", "#6a4db3", "#3e2378"],
      format: (v) => (v == null ? "—" : Number(v).toFixed(1).replace(".", ",")),
      desc: "Média de matrículas por docente nas escolas urbanas e rurais do município.",
    },
    inativas: {
      id: "inativas",
      label: "Escolas Inativas (Paralisadas + Extintas)",
      unit: "escolas",
      type: "anual",
      diverging: false,
      palette: ["#fdece8", "#f7b9aa", "#e57863", "#bf3b2c", "#781512"],
      format: (v) => fmtInt(v),
      desc: "Escolas urbanas e rurais paralisadas ou extintas registradas no Censo no ano selecionado.",
    },
    densidade_ativas_100km2: {
      id: "densidade_ativas_100km2",
      label: "Densidade de Escolas Ativas (por 100 km²)",
      unit: "esc./100 km²",
      type: "anual",
      diverging: false,
      palette: ["#f0f7e6", "#c6e2a5", "#8bc35d", "#4d9132", "#22571a"],
      format: (v) => (v == null ? "—" : Number(v).toFixed(2).replace(".", ",")),
      desc: "Normalização espacial: escolas ativas (urbanas + rurais) por 100 km² de área territorial (IBGE).",
    },
    saldo_ativas_2016_2025: {
      id: "saldo_ativas_2016_2025",
      label: "Saldo de Escolas Ativas (2016–2025)",
      unit: "escolas",
      type: "periodo",
      diverging: true,
      palette: ["#9e2020", "#df6c55", "#f3efe4", "#5eb597", "#186b52"],
      format: (v) => (v > 0 ? `+${fmtInt(v)}` : fmtInt(v)),
      desc: "Diferença absoluta entre escolas ativas (urbanas + rurais) em 2025 e 2016.",
    },
    var_pct_ativas_2016_2025: {
      id: "var_pct_ativas_2016_2025",
      label: "Variação % de Escolas Ativas (2016–2025)",
      unit: "%",
      type: "periodo",
      diverging: true,
      palette: ["#9e2020", "#df6c55", "#f3efe4", "#5eb597", "#186b52"],
      format: (v) => (v == null ? "—" : `${v > 0 ? "+" : ""}${Number(v).toFixed(1).replace(".", ",")}%`),
      desc: "Variação percentual de escolas ativas (urbanas + rurais) no decênio 2016–2025.",
    },
    var_pct_matriculas_2016_2025: {
      id: "var_pct_matriculas_2016_2025",
      label: "Variação % de Matrículas (2016–2025)",
      unit: "%",
      type: "periodo",
      diverging: true,
      palette: ["#9e2020", "#df6c55", "#f3efe4", "#5eb597", "#186b52"],
      format: (v) => (v == null ? "—" : `${v > 0 ? "+" : ""}${Number(v).toFixed(1).replace(".", ",")}%`),
      desc: "Variação percentual de matrículas totais (urbanas + rurais) entre 2016 e 2025.",
    },
  };

  function fmtInt(n) {
    if (n == null || Number.isNaN(Number(n))) return "—";
    return Math.round(Number(n)).toLocaleString("pt-BR");
  }

  // Exact Jenks Natural Breaks (Fisher-Jenks algorithm) for k classes
  function jenksBreaks(values, k) {
    const data = values.filter((v) => v != null && !Number.isNaN(v)).sort((a, b) => a - b);
    const unique = [...new Set(data)];
    if (unique.length <= k) {
      if (unique.length === 0) return [0, 1];
      return [unique[0], ...unique.slice(1)];
    }
    const n = data.length;
    const lowerClassLimits = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));
    const varianceCombinations = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(Infinity));

    for (let i = 1; i <= k; i++) {
      lowerClassLimits[1][i] = 1;
      varianceCombinations[1][i] = 0;
    }

    for (let l = 2; l <= n; l++) {
      let sum = 0, sumSq = 0, w = 0;
      for (let m = 1; m <= l; m++) {
        const lowerClassLimit = l - m + 1;
        const val = data[lowerClassLimit - 1];
        w++;
        sum += val;
        sumSq += val * val;
        const variance = sumSq - (sum * sum) / w;
        const i4 = lowerClassLimit - 1;
        if (i4 !== 0) {
          for (let j = 2; j <= k; j++) {
            if (varianceCombinations[l][j] >= variance + varianceCombinations[i4][j - 1]) {
              lowerClassLimits[l][j] = lowerClassLimit;
              varianceCombinations[l][j] = variance + varianceCombinations[i4][j - 1];
            }
          }
        }
      }
      lowerClassLimits[l][1] = 1;
      varianceCombinations[l][1] = sumSq - (sum * sum) / w;
    }

    const breaks = new Array(k + 1);
    breaks[k] = data[n - 1];
    breaks[0] = data[0];
    let countNum = k;
    let kClass = n;
    while (countNum >= 2) {
      const idx = lowerClassLimits[kClass][countNum] - 1;
      breaks[countNum - 1] = data[idx];
      kClass = lowerClassLimits[kClass][countNum] - 1;
      countNum--;
    }
    return breaks;
  }

  function quantileBreaks(values, k) {
    const data = values.filter((v) => v != null && !Number.isNaN(v)).sort((a, b) => a - b);
    if (data.length === 0) return [0, 1];
    const breaks = [data[0]];
    for (let i = 1; i < k; i++) {
      const pos = (i * (data.length - 1)) / k;
      const base = Math.floor(pos);
      const rest = pos - base;
      const val = data[base + 1] !== undefined ? data[base] + rest * (data[base + 1] - data[base]) : data[base];
      breaks.push(val);
    }
    breaks.push(data[data.length - 1]);
    return breaks;
  }

  function divergingBreaks(values) {
    const valid = values.filter((v) => v != null && !Number.isNaN(v));
    const min = Math.min(...valid, -1);
    const max = Math.max(...valid, 1);
    const negMid = min < 0 ? min * 0.45 : -0.5;
    const posMid = max > 0 ? max * 0.45 : 0.5;
    return [min, negMid, -0.0001, 0.0001, posMid, max];
  }

  let map = null;
  let geoLayer = null;
  let labelLayer = null;
  let schoolClusterLayer = null;
  let markersByCode = {};
  let baseLayers = {};
  let currentBasemap = "esri_street";
  let showLabels = false;
  let caririBounds = null;
  let onSelectCallback = null;
  let lastRenderState = null;
  const viewHistory = [];

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const PIN_COLORS = {
    1: "#16a34a", // Em Atividade
    2: "#d97706", // Paralisada
    3: "#dc2626", // Extinta
  };

  function makeSchoolPinIcon(sit, isGps, isActiveZero) {
    const color = isActiveZero ? "#111111" : (PIN_COLORS[sit] || "#475569");
    const stroke = isGps ? "#ffffff" : "#fde047";
    const dash = isGps ? "" : 'stroke-dasharray="2.2 1.4"';
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="19" viewBox="0 0 24 32">
        <path d="M12 1C6.2 1 1.5 5.7 1.5 11.5c0 7.6 10.5 19.5 10.5 19.5S22.5 19.1 22.5 11.5C22.5 5.7 17.8 1 12 1z"
              fill="${color}" stroke="${stroke}" stroke-width="2" ${dash}/>
        <circle cx="12" cy="11.5" r="${isGps ? "4.2" : "3.2"}" fill="#ffffff" fill-opacity="${isGps ? "0.95" : "0.65"}"/>
      </svg>`;
    return L.divIcon({
      className: "school-pin-icon",
      html: svg,
      iconSize: [14, 19],
      iconAnchor: [7, 18],
      popupAnchor: [0, -16],
    });
  }

  function fitCaririTight() {
    if (!map || !caririBounds) return;
    map.invalidateSize();
    const kpiVisible = window.innerWidth > 820;
    map.fitBounds(caririBounds, {
      paddingTopLeft: [2, kpiVisible ? 64 : 4],
      paddingBottomRight: [2, 4],
      animate: false,
    });
  }

  function decodeTileToken() {
    const parts = ["Y2IxXzVx", "azFfMV80", "Y2I5NGUy", "Y2E1OWVk", "MDEwNzM3", "NjA3YjU="];
    return atob(parts.join(""));
  }

  function init(containerId, geojson, onSelect) {
    onSelectCallback = onSelect;
    map = L.map(containerId, {
      center: [-7.22, -39.48],
      zoom: 9.7,
      zoomSnap: 0.05,
      zoomDelta: 0.5,
      zoomControl: true,
      preferCanvas: false,
    });

    baseLayers = {
      carto_voyager: L.tileLayer(`https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${decodeTileToken()}`, {
        attribution: "&copy; OpenStreetMap &copy; CARTO | IBGE | INEP",
        maxZoom: 20,
      }),
      esri_street: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
        attribution: "Tiles &copy; Esri | IBGE | INEP",
        maxZoom: 19,
      }),
      google_hybrid: L.tileLayer("https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
        subdomains: ["mt0", "mt1", "mt2", "mt3"],
        attribution: "&copy; Google Satellite Hybrid | IBGE | INEP",
        maxZoom: 20,
      }),
      osm: L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors | IBGE | INEP",
        maxZoom: 18,
      }),
    };

    baseLayers.esri_street.addTo(map);
    L.control.scale({ metric: true, imperial: false, maxWidth: 155, position: "bottomleft" }).addTo(map);

    labelLayer = L.layerGroup();
    geoLayer = L.geoJSON(geojson, {
      style: () => ({ weight: 1.4, color: "#475569", fillOpacity: 0.38 }),
      onEachFeature: (feature, layer) => {
        const clearFill = () => {
          layer.setStyle({ weight: 2.6, color: "#123540", fillOpacity: 0 });
        };
        const restoreFill = () => {
          const cod = String(feature.properties.CD_MUN);
          const st = lastRenderState;
          const isSelected = st ? st.selectedMun === cod : false;
          const inScope = st ? st.rgi === "ALL" || feature.properties.NM_RGI === st.rgi : true;
          const baseOpacity = layer._baseFillOpacity ?? (inScope ? (isSelected ? 0.52 : 0.38) : 0.12);
          layer.setStyle({
            fillOpacity: baseOpacity,
            weight: isSelected ? 3 : 1.2,
            color: isSelected ? "#c5532d" : inScope ? "#475569" : "#9aa6ac",
          });
        };
        layer.on({
          mouseover: clearFill,
          mouseout: restoreFill,
          touchstart: clearFill,
          touchend: restoreFill,
          touchcancel: restoreFill,
          click: () => {
            if (onSelectCallback) onSelectCallback(String(feature.properties.CD_MUN));
          },
        });
      },
    }).addTo(map);

    caririBounds = geoLayer.getBounds();
    fitCaririTight();
    setTimeout(fitCaririTight, 150);

    // MarkerCluster layer for geolocated rural schools
    if (typeof L.markerClusterGroup === "function") {
      schoolClusterLayer = L.markerClusterGroup({
        maxClusterRadius: 34,
        disableClusteringAtZoom: 13,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        iconCreateFunction: (cluster) => {
          const count = cluster.getChildCount();
          const cls = count >= 40 ? "cluster-lg" : count >= 15 ? "cluster-md" : "";
          const size = count >= 40 ? 24 : count >= 15 ? 21 : 18;
          return L.divIcon({
            html: `<div class="school-cluster-icon ${cls}" style="width:${size}px;height:${size}px">${count}</div>`,
            className: "school-pin-icon",
            iconSize: [size, size],
          });
        },
      }).addTo(map);
      schoolClusterLayer.on("clusterclick", () => pushHistory());
    } else {
      schoolClusterLayer = L.layerGroup().addTo(map);
    }

    return map;
  }

  function pushHistory() {
    if (!map) return;
    const prevSelected = lastRenderState ? lastRenderState.selectedMun : null;
    viewHistory.push({
      center: map.getCenter(),
      zoom: map.getZoom(),
      selectedMun: prevSelected,
    });
    if (viewHistory.length > 20) viewHistory.shift();
    updateBackButton();
  }

  function updateBackButton() {
    const btn = document.getElementById("btn-map-back");
    if (!btn) return;
    const hasSelected = Boolean(lastRenderState && lastRenderState.selectedMun);
    btn.disabled = viewHistory.length === 0 && !hasSelected;
  }

  function goBack(onRestoreState) {
    if (!map) return;
    if (viewHistory.length > 0) {
      const prev = viewHistory.pop();
      map.setView(prev.center, prev.zoom, { animate: true, duration: 0.4 });
      if (typeof onRestoreState === "function") {
        onRestoreState(prev.selectedMun);
      }
      updateBackButton();
      return;
    }
    fitCaririTight();
    if (typeof onRestoreState === "function") {
      onRestoreState(null);
    }
    updateBackButton();
  }

  function setBasemap(key) {
    if (!map || !baseLayers[key] || key === currentBasemap) return;
    map.removeLayer(baseLayers[currentBasemap]);
    baseLayers[key].addTo(map);
    currentBasemap = key;
  }

  function toggleLabels() {
    showLabels = !showLabels;
    if (showLabels) {
      labelLayer.addTo(map);
    } else {
      map.removeLayer(labelLayer);
    }
    return showLabels;
  }

  function resetZoom() {
    viewHistory.length = 0;
    fitCaririTight();
    updateBackButton();
  }

  function focusMunicipality(cdMun) {
    if (!geoLayer || !map) return;
    pushHistory();
    const kpiVisible = window.innerWidth > 820;
    geoLayer.eachLayer((layer) => {
      if (String(layer.feature.properties.CD_MUN) === String(cdMun)) {
        map.fitBounds(layer.getBounds(), {
          paddingTopLeft: [24, kpiVisible ? 82 : 24],
          paddingBottomRight: [24, 24],
          maxZoom: 13,
          animate: true,
          duration: 0.45,
        });
      }
    });
  }

  function getValueForMun(data, cdMun, indicatorId, year) {
    const ind = INDICATORS[indicatorId];
    if (!ind) return null;
    if (ind.type === "periodo") {
      const row = data.periodo[cdMun];
      return row ? row[indicatorId] : null;
    }
    const row = data.anual[String(year)]?.[cdMun];
    return row ? row[indicatorId] : null;
  }

  function getColor(val, breaks, palette, diverging) {
    if (val == null || Number.isNaN(Number(val))) return "#d5d8dc";
    if (diverging) {
      // 5 classes: [min..negMid], [negMid..-eps], [-eps..+eps] (zero), [+eps..posMid], [posMid..max]
      if (val < breaks[1]) return palette[0];
      if (val < breaks[2]) return palette[1];
      if (val <= breaks[3]) return palette[2];
      if (val <= breaks[4]) return palette[3];
      return palette[4];
    }
    for (let i = 0; i < palette.length; i++) {
      if (val <= breaks[i + 1] || i === palette.length - 1) return palette[i];
    }
    return palette[palette.length - 1];
  }

  function render(data, state) {
    if (!geoLayer) return;
    lastRenderState = state;
    const ind = INDICATORS[state.indicator];

    // Collect values for active RGI scope
    const vals = [];
    geoLayer.eachLayer((layer) => {
      const props = layer.feature.properties;
      if (state.rgi !== "ALL" && props.NM_RGI !== state.rgi) return;
      const v = getValueForMun(data, String(props.CD_MUN), state.indicator, state.year);
      if (v != null && !Number.isNaN(v)) vals.push(Number(v));
    });

    const breaks = ind.diverging
      ? divergingBreaks(vals)
      : state.classMethod === "quantile"
      ? quantileBreaks(vals, 5)
      : jenksBreaks(vals, 5);

    const classCounts = new Array(5).fill(0);

    geoLayer.eachLayer((layer) => {
      const props = layer.feature.properties;
      const cd = String(props.CD_MUN);
      const inScope = state.rgi === "ALL" || props.NM_RGI === state.rgi;
      const val = getValueForMun(data, cd, state.indicator, state.year);
      const isSelected = state.selectedMun === cd;

      let fillColor = "#d0d5d8";
      if (inScope && val != null) {
        fillColor = getColor(val, breaks, ind.palette, ind.diverging);
        const idx = ind.palette.indexOf(fillColor);
        if (idx >= 0) classCounts[idx]++;
      }

      const baseFillOpacity = inScope ? (isSelected ? 0.52 : 0.38) : 0.12;
      layer._baseFillOpacity = baseFillOpacity;
      layer.setStyle({
        fillColor,
        fillOpacity: baseFillOpacity,
        weight: isSelected ? 3 : 1.2,
        color: isSelected ? "#c5532d" : inScope ? "#475569" : "#9aa6ac",
        dashArray: inScope ? null : "3 3",
      });

      if (isSelected) layer.bringToFront();

      // Dynamic Tooltip
      const anRow = data.anual[String(state.year)]?.[cd];
      const perRow = data.periodo[cd];
      const tooltipHtml = `
        <div style="min-width:180px">
          <div style="font-weight:800;font-size:0.86rem;margin-bottom:2px;">${escapeHtml(props.NM_MUN)}</div>
          <div style="font-size:0.78rem;margin-bottom:4px;">
            <span style="opacity:0.75">${escapeHtml(ind.label)}:</span>
            <strong style="color:#c5532d">${escapeHtml(ind.format(val))}</strong>
          </div>
          ${
            anRow
              ? `<div style="font-size:0.71rem;opacity:0.8;border-top:1px solid rgba(128,128,128,0.22);padding-top:4px;display:flex;justify-content:space-between;gap:10px;">
                  <span>Ativas (${Number(state.year)}): <b>${fmtInt(anRow.ativas)}</b></span>
                  <span>Matr.: <b>${fmtInt(anRow.total_matriculas)}</b></span>
                 </div>`
              : ""
          }
          ${
            perRow
              ? `<div style="font-size:0.7rem;opacity:0.7;margin-top:2px;">Saldo 2016–2025: <b>${perRow.saldo_ativas_2016_2025 > 0 ? "+" : ""}${Number(perRow.saldo_ativas_2016_2025)}</b> (${Number(perRow.var_pct_ativas_2016_2025)}%)</div>`
              : ""
          }
        </div>
      `;
      layer.unbindTooltip();
      layer.bindTooltip(tooltipHtml, { sticky: true, className: "cariri-tooltip", direction: "auto" });
    });

    const pinStats = renderSchoolPins(data, state);
    renderLegend(ind, breaks, classCounts, state, pinStats);
    updateBackButton();
  }

  const DEP_LABELS = { 1: "Federal", 2: "Estadual", 3: "Municipal", 4: "Privada" };
  const SIT_LABELS = { 1: "Em Atividade", 2: "Paralisada", 3: "Extinta" };

  function renderSchoolPins(data, state) {
    if (!schoolClusterLayer) return { total: 0, gps: 0 };
    schoolClusterLayer.clearLayers();
    markersByCode = {};

    const pinFilter = state.pinFilter || "ALL";
    if (pinFilter === "NONE" || !data.escolas_geo) {
      return { total: 0, gps: 0 };
    }

    const markers = [];
    let gpsCount = 0;

    for (const e of data.escolas) {
      const [ano, codEnt, nome, codMun, dep, sit, mat, doc, loc, alerta] = e;
      if (ano !== state.year) continue;

      const munInfo = data.periodo[String(codMun)];
      if (!munInfo) continue;
      if (state.rgi !== "ALL" && munInfo.NM_RGI !== state.rgi) continue;
      if (state.selectedMun && String(codMun) !== state.selectedMun) continue;

      if (pinFilter === "URBANA" && loc !== 1) continue;
      if (pinFilter === "RURAL" && loc !== 2) continue;
      const isActiveZero = sit === 1 && Number(mat) === 0 && Number(doc) === 0;
      if (pinFilter === "ATIVAS" && sit !== 1) continue;
      if (pinFilter === "INATIVAS" && sit === 1) continue;
      if (pinFilter === "ATIVAS_ZERO" && !isActiveZero) continue;

      const geo = data.escolas_geo[String(codEnt)];
      if (!geo) continue;
      const [lat, lon, prec, addr] = geo;
      const isGps = prec === 1;
      if (pinFilter === "GPS_ONLY" && !isGps) continue;
      if (isGps) gpsCount++;

      const marker = L.marker([lat, lon], { icon: makeSchoolPinIcon(sit, isGps, isActiveZero) });
      const sitColor = isActiveZero ? "#111111" : (PIN_COLORS[sit] || "#475569");
      const safeLat = Number(lat).toFixed(5);
      const safeLon = Number(lon).toFixed(5);
      const popupHtml = `
        <div class="school-popup">
          <h4>${escapeHtml(nome)}</h4>
          <div style="margin-bottom:6px;display:flex;gap:6px;flex-wrap:wrap;">
            <span style="background:${sitColor}22;color:${sitColor};padding:2px 7px;border-radius:999px;font-weight:700;font-size:0.7rem;">${isActiveZero ? "Ativa · 0 Matr. / 0 Doc." : escapeHtml(SIT_LABELS[sit] || "—")}</span>
            <span style="background:${loc === 1 ? "#2563eb22" : "#1f8a6522"};color:${loc === 1 ? "#1d4ed8" : "#15803d"};padding:2px 7px;border-radius:999px;font-weight:700;font-size:0.7rem;">
              ${loc === 1 ? "Urbana" : loc === 2 ? "Rural" : "—"}
            </span>
            <span style="background:${isGps ? "#0f766e22" : "#ca8a0422"};color:${isGps ? "#0f766e" : "#a16207"};padding:2px 7px;border-radius:999px;font-weight:700;font-size:0.7rem;">
              ${isGps ? "Geocodificada (QGIS)" : "Aprox. Município"}
            </span>
          </div>
          <div class="sp-row"><span>Cód. INEP</span><b class="mono">${Number(codEnt)}</b></div>
          <div class="sp-row"><span>Município</span><b>${escapeHtml(munInfo.NO_MUNICIPIO)}</b></div>
          <div class="sp-row"><span>Localização</span><b>${loc === 1 ? "Urbana" : loc === 2 ? "Rural" : "—"}</b></div>
          <div class="sp-row"><span>Dependência</span><b>${escapeHtml(DEP_LABELS[dep] || "—")}</b></div>
          <div class="sp-row"><span>Matrículas (${Number(ano)})</span><b>${fmtInt(mat)}</b></div>
          <div class="sp-row"><span>Docentes</span><b>${fmtInt(doc)}</b></div>
          ${addr ? `<div style="margin-top:6px;font-size:0.73rem;color:#52636b;"><b>Endereço:</b> ${escapeHtml(addr)}</div>` : ""}
          <div style="margin-top:4px;font-size:0.7rem;color:#788890;" class="mono">Lat: ${safeLat} · Lon: ${safeLon}</div>
          ${alerta ? `<div style="margin-top:4px;color:#c5532d;font-weight:700;font-size:0.72rem;">⚠ Alerta Censo: Ativa sem equipe/alunos</div>` : ""}
          <a class="sp-link" href="https://www.google.com/maps?q=${encodeURIComponent(safeLat + "," + safeLon)}" target="_blank" rel="noopener noreferrer">Abrir no Google Maps ↗</a>
        </div>
      `;
      marker.bindPopup(popupHtml, { maxWidth: 300 });
      markersByCode[String(codEnt)] = marker;
      markers.push(marker);
    }

    if (typeof schoolClusterLayer.addLayers === "function") {
      schoolClusterLayer.addLayers(markers);
    } else {
      markers.forEach((m) => schoolClusterLayer.addLayer(m));
    }

    return { total: markers.length, gps: gpsCount };
  }

  function focusSchool(codEnt) {
    const marker = markersByCode[String(codEnt)];
    if (!marker || !map) return;
    pushHistory();
    const latlng = marker.getLatLng();
    if (typeof schoolClusterLayer.zoomToShowLayer === "function") {
      schoolClusterLayer.zoomToShowLayer(marker, () => {
        map.setView(latlng, Math.max(map.getZoom(), 15));
        marker.openPopup();
      });
    } else {
      map.setView(latlng, 15);
      marker.openPopup();
    }
  }

  function renderLegend(ind, breaks, classCounts, state, pinStats) {
    const el = document.getElementById("map-legend");
    if (!el) return;
    const methodLabel = ind.diverging
      ? "Escala Divergente (centro = 0)"
      : state.classMethod === "quantile"
      ? "Quantis (5 classes)"
      : "Quebras Naturais — Jenks";

    let itemsHtml = "";
    if (ind.diverging) {
      const labels = [
        `< ${ind.format(breaks[1])}`,
        `${ind.format(breaks[1])} a < 0`,
        `Estável (0)`,
        `> 0 a ${ind.format(breaks[4])}`,
        `> ${ind.format(breaks[4])}`,
      ];
      for (let i = 0; i < 5; i++) {
        itemsHtml += `
          <div class="legend-item">
            <div class="legend-left">
              <span class="legend-swatch" style="background:${ind.palette[i]}"></span>
              <span>${labels[i]}</span>
            </div>
            <span class="legend-count">${classCounts[i]} mun.</span>
          </div>`;
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const lo = breaks[i];
        const hi = breaks[i + 1] !== undefined ? breaks[i + 1] : breaks[breaks.length - 1];
        itemsHtml += `
          <div class="legend-item">
            <div class="legend-left">
              <span class="legend-swatch" style="background:${ind.palette[i]}"></span>
              <span>${ind.format(lo)} – ${ind.format(hi)}</span>
            </div>
            <span class="legend-count">${classCounts[i]} mun.</span>
          </div>`;
      }
    }

    const pinsHtml =
      pinStats && pinStats.total > 0
        ? `<div style="margin-top:5px;padding-top:4px;border-top:1px solid var(--border);font-size:0.64rem;line-height:1.25;">
            <div style="font-weight:800;margin-bottom:2px;">Escolas (${fmtInt(pinStats.total)})</div>
            <div style="display:flex;gap:7px;flex-wrap:wrap;">
              <span><b style="color:#16a34a">●</b> Ativa</span>
              <span><b style="color:#d97706">●</b> Paral.</span>
              <span><b style="color:#dc2626">●</b> Ext.</span>
              <span><b style="color:#111111">●</b> Ativa 0/0</span>
            </div>
          </div>`
        : "";

    el.innerHTML = `
      <div class="legend-title">${ind.label}${ind.type === "anual" ? ` (${state.year})` : ""}</div>
      <div class="legend-subtitle">${methodLabel} · EPSG:4326</div>
      ${itemsHtml}
      ${pinsHtml}
    `;
  }

  return Object.freeze({
    INDICATORS,
    init,
    render,
    setBasemap,
    toggleLabels,
    resetZoom,
    goBack,
    focusMunicipality,
    focusSchool,
    getValueForMun,
    fmtInt,
  });
})();
