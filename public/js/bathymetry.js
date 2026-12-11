/**
 * BathymetryAtlasLayer - custom Leaflet canvas layer.
 *
 * Paints a crisp white ocean, casts a soft south-east drop shadow from
 * Indonesia's islands, then punches out the land polygons (destination-out)
 * so the hillshaded choropleth islands underneath show through.
 */

// ---------------------------------------------------------------------------
// Custom Leaflet Layer Class
// ---------------------------------------------------------------------------

export function createBathymetryLayer(geojson, paneName) {
  const BathymetryLayer = L.Layer.extend({
    initialize(data, pane) {
      this._geojson = data;
      this._paneName = pane;
      this._canvas = null;
      this._ctx = null;
      this._maskCanvas = document.createElement("canvas");
      this._maskCtx = this._maskCanvas.getContext("2d", { willReadFrequently: true });
      this._renderToken = 0;
    },

    onAdd(map) {
      this._map = map;
      this._canvas = L.DomUtil.create("canvas", "bathymetry-atlas-canvas leaflet-zoom-animated");
      this._ctx = this._canvas.getContext("2d");

      const pane = map.getPane(this._paneName) || map.getPanes().overlayPane;
      pane.appendChild(this._canvas);

      map.on("moveend zoomend resize viewreset", this._reset, this);
      if (map.options.zoomAnimation && L.Browser.any3d) {
        map.on("zoomanim", this._animateZoom, this);
      }

      this._reset();
    },

    onRemove(map) {
      map.off("moveend zoomend resize viewreset", this._reset, this);
      map.off("zoomanim", this._animateZoom, this);
      if (this._canvas && this._canvas.parentNode) {
        this._canvas.parentNode.removeChild(this._canvas);
      }
      this._canvas = null;
      this._ctx = null;
    },

    setGeoJSON(data) {
      this._geojson = data;
      if (this._map) this._reset();
    },

    _animateZoom(e) {
      if (!this._canvas || !this._bounds) return;
      const scale = this._map.getZoomScale(e.zoom);
      const offset = this._map._latLngBoundsToNewLayerBounds(this._bounds, e.zoom, e.center).min;
      L.DomUtil.setTransform(this._canvas, offset, scale);
    },

    _reset() {
      if (!this._map || !this._canvas) return;

      const size = this._map.getSize();
      if (size.x === 0 || size.y === 0) return;

      const topLeft = this._map.containerPointToLayerPoint([0, 0]);
      this._bounds = this._map.getBounds();

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this._canvas.width = Math.round(size.x * dpr);
      this._canvas.height = Math.round(size.y * dpr);
      this._canvas.style.width = `${size.x}px`;
      this._canvas.style.height = `${size.y}px`;
      L.DomUtil.setPosition(this._canvas, topLeft);

      this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._draw(size.x, size.y);
    },

    _traceLandPaths(ctx, scaleX, scaleY) {
      if (!this._geojson || !this._geojson.features) return;
      const map = this._map;

      ctx.beginPath();
      for (const feature of this._geojson.features) {
        const geom = feature.geometry;
        if (!geom) continue;
        const polygons = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
        for (const poly of polygons) {
          for (const ring of poly) {
            for (let i = 0; i < ring.length; i++) {
              const pt = map.latLngToContainerPoint([ring[i][1], ring[i][0]]);
              const x = pt.x * scaleX;
              const y = pt.y * scaleY;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.closePath();
          }
        }
      }
    },

    _draw(width, height) {
      const ctx = this._ctx;
      const map = this._map;

      // 1. Soft slate-blue atlas ocean base
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#E6ECEF";
      ctx.fillRect(0, 0, width, height);

      if (!this._geojson || !this._geojson.features) {
        ctx.restore();
        return;
      }

      // 2. Soft southeast drop-shadow cast by the islands onto the white ocean
      ctx.save();
      this._traceLandPaths(ctx, 1, 1);
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(24, 36, 46, 0.36)";
      ctx.shadowBlur = 13;
      ctx.shadowOffsetX = 6;
      ctx.shadowOffsetY = 8;
      ctx.fill();

      // Secondary tighter coastal shadow for crisp 3D elevation edge
      ctx.shadowColor = "rgba(24, 36, 46, 0.24)";
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 3;
      ctx.fill();
      ctx.restore();

      // 3. Punch out land interiors so the 3D hillshaded + choropleth islands underneath show through!
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      this._traceLandPaths(ctx, 1, 1);
      ctx.fillStyle = "#000000";
      ctx.fill();
      ctx.restore();

      // 4. Delicate coastline rim
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      this._traceLandPaths(ctx, 1, 1);
      ctx.strokeStyle = "rgba(52, 68, 76, 0.34)";
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    },
  });

  return new BathymetryLayer(geojson, paneName);
}
