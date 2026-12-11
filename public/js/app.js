/**
 * Main application controller for Nusantara Land & Climate Explorer.
 */

import {
  fetchGeoJSON,
  fetchSummary,
  fetchProvinceDetail,
  getExportUrl,
  formatMetricValue,
  formatYoY,
} from "./api.js";
import { NusantaraMap } from "./map.js?v=4";
import { TrendChart } from "./charts.js";

const state = {
  year: 2024,
  metric: "tree_cover_loss_ha",
  summary: null,
  provincesCatalog: [],
  selectedPrimaryId: null,
  selectedCompareId: null,
  nextCompareSlot: "primary", // "primary" | "compare" (alternates A -> B -> A -> B)
  primaryDetail: null,
  compareDetail: null,
  compareMode: false,
  isPlaying: false,
  playTimer: null,
  activeView: "map", // "map" | "home" | "profiles" | "compare"
};

// DOM References
const els = {
  workspace: document.getElementById("workspace"),
  metricSelect: document.getElementById("metric-select"),
  yearSlider: document.getElementById("year-slider"),
  yearDisplay: document.getElementById("year-display"),
  playPauseBtn: document.getElementById("play-pause-btn"),
  playIcon: document.getElementById("play-icon"),
  pauseIcon: document.getElementById("pause-icon"),
  provinceSearch: document.getElementById("province-search"),
  searchResults: document.getElementById("search-results"),
  compareToggleBtn: document.getElementById("compare-toggle-btn"),
  compareToggleLabel: document.getElementById("compare-toggle-label"),
  compareHint: document.getElementById("compare-hint"),
  exportCsvBtn: document.getElementById("export-csv-btn"),
  resetViewBtn: document.getElementById("reset-view-btn"),

  nationalKpiLabel: document.getElementById("national-kpi-label"),
  nationalKpiValue: document.getElementById("national-kpi-value"),
  nationalKpiYoy: document.getElementById("national-kpi-yoy"),

  errorBanner: document.getElementById("error-banner"),
  errorMessage: document.getElementById("error-message"),
  errorDismissBtn: document.getElementById("error-dismiss-btn"),

  mapLoader: document.getElementById("map-loader"),
  panelLoader: document.getElementById("panel-loader"),

  overviewPanel: document.getElementById("overview-panel"),
  overviewMetricTitle: document.getElementById("overview-metric-title"),
  overviewYearPill: document.getElementById("overview-year-pill"),
  overviewMetricDesc: document.getElementById("overview-metric-desc"),
  topProvincesBody: document.getElementById("top-provinces-body"),

  detailPanel: document.getElementById("detail-panel"),
  closeDetailBtn: document.getElementById("close-detail-btn"),
  detailRegion: document.getElementById("detail-region"),
  detailIso: document.getElementById("detail-iso"),
  detailName: document.getElementById("detail-name"),
  detailArea: document.getElementById("detail-area"),

  kpiValueLabel: document.getElementById("kpi-value-label"),
  kpiCurrentValue: document.getElementById("kpi-current-value"),
  kpiUnit: document.getElementById("kpi-unit"),
  kpiYoyValue: document.getElementById("kpi-yoy-value"),
  kpiYoySub: document.getElementById("kpi-yoy-sub"),
  kpiRankValue: document.getElementById("kpi-rank-value"),
  kpiRankSub: document.getElementById("kpi-rank-sub"),

  compareSelect: document.getElementById("compare-select"),
  clearCompareBtn: document.getElementById("clear-compare-btn"),
  compareSummary: document.getElementById("compare-summary"),
  cmpAName: document.getElementById("cmp-a-name"),
  cmpAStats: document.getElementById("cmp-a-stats"),
  cmpBName: document.getElementById("cmp-b-name"),
  cmpBStats: document.getElementById("cmp-b-stats"),

  chartTitle: document.getElementById("chart-title"),
  chartUnit: document.getElementById("chart-unit"),
};

let mapInstance = null;
let trendChart = null;
let hasCenteredOnVisible = false;

