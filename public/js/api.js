/**
 * API client and formatting helpers for Nusantara Land & Climate Explorer.
 */

export async function fetchJSON(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody && errBody.detail) {
        detail = errBody.detail;
      }
    } catch (_) {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }

  return response.json();
}

export function fetchGeoJSON() {
  return fetchJSON("/data/indonesia_provinces.geojson");
}

export function fetchSummary(year, metric) {
  const params = new URLSearchParams({
    year: String(year),
    metric,
  });
  return fetchJSON(`/api/summary?${params.toString()}`);
}

export function fetchProvinceDetail(provinceId, year, metric) {
  const params = new URLSearchParams({
    year: String(year),
    metric,
  });
  return fetchJSON(`/api/provinces/${encodeURIComponent(provinceId)}?${params.toString()}`);
}

export function getExportUrl(year, metric) {
  const params = new URLSearchParams({
    year: String(year),
    metric,
  });
  return `/api/export?${params.toString()}`;
}

export function formatMetricValue(value, metric) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }
  const num = Number(value);
  switch (metric) {
    case "tree_cover_loss_ha":
      return num.toLocaleString("en-US", { maximumFractionDigits: 0 });
    case "carbon_emissions_mt":
      return num.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
    case "restoration_priority_score":
      return num.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    case "water_stress_index":
      return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    default:
      return num.toLocaleString("en-US");
  }
}

export function formatYoY(yoy) {
  if (yoy === null || yoy === undefined || Number.isNaN(Number(yoy))) {
    return { text: "N/A (base yr)", cls: "neutral" };
  }
  const num = Number(yoy);
  if (num > 0) {
    return { text: `+${num.toFixed(1)}%`, cls: "up" };
  }
  if (num < 0) {
    return { text: `${num.toFixed(1)}%`, cls: "down" };
  }
  return { text: "0.0%", cls: "neutral" };
}
