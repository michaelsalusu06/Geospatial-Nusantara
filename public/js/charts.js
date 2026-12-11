/**
 * Chart.js 2015–2024 historical trend & 2-province side-by-side comparison graph.
 */

import { formatMetricValue } from "./api.js";

export class TrendChart {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.chart = null;
  }

  render({ primaryDetail, compareDetail, metric, selectedYear, unit }) {
    if (!this.canvas || !primaryDetail) return;

    const years = primaryDetail.timeseries.map((d) => String(d.year));
    const primaryValues = primaryDetail.timeseries.map((d) => d[metric]);

    const datasets = [
      {
        label: primaryDetail.name,
        data: primaryValues,
        borderColor: "#0f766e",
        backgroundColor: compareDetail ? "rgba(15, 118, 110, 0.08)" : "rgba(15, 118, 110, 0.14)",
        borderWidth: 2.5,
        fill: !compareDetail,
        tension: 0.28,
        pointRadius: years.map((y) => (Number(y) === selectedYear ? 6 : 3)),
        pointHoverRadius: 6,
        pointBackgroundColor: years.map((y) => (Number(y) === selectedYear ? "#0f241d" : "#0f766e")),
        pointBorderColor: "#ffffff",
        pointBorderWidth: 1.5,
      },
    ];

    if (compareDetail) {
      const compareValues = compareDetail.timeseries.map((d) => d[metric]);
      datasets.push({
        label: compareDetail.name,
        data: compareValues,
        borderColor: "#6366f1",
        backgroundColor: "rgba(99, 102, 241, 0.08)",
        borderWidth: 2.5,
        borderDash: [6, 3],
        fill: false,
        tension: 0.28,
        pointRadius: years.map((y) => (Number(y) === selectedYear ? 6 : 3)),
        pointHoverRadius: 6,
        pointBackgroundColor: years.map((y) => (Number(y) === selectedYear ? "#312e81" : "#6366f1")),
        pointBorderColor: "#ffffff",
        pointBorderWidth: 1.5,
      });
    }

    if (this.chart) {
      this.chart.destroy();
    }

    this.chart = new Chart(this.canvas.getContext("2d"), {
      type: "line",
      data: {
        labels: years,
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: "index",
          intersect: false,
        },
        plugins: {
          legend: {
            display: Boolean(compareDetail),
            position: "top",
            align: "start",
            labels: {
              usePointStyle: true,
              boxWidth: 8,
              font: { size: 11, weight: "600" },
              color: "#0f241d",
            },
          },
          tooltip: {
            backgroundColor: "rgba(15, 36, 29, 0.94)",
            titleFont: { size: 12, weight: "700" },
            bodyFont: { size: 12 },
            padding: 10,
            callbacks: {
              label: (ctx) => {
                const formatted = formatMetricValue(ctx.parsed.y, metric);
                return ` ${ctx.dataset.label}: ${formatted} ${unit}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: "#6c7f78",
              font: { size: 11 },
            },
          },
          y: {
            beginAtZero: true,
            grid: { color: "#eef2f0" },
            ticks: {
              color: "#6c7f78",
              font: { size: 11 },
              callback: (val) => {
                if (metric === "tree_cover_loss_ha" && Math.abs(val) >= 1000) {
                  return `${(val / 1000).toFixed(0)}k`;
                }
                return val;
              },
            },
          },
        },
      },
    });
  }
}