function notifyMapResize() {
  if (!mapInstance || !mapInstance.map) return;
  const sync = () => {
    if (!mapInstance || !mapInstance.map) return;
    const size = mapInstance.map.getSize();
    mapInstance.map.invalidateSize({ animate: false });
    const newSize = mapInstance.map.getSize();
    if (!hasCenteredOnVisible && newSize.x > 0 && newSize.y > 0) {
      hasCenteredOnVisible = true;
      mapInstance.resetView();
    } else if (size.x === 0 && newSize.x > 0) {
      mapInstance.resetView();
    }
  };
  requestAnimationFrame(sync);
  setTimeout(sync, 220);
}

function syncClickHint() {
  if (!els.mapClickHint) return;
  els.mapClickHint.classList.toggle("is-hidden", Boolean(state.selectedPrimaryId));
}

function showError(message) {
  els.errorMessage.textContent = message;
  els.errorBanner.classList.remove("hidden");
}

function hideError() {
  els.errorBanner.classList.add("hidden");
}

function setMapLoading(loading) {
  els.mapLoader.classList.toggle("hidden", !loading);
}

function setPanelLoading(loading) {
  els.panelLoader.classList.toggle("hidden", !loading);
}

function stopTimelapse() {
  state.isPlaying = false;
  if (state.playTimer) {
    clearInterval(state.playTimer);
    state.playTimer = null;
  }
  els.playIcon.classList.remove("hidden");
  els.pauseIcon.classList.add("hidden");
  els.playPauseBtn.setAttribute("aria-label", "Play timelapse");
}

function startTimelapse() {
  state.isPlaying = true;
  els.playIcon.classList.add("hidden");
  els.pauseIcon.classList.remove("hidden");
  els.playPauseBtn.setAttribute("aria-label", "Pause timelapse");

  if (state.year >= 2024) {
    state.year = 2015;
    els.yearSlider.value = String(state.year);
    els.yearDisplay.textContent = String(state.year);
    refreshView();
  }

  state.playTimer = setInterval(async () => {
    const nextYear = state.year >= 2024 ? 2015 : state.year + 1;
    state.year = nextYear;
    els.yearSlider.value = String(state.year);
    els.yearDisplay.textContent = String(state.year);
    await refreshView();
  }, 1100);
}

function updateCompareModeUI() {
  els.compareToggleBtn.classList.toggle("active", state.compareMode);
  els.compareToggleBtn.setAttribute("aria-pressed", String(state.compareMode));
  els.compareToggleLabel.textContent = state.compareMode
    ? "Compare: On"
    : "Compare: Off";
  els.compareHint.classList.toggle("hidden", !state.compareMode);
}

function populateCompareDropdown() {
  const sorted = [...state.provincesCatalog].sort((a, b) => a.name.localeCompare(b.name));
  const currentCompare = state.selectedCompareId || "";
  els.compareSelect.innerHTML = '<option value="">Select a 2nd province to compare…</option>';
  for (const p of sorted) {
    if (p.province_id === state.selectedPrimaryId) continue;
    const opt = document.createElement("option");
    opt.value = p.province_id;
    opt.textContent = `${p.name} (${p.region})`;
    if (p.province_id === currentCompare) {
      opt.selected = true;
    }
    els.compareSelect.appendChild(opt);
  }
}

function renderNationalHeader(summary) {
  const aggLabel = summary.national_summary.aggregation === "sum" ? "National Total" : "National Average";
  els.nationalKpiLabel.textContent = `${aggLabel} (${summary.year})`;

  const formattedVal = formatMetricValue(summary.national_summary.total_or_avg, summary.metric);
  els.nationalKpiValue.textContent = `${formattedVal} ${summary.metric_info.unit}`;

  const yoy = formatYoY(summary.national_summary.yoy_change_pct);
  els.nationalKpiYoy.textContent = yoy.text;
  els.nationalKpiYoy.className = `yoy-badge ${yoy.cls}`;
}

function renderOverviewPanel(summary) {
  els.overviewMetricTitle.textContent = summary.metric_info.label;
  els.overviewYearPill.textContent = String(summary.year);
  els.overviewMetricDesc.textContent = summary.metric_info.description;

  const topRows = summary.provinces.slice(0, 8);
  els.topProvincesBody.innerHTML = topRows
    .map((p) => {
      const yoy = formatYoY(p.yoy_change_pct);
      return `
        <tr data-province-id="${p.province_id}">
          <td>#${p.rank}</td>
          <td><strong>${p.name}</strong></td>
          <td class="num">${formatMetricValue(p.value, summary.metric)}</td>
          <td class="num"><span class="yoy-badge ${yoy.cls}">${yoy.text}</span></td>
        </tr>
      `;
    })
    .join("");

  els.topProvincesBody.querySelectorAll("tr[data-province-id]").forEach((row) => {
    row.addEventListener("click", () => {
      const pid = row.getAttribute("data-province-id");
      selectProvince(pid, { zoom: true });
    });
  });
}

