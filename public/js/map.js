/**
 * NusantaraMap — Topographic Bathymetric Atlas Choropleth (Leaflet)
 *
 * 5-layer cartographic stack inspired by engraved bathymetric shaded-relief atlases:
 *  1. tilePane (z=200)        : Esri World Hillshade (3D mountain relief)
 *  2. choroplethPane (z=320)  : Province fills with CSS mix-blend-mode: multiply
 *  3. bathymetryPane (z=380)  : Pure white ocean + organic steel-blue bathymetric contours
 *                               + inline depth labels + 3D SE island drop-shadows
 *                               + destination-out land cutout
 *  4. interactionPane (z=420) : Subtle borders, hover/selection outlines, tooltips
 *  5. atlasLabelsPane (z=460) : Crisp minimalist editorial island & province typography
 */

import { formatMetricValue, formatYoY } from "./api.js";
import { createBathymetryLayer } from "./bathymetry.js?v=2";

const INDONESIA_CENTER = [-2.2, 118.0];
const INDONESIA_ZOOM = 5;

// Luminous editorial cartographic palettes tuned for multiply blending over 3D hillshade
const PALETTES = {
  tree_cover_loss_ha: ["#e8e6c5", "#e2cb88", "#df9d52", "#d4673a", "#b43a2b", "#7d211b"],
  carbon_emissions_mt: ["#eae4d0", "#e5bb7a", "#db8247", "#c2492c", "#932521", "#611718"],
  restoration_priority_score: ["#dfe8cf", "#b8d39c", "#88b772", "#4e9361", "#266c4c", "#144835"],
  water_stress_index: ["#dcecf2", "#a8d1e1", "#6ba9c8", "#3a7da7", "#235483", "#16345c"],
};

// Cleanly positioned archipelago labels for overview zoom (z <= 5)
const ARCHIPELAGO_LABELS = [
  { name: "Sumatra", lat: -0.6, lng: 98.2, size: "lg" },
  { name: "Java", lat: -8.65, lng: 109.8, size: "lg" },
  { name: "Kalimantan", lat: 1.55, lng: 113.8, size: "lg" },
  { name: "Sulawesi", lat: -1.4, lng: 123.5, size: "lg" },
  { name: "Papua", lat: -3.9, lng: 138.0, size: "lg" },
  { name: "Bali", lat: -9.35, lng: 115.2, size: "sm" },
  { name: "Nusa Tenggara", lat: -10.3, lng: 120.5, size: "md" },
  { name: "Maluku", lat: -3.2, lng: 129.6, size: "md" },
  { name: "Halmahera", lat: 1.45, lng: 129.2, size: "sm" },
];

function computeFeatureAnchor(feature) {
  const geom = feature.geometry;
  if (!geom) return null;
  const polygons = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  let bestRing = null;
  let bestArea = -1;

  for (const poly of polygons) {
    const ring = poly[0];
    if (!ring || ring.length < 3) continue;
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (const pt of ring) {
      if (pt[0] < minLng) minLng = pt[0];
      if (pt[0] > maxLng) maxLng = pt[0];
      if (pt[1] < minLat) minLat = pt[1];
      if (pt[1] > maxLat) maxLat = pt[1];
    }
    const area = (maxLng - minLng) * (maxLat - minLat);
    if (area > bestArea) {
      bestArea = area;
      bestRing = ring;
    }
  }

  if (!bestRing) return null;
  let sumLng = 0;
  let sumLat = 0;
  for (const pt of bestRing) {
    sumLng += pt[0];
    sumLat += pt[1];
  }
  return [sumLat / bestRing.length, sumLng / bestRing.length];
}