function renderProvinceDetailPanel() {
  const primary = state.primaryDetail;
  if (!primary) {
    els.overviewPanel.classList.remove("hidden");
    els.detailPanel.classList.add("hidden");
    return;
  }

  els.overviewPanel.classList.add("hidden");
  els.detailPanel.classList.remove("hidden");

  els.detailRegion.textContent = primary.region;
  els.detailIso.textContent = primary.province_id;
  els.detailName.textContent = primary.name;
  els.detailArea.textContent = `Land area: ${primary.area_km2.toLocaleString("en-US")} km²`;

  els.kpiValueLabel.textContent = `${primary.selected_year} Value`;
  els.kpiCurrentValue.textContent = formatMetricValue(primary.kpi.current_value, state.metric);
  els.kpiUnit.textContent = primary.kpi.unit;

  const yoy = formatYoY(primary.kpi.yoy_change_pct);
  els.kpiYoyValue.textContent = yoy.text;
  els.kpiYoyValue.className = `kpi-value ${yoy.cls === "up" ? "positive" : yoy.cls === "down" ? "negative" : ""}`;
  els.kpiYoySub.textContent = primary.selected_year > 2015 ? `vs ${primary.selected_year - 1}` : "baseline year";

  els.kpiRankValue.textContent = `#${primary.kpi.national_rank}`;
  els.kpiRankSub.textContent = `of ${primary.kpi.total_provinces} provinces`;

  populateCompareDropdown();

  const compare = state.compareDetail;
  els.clearCompareBtn.classList.toggle("hidden", !compare);
  els.compareSummary.classList.toggle("hidden", !compare);

  if (compare) {
    els.cmpAName.textContent = primary.name;
    els.cmpAStats.textContent = `${formatMetricValue(primary.kpi.current_value, state.metric)} ${primary.kpi.unit} · #${primary.kpi.national_rank}`;
    els.cmpBName.textContent = compare.name;
    els.cmpBStats.textContent = `${formatMetricValue(compare.kpi.current_value, state.metric)} ${compare.kpi.unit} · #${compare.kpi.national_rank}`;
    els.chartTitle.textContent = `${primary.metric_info.label}: ${primary.name} vs ${compare.name}`;
  } else {
    els.chartTitle.textContent = `${primary.metric_info.label} (2015–2024)`;
  }

  els.chartUnit.textContent = primary.kpi.unit;

  trendChart.render({
    primaryDetail: primary,
    compareDetail: compare,
    metric: state.metric,
    selectedYear: state.year,
    unit: primary.kpi.unit,
  });
}

async function loadSelectedProvinceDetails() {
  if (!state.selectedPrimaryId) {
    state.primaryDetail = null;
    state.compareDetail = null;
    renderProvinceDetailPanel();
    return;
  }

  setPanelLoading(true);
  try {
    const requests = [
      fetchProvinceDetail(state.selectedPrimaryId, state.year, state.metric),
    ];
    if (state.selectedCompareId && state.selectedCompareId !== state.selectedPrimaryId) {
      requests.push(fetchProvinceDetail(state.selectedCompareId, state.year, state.metric));
    }

    const [primaryRes, compareRes] = await Promise.all(requests);
    state.primaryDetail = primaryRes;
    state.compareDetail = compareRes || null;
    renderProvinceDetailPanel();
    hideError();
  } catch (err) {
    showError(`Failed to load province details: ${err.message}`);
  } finally {
    setPanelLoading(false);
  }
}

async function selectProvince(provinceId, { zoom = false } = {}) {
  if (state.compareMode) {
    if (provinceId === state.selectedPrimaryId || provinceId === state.selectedCompareId) {
      // Already in one of the two comparison slots; keep pair intact
    } else if (!state.selectedPrimaryId) {
      state.selectedPrimaryId = provinceId;
      state.nextCompareSlot = "compare";
    } else if (!state.selectedCompareId) {
      state.selectedCompareId = provinceId;
      state.nextCompareSlot = "primary";
    } else if (state.nextCompareSlot === "primary") {
      state.selectedPrimaryId = provinceId;
      state.nextCompareSlot = "compare";
    } else {
      state.selectedCompareId = provinceId;
      state.nextCompareSlot = "primary";
    }
  } else {
    state.selectedPrimaryId = provinceId;
    if (state.selectedCompareId === provinceId) {
      state.selectedCompareId = null;
    }
    state.nextCompareSlot = "compare";
  }

  if (els.workspace) {
    els.workspace.classList.remove("panel-only");
    els.workspace.classList.add("show-panel");
  }
  syncClickHint();
  notifyMapResize();

  mapInstance.setSelection(state.selectedPrimaryId, state.selectedCompareId);
  if (zoom) {
    mapInstance.zoomToProvince(provinceId);
  }
  await loadSelectedProvinceDetails();
}

async function refreshView() {
  try {
    const summary = await fetchSummary(state.year, state.metric);
    state.summary = summary;
    state.provincesCatalog = summary.provinces;

    renderNationalHeader(summary);
    renderOverviewPanel(summary);
    mapInstance.updateData(summary);
    mapInstance.setSelection(state.selectedPrimaryId, state.selectedCompareId);

    if (state.selectedPrimaryId) {
      await loadSelectedProvinceDetails();
    }
    hideError();
  } catch (err) {
    showError(`Unable to fetch environmental summary: ${err.message}`);
  }
}

function setupSearch() {
  const renderDropdown = (query) => {
    const q = query.trim().toLowerCase();
    if (!q) {
      els.searchResults.classList.add("hidden");
      return;
    }

    const matches = state.provincesCatalog
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q) ||
          p.province_id.toLowerCase().includes(q)
      )
      .slice(0, 8);

    if (matches.length === 0) {
      els.searchResults.innerHTML = '<li class="region-tag">No matching province</li>';
      els.searchResults.classList.remove("hidden");
      return;
    }

    els.searchResults.innerHTML = matches
      .map(
        (p) => `
          <li role="option" data-province-id="${p.province_id}">
            <span>${p.name}</span>
            <span class="region-tag">${p.region}</span>
          </li>
        `
      )
      .join("");
    els.searchResults.classList.remove("hidden");

    els.searchResults.querySelectorAll("li[data-province-id]").forEach((item) => {
      item.addEventListener("click", () => {
        const pid = item.getAttribute("data-province-id");
        els.provinceSearch.value = item.querySelector("span").textContent;
        els.searchResults.classList.add("hidden");
        selectProvince(pid, { zoom: true });
      });
    });
  };

  els.provinceSearch.addEventListener("input", (e) => renderDropdown(e.target.value));
  els.provinceSearch.addEventListener("focus", (e) => renderDropdown(e.target.value));
  document.addEventListener("click", (e) => {
    if (!els.provinceSearch.contains(e.target) && !els.searchResults.contains(e.target)) {
      els.searchResults.classList.add("hidden");
    }
  });
}

function bindEvents() {
  els.metricSelect.addEventListener("change", async (e) => {
    state.metric = e.target.value;
    window.dispatchEvent(new CustomEvent("nusantara:metric-changed", { detail: { metric: state.metric } }));
    await refreshView();
  });

  els.yearSlider.addEventListener("input", async (e) => {
    if (state.isPlaying) stopTimelapse();
    state.year = Number(e.target.value);
    els.yearDisplay.textContent = String(state.year);
    await refreshView();
  });

  els.playPauseBtn.addEventListener("click", () => {
    if (state.isPlaying) {
      stopTimelapse();
    } else {
      startTimelapse();
    }
  });

  els.compareToggleBtn.addEventListener("click", () => {
    state.compareMode = !state.compareMode;
    if (state.compareMode) {
      state.nextCompareSlot = !state.selectedPrimaryId
        ? "primary"
        : !state.selectedCompareId
          ? "compare"
          : "primary";
    }
    updateCompareModeUI();
  });

  els.compareSelect.addEventListener("change", async (e) => {
    const val = e.target.value;
    state.selectedCompareId = val || null;
    state.nextCompareSlot = state.selectedCompareId ? "primary" : "compare";
    mapInstance.setSelection(state.selectedPrimaryId, state.selectedCompareId);
    await loadSelectedProvinceDetails();
  });

  els.clearCompareBtn.addEventListener("click", async () => {
    state.selectedCompareId = null;
    state.nextCompareSlot = "compare";
    els.compareSelect.value = "";
    mapInstance.setSelection(state.selectedPrimaryId, null);
    await loadSelectedProvinceDetails();
  });

  els.closeDetailBtn.addEventListener("click", () => {
    state.selectedPrimaryId = null;
    state.selectedCompareId = null;
    state.nextCompareSlot = "primary";
    state.primaryDetail = null;
    state.compareDetail = null;
    mapInstance.setSelection(null, null);
    renderProvinceDetailPanel();
    syncClickHint();

    if (els.workspace && state.activeView === "map") {
      els.workspace.classList.remove("show-panel", "panel-only");
    } else if (els.workspace && (state.activeView === "home" || state.activeView === "profiles")) {
      els.workspace.classList.remove("show-panel");
      els.workspace.classList.add("panel-only");
    }
    notifyMapResize();
  });

  els.resetViewBtn.addEventListener("click", () => {
    mapInstance.resetView();
  });

  els.exportCsvBtn.addEventListener("click", () => {
    const url = getExportUrl(state.year, state.metric);
    window.location.href = url;
  });

  els.errorDismissBtn.addEventListener("click", hideError);

  setupSearch();
}