export class NusantaraMap {
  constructor(containerId, onProvinceClick) {
    this.onProvinceClick = onProvinceClick;
    this.choroplethLayer = null;
    this.interactionLayer = null;
    this.bathymetryLayer = null;
    this.choroplethById = new Map();
    this.interactionById = new Map();
    this.provinceLookup = new Map();
    this.archipelagoLabelGroup = null;
    this.provinceLabelGroup = null;

    this.currentMetric = "tree_cover_loss_ha";
    this.currentYear = 2024;
    this.currentUnit = "ha";
    this.currentMetricLabel = "Tree Cover Loss";
    this.currentBreaks = [0, 5000, 15000, 35000, 65000, 100000];
    this.selectedPrimaryId = null;
    this.selectedCompareId = null;

    const initialZoom = window.innerWidth <= 768 ? 4 : INDONESIA_ZOOM;
    this.map = L.map(containerId, {
      center: INDONESIA_CENTER,
      zoom: initialZoom,
      minZoom: 3,
      maxZoom: 9,
      zoomControl: true,
      keyboard: false,
      preferCanvas: false,
    });
    this.map.getContainer().removeAttribute("tabindex");

    // Configure custom cartographic panes
    const choroplethPane = this.map.createPane("choroplethPane");
    choroplethPane.style.zIndex = "320";
    choroplethPane.style.mixBlendMode = "multiply";
    choroplethPane.style.pointerEvents = "none";

    const bathymetryPane = this.map.createPane("bathymetryPane");
    bathymetryPane.style.zIndex = "380";
    bathymetryPane.style.pointerEvents = "none";

    const interactionPane = this.map.createPane("interactionPane");
    interactionPane.style.zIndex = "420";

    const labelsPane = this.map.createPane("atlasLabelsPane");
    labelsPane.style.zIndex = "460";
    labelsPane.style.pointerEvents = "none";

    // Layer 1: Esri World Hillshade (real 3D terrain elevation relief)
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}",
      {
        attribution: 'Elevation &copy; <a href="https://www.esri.com/">Esri</a> &middot; Bathymetric Atlas Styling',
        maxZoom: 13,
        className: "relief-hillshade-tiles",
      }
    ).addTo(this.map);

    // Legend control (refined paper-atlas style)
    this.legendControl = L.control({ position: "bottomleft" });
    this.legendControl.onAdd = () => {
      this.legendContainer = L.DomUtil.create("div", "map-legend");
      return this.legendContainer;
    };
    this.legendControl.addTo(this.map);

    // Toggle archipelago vs province editorial labels based on zoom level
    this.map.on("zoomend", () => this._syncLabelVisibility());
  }

  getColor(value) {
    const palette = PALETTES[this.currentMetric] || PALETTES.tree_cover_loss_ha;
    const breaks = this.currentBreaks;
    if (value === null || value === undefined) return "#e7e5d6";
    for (let i = breaks.length - 1; i >= 0; i--) {
      if (value >= breaks[i]) {
        return palette[Math.min(i, palette.length - 1)];
      }
    }
    return palette[0];
  }

  getChoroplethStyle(provinceId) {
    const rec = this.provinceLookup.get(provinceId);
    const fillColor = rec ? this.getColor(rec.value) : "#e7e5d6";
    return {
      fillColor,
      fillOpacity: 0.86,
      stroke: false,
    };
  }

  getInteractionStyle(provinceId) {
    if (provinceId === this.selectedPrimaryId) {
      return {
        fillColor: "#ffffff",
        fillOpacity: 0.001,
        color: "#111e26",
        weight: 2.6,
        dashArray: "",
      };
    }

    if (provinceId === this.selectedCompareId) {
      return {
        fillColor: "#6366f1",
        fillOpacity: 0.06,
        color: "#4f46e5",
        weight: 2.5,
        dashArray: "5 4",
      };
    }

    return {
      fillColor: "#000000",
      fillOpacity: 0.001,
      color: "rgba(38, 54, 62, 0.26)",
      weight: 0.75,
      dashArray: "",
    };
  }

  buildTooltipHtml(provinceId, fallbackName, fallbackRegion) {
    const rec = this.provinceLookup.get(provinceId);
    if (!rec) {
      return `<div class="tooltip-title">${fallbackName}</div><div class="tooltip-meta">${fallbackRegion}</div>`;
    }
    const valStr = formatMetricValue(rec.value, this.currentMetric);
    const yoy = formatYoY(rec.yoy_change_pct);
    return `
      <div class="tooltip-title">${rec.name}</div>
      <div class="tooltip-meta">${rec.region} &middot; Rank #${rec.rank}</div>
      <div class="tooltip-val">
        <strong>${valStr}</strong> ${this.currentUnit}<br/>
        YoY: <strong>${yoy.text}</strong> (${this.currentYear})
      </div>
    `;
  }

  _buildEditorialLabels(geojson) {
    if (this.archipelagoLabelGroup) {
      this.map.removeLayer(this.archipelagoLabelGroup);
    }
    if (this.provinceLabelGroup) {
      this.map.removeLayer(this.provinceLabelGroup);
    }

    // Overview island/archipelago labels
    const archMarkers = ARCHIPELAGO_LABELS.map((item) =>
      L.marker([item.lat, item.lng], {
        pane: "atlasLabelsPane",
        interactive: false,
        icon: L.divIcon({
          className: `atlas-label atlas-label-${item.size}`,
          html: `<span>${item.name}</span>`,
          iconSize: null,
        }),
      })
    );
    this.archipelagoLabelGroup = L.layerGroup(archMarkers);

    // Zoomed-in province labels
    const provMarkers = [];
    for (const feature of geojson.features) {
      const anchor = computeFeatureAnchor(feature);
      if (!anchor) continue;
      provMarkers.push(
        L.marker(anchor, {
          pane: "atlasLabelsPane",
          interactive: false,
          icon: L.divIcon({
            className: "atlas-label atlas-label-prov",
            html: `<span>${feature.properties.name}</span>`,
            iconSize: null,
          }),
        })
      );
    }
    this.provinceLabelGroup = L.layerGroup(provMarkers);
    this._syncLabelVisibility();
  }

  _syncLabelVisibility() {
    if (!this.archipelagoLabelGroup || !this.provinceLabelGroup) return;
    const zoom = this.map.getZoom();
    if (zoom >= 6) {
      if (this.map.hasLayer(this.archipelagoLabelGroup)) {
        this.map.removeLayer(this.archipelagoLabelGroup);
      }
      if (!this.map.hasLayer(this.provinceLabelGroup)) {
        this.provinceLabelGroup.addTo(this.map);
      }
    } else {
      if (this.map.hasLayer(this.provinceLabelGroup)) {
        this.map.removeLayer(this.provinceLabelGroup);
      }
      if (!this.map.hasLayer(this.archipelagoLabelGroup)) {
        this.archipelagoLabelGroup.addTo(this.map);
      }
    }
  }

  loadGeoJSON(geojson) {
    if (this.choroplethLayer) this.map.removeLayer(this.choroplethLayer);
    if (this.interactionLayer) this.map.removeLayer(this.interactionLayer);
    if (this.bathymetryLayer) this.map.removeLayer(this.bathymetryLayer);

    this.choroplethById.clear();
    this.interactionById.clear();

    // Layer 2: Multiplied choropleth fills over 3D hillshade
    this.choroplethLayer = L.geoJSON(geojson, {
      pane: "choroplethPane",
      interactive: false,
      style: (feature) => this.getChoroplethStyle(feature.properties.province_id),
      onEachFeature: (feature, layer) => {
        this.choroplethById.set(feature.properties.province_id, layer);
      },
    }).addTo(this.map);

    // Layer 3: Crisp white ocean + steel-blue bathymetry contours + SE island drop-shadows
    this.bathymetryLayer = createBathymetryLayer(geojson, "bathymetryPane");
    this.bathymetryLayer.addTo(this.map);

    // Layer 4: Interactive province hit layer, borders, hover highlights & tooltips
    this.interactionLayer = L.geoJSON(geojson, {
      pane: "interactionPane",
      style: (feature) => this.getInteractionStyle(feature.properties.province_id),
      onEachFeature: (feature, layer) => {
        const { province_id, name, region } = feature.properties;
        this.interactionById.set(province_id, layer);

        layer.bindTooltip(() => this.buildTooltipHtml(province_id, name, region), {
          sticky: true,
          className: "province-tooltip",
          direction: "top",
          offset: [0, -10],
        });

        layer.on({
          add: (e) => {
            const el = e.target.getElement && e.target.getElement();
            if (el) el.removeAttribute("tabindex");
          },
          mouseover: (e) => {
            const target = e.target;
            target.setStyle({
              weight: 2.0,
              color: "#15232c",
              fillColor: "#ffffff",
              fillOpacity: 0.16,
            });
            if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
              target.bringToFront();
            }
          },
          mouseout: () => {
            this.refreshLayerStyle(province_id);
          },
          click: () => {
            if (typeof this.onProvinceClick === "function") {
              this.onProvinceClick(province_id);
            }
          },
        });
      },
    }).addTo(this.map);

    // Prevent Chromium's SVG focus-scroll bug (Leaflet 1.9 sets tabindex="0" on paths)
    this.interactionLayer.eachLayer((l) => {
      const el = l.getElement && l.getElement();
      if (el) el.removeAttribute("tabindex");
    });

    // Layer 5: Minimalist editorial labels
    this._buildEditorialLabels(geojson);
  }

  updateData(summaryData) {
    this.currentMetric = summaryData.metric;
    this.currentYear = summaryData.year;
    this.currentUnit = summaryData.metric_info.unit;
    this.currentMetricLabel = summaryData.metric_info.label;
    this.currentBreaks = summaryData.national_summary.breaks;

    this.provinceLookup.clear();
    for (const p of summaryData.provinces) {
      this.provinceLookup.set(p.province_id, p);
    }

    this.refreshAllStyles();
    this.updateLegend();
  }

  setSelection(primaryId, compareId) {
    this.selectedPrimaryId = primaryId || null;
    this.selectedCompareId = compareId || null;
    this.refreshAllStyles();

    if (this.selectedPrimaryId && this.interactionById.has(this.selectedPrimaryId)) {
      this.interactionById.get(this.selectedPrimaryId).bringToFront();
    }
    if (this.selectedCompareId && this.interactionById.has(this.selectedCompareId)) {
      this.interactionById.get(this.selectedCompareId).bringToFront();
    }
  }

  refreshLayerStyle(provinceId) {
    const chLayer = this.choroplethById.get(provinceId);
    if (chLayer) {
      chLayer.setStyle(this.getChoroplethStyle(provinceId));
    }
    const intLayer = this.interactionById.get(provinceId);
    if (intLayer) {
      intLayer.setStyle(this.getInteractionStyle(provinceId));
    }
  }

  refreshAllStyles() {
    for (const [provinceId, layer] of this.choroplethById.entries()) {
      layer.setStyle(this.getChoroplethStyle(provinceId));
    }
    for (const [provinceId, layer] of this.interactionById.entries()) {
      layer.setStyle(this.getInteractionStyle(provinceId));
    }
  }

  zoomToProvince(provinceId) {
    const layer = this.interactionById.get(provinceId);
    if (!layer) return;
    const bounds = layer.getBounds();
    if (bounds && bounds.isValid()) {
      this.map.fitBounds(bounds, { padding: [44, 44], maxZoom: 7 });
    }
  }

  resetView() {
    const targetZoom = window.innerWidth <= 768 ? 4 : INDONESIA_ZOOM;
    this.map.setView(INDONESIA_CENTER, targetZoom, { animate: true });
  }

  updateLegend() {
    if (!this.legendContainer) return;
    const breaks = this.currentBreaks;
    const palette = PALETTES[this.currentMetric] || PALETTES.tree_cover_loss_ha;

    const formatBound = (val) => {
      if (this.currentMetric === "tree_cover_loss_ha") {
        return val >= 1000 ? `${(val / 1000).toFixed(0)}k` : String(val);
      }
      if (this.currentMetric === "water_stress_index") {
        return Number(val).toFixed(1);
      }
      return String(val);
    };

    let html = `
      <div class="map-legend-title">${this.currentMetricLabel}</div>
      <div class="map-legend-subtitle">${this.currentUnit} &middot; Shaded relief</div>
    `;
    for (let i = 0; i < breaks.length; i++) {
      const from = breaks[i];
      const to = breaks[i + 1];
      const label = to !== undefined
        ? `${formatBound(from)} – ${formatBound(to)}`
        : `${formatBound(from)}+`;
      const color = palette[Math.min(i, palette.length - 1)];
      html += `
        <div class="map-legend-item">
          <span class="map-legend-swatch" style="background:${color}"></span>
          <span>${label}</span>
        </div>
      `;
    }
    this.legendContainer.innerHTML = html;
  }
}