async function init() {
  mapInstance = new NusantaraMap("map", (provinceId) => {
    selectProvince(provinceId, { zoom: false });
  });
  trendChart = new TrendChart("trend-chart");
  bindEvents();

  setMapLoading(true);
  try {
    const [geojson, summary] = await Promise.all([
      fetchGeoJSON(),
      fetchSummary(state.year, state.metric),
    ]);

    state.summary = summary;
    state.provincesCatalog = summary.provinces;

    mapInstance.loadGeoJSON(geojson);
    mapInstance.updateData(summary);
    renderNationalHeader(summary);
    renderOverviewPanel(summary);
    hideError();
  } catch (err) {
    showError(`Initialization failed: ${err.message}`);
  } finally {
    setMapLoading(false);
    notifyMapResize();
  }
}

// Expose controller API for sidebar navigation (layout.js)
window.nusantaraApp = {
  invalidateMap() {
    notifyMapResize();
  },

  showInteractiveMap() {
    state.activeView = "map";
    if (els.workspace) {
      els.workspace.classList.remove("panel-only");
      // Show full-width Interactive Map in the right section (unless user actively selected a province drawer; reset drawer cleanly on explicit menu click)
      els.workspace.classList.remove("show-panel");
    }
    state.selectedPrimaryId = null;
    state.selectedCompareId = null;
    state.primaryDetail = null;
    state.compareDetail = null;
    if (mapInstance) {
      mapInstance.setSelection(null, null);
    }
    renderProvinceDetailPanel();
    syncClickHint();
    notifyMapResize();
  },

  showOverview(viewName = "home") {
    state.activeView = viewName;
    state.selectedPrimaryId = null;
    state.selectedCompareId = null;
    state.primaryDetail = null;
    state.compareDetail = null;
    if (mapInstance) {
      mapInstance.setSelection(null, null);
    }
    renderProvinceDetailPanel();
    if (els.workspace) {
      els.workspace.classList.remove("show-panel");
      els.workspace.classList.add("panel-only");
    }
  },

  async showCompareView() {
    state.activeView = "compare";
    if (!state.compareMode) {
      state.compareMode = true;
      updateCompareModeUI();
    }
    if (els.workspace) {
      els.workspace.classList.remove("panel-only");
      els.workspace.classList.add("show-panel");
    }
    if (!state.selectedPrimaryId && state.provincesCatalog.length > 0) {
      await selectProvince(state.provincesCatalog[0].province_id, { zoom: false });
    } else {
      notifyMapResize();
    }
  },

  async setMetric(metricKey) {
    if (!metricKey || state.metric === metricKey) return;
    state.metric = metricKey;
    if (els.metricSelect) {
      els.metricSelect.value = metricKey;
    }
    window.dispatchEvent(new CustomEvent("nusantara:metric-changed", { detail: { metric: metricKey } }));
    await refreshView();
  },

  getMetric() {
    return state.metric;
  },

  exportCsv() {
    window.location.href = getExportUrl(state.year, state.metric);
  },
};

init();
