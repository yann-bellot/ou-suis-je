function stringToColor(category) {
  let hash = 0;
  for (let i = 0; i < category.length; i++) hash = category.charCodeAt(i) + ((hash << 5) - hash);
  const h = Math.abs(hash);
  if (category.startsWith("Chrome/")) {
    // nuances de vert : hue 95-155
    return `hsl(${95 + (h % 60)}, 52%, 40%)`;
  } else {
    // autres apps : palette sans vert (evite 85-165)
    let hue = h % 280;
    if (hue >= 85) hue += 80;
    return `hsl(${hue}, 58%, 46%)`;
  }
}

const charts = {};
let currentView = "day";
let currentDate = new Date();

function parseISODate(str) {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function fmtDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDuration(seconds) {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.round((total % 3600) / 60);
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}


function renderChart(canvasId, config) {
  const ctx = document.getElementById(canvasId);
  if (charts[canvasId]) {
    charts[canvasId].destroy();
  }
  charts[canvasId] = new Chart(ctx, config);
}

function renderSummary(containerId, items) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";
  for (const item of items) {
    const card = document.createElement("div");
    card.className = "summary-card";
    const label = document.createElement("div");
    label.className = "label";
    label.textContent = item.label;
    const value = document.createElement("div");
    value.className = "value";
    if (item.color) {
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.backgroundColor = item.color;
      value.appendChild(dot);
    }
    value.appendChild(document.createTextNode(item.value));
    card.appendChild(label);
    card.appendChild(value);
    container.appendChild(card);
  }
}

function categorySummaryItems(byCategory, total) {
  const items = [{ label: "Temps actif total", value: formatDuration(total) }];
  for (const [category, seconds] of Object.entries(byCategory).sort((a, b) => b[1] - a[1])) {
    const pct = total > 0 ? Math.round((seconds / total) * 100) : 0;
    items.push({
      label: category,
      value: `${formatDuration(seconds)} (${pct}%)`,
      color: stringToColor(category),
    });
  }
  return items;
}

function renderTopAppsChart(canvasId, byApp) {
  const entries = Object.entries(byApp)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  renderChart(canvasId, {
    type: "bar",
    data: {
      labels: entries.map(([app]) => app),
      datasets: [
        {
          label: "Temps",
          data: entries.map(([, sec]) => Math.round((sec / 60) * 10) / 10),
          backgroundColor: "#2563eb",
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (item) => formatDuration(item.raw * 60),
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: "minutes" },
        },
      },
    },
  });
}

// ---------- Timeline Gantt ----------

let _ganttTooltip = null;

function getGanttTooltip() {
  if (!_ganttTooltip) {
    _ganttTooltip = document.createElement("div");
    _ganttTooltip.style.cssText =
      "position:fixed;display:none;background:#1f2430;color:#fff;padding:8px 12px;" +
      "border-radius:8px;font-size:13px;pointer-events:none;z-index:1000;" +
      "line-height:1.6;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.2);";
    document.body.appendChild(_ganttTooltip);
  }
  return _ganttTooltip;
}

function fmtTime(ts) {
  return new Date(ts * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function renderDayGantt(data) {
  const container = document.getElementById("day-gantt");
  container.innerHTML = "";

  const dayStart = data.day_start;
  const dayDuration = 86400;

  const bar = document.createElement("div");
  bar.style.cssText =
    "position:relative;height:48px;background:#f1f5f9;border-radius:6px;overflow:hidden;border:1px solid #e5e7eb;";

  for (const s of data.timeline) {
    const left = ((s.start - dayStart) / dayDuration) * 100;
    const width = Math.max(0.08, (s.duration / dayDuration) * 100);
    const seg = document.createElement("div");
    seg.style.cssText = `position:absolute;left:${left}%;width:${width}%;height:100%;background:${stringToColor(s.category)};cursor:default;`;

    seg.addEventListener("mouseenter", () => {
      const tt = getGanttTooltip();
      tt.innerHTML =
        `<strong>${s.category}</strong><br>` +
        `${fmtTime(s.start)} → ${fmtTime(s.end)}<br>` +
        `${formatDuration(s.duration)}`;
      tt.style.display = "block";
    });
    seg.addEventListener("mousemove", (e) => {
      const tt = getGanttTooltip();
      tt.style.left = e.clientX + 14 + "px";
      tt.style.top = e.clientY - 70 + "px";
    });
    seg.addEventListener("mouseleave", () => {
      getGanttTooltip().style.display = "none";
    });

    bar.appendChild(seg);
  }
  container.appendChild(bar);

  const labels = document.createElement("div");
  labels.style.cssText = "display:flex;justify-content:space-between;margin-top:5px;";
  for (let h = 0; h <= 24; h += 4) {
    const lbl = document.createElement("span");
    lbl.style.cssText = "font-size:11px;color:#9aa0ac;";
    lbl.textContent = `${String(h).padStart(2, "0")}h`;
    labels.appendChild(lbl);
  }
  container.appendChild(labels);
}

// ---------- Vue Jour ----------

function bucketizeByHour(timeline, dayStart) {
  const buckets = {};
  for (const s of timeline) {
    let start = s.start;
    const end = s.end;
    while (start < end) {
      const hourIndex = Math.floor((start - dayStart) / 3600);
      const hourEnd = dayStart + (hourIndex + 1) * 3600;
      const segEnd = Math.min(end, hourEnd);
      const dur = segEnd - start;
      if (!buckets[s.category]) buckets[s.category] = new Array(24).fill(0);
      buckets[s.category][hourIndex] += dur;
      start = segEnd;
    }
  }
  return buckets;
}

function renderDayTimeline(data) {
  const buckets = bucketizeByHour(data.timeline, data.day_start);
  const labels = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, "0")}h`);
  const datasets = Object.entries(buckets).map(([category, values]) => ({
    label: category,
    data: values.map((v) => Math.round((v / 60) * 10) / 10),
    backgroundColor: stringToColor(category),
  }));

  renderChart("day-timeline", {
    type: "bar",
    data: { labels, datasets },
    options: {
      indexAxis: "y",
      responsive: true,
      plugins: {
        tooltip: {
          callbacks: {
            label: (item) => `${item.dataset.label}: ${formatDuration(item.raw * 60)}`,
          },
        },
      },
      scales: {
        x: { stacked: true, min: 0, max: 60, title: { display: true, text: "minutes / heure" } },
        y: { stacked: true },
      },
    },
  });
}

async function loadDay() {
  const res = await fetch(`/api/day?date=${fmtDate(currentDate)}`);
  const data = await res.json();
  renderSummary("day-summary", categorySummaryItems(data.by_category, data.total));
  renderDayGantt(data);
  renderDayTimeline(data);
  renderTopAppsChart("day-top-apps", data.by_app);
}

// ---------- Vue Semaine ----------

function renderWeekChart(data) {
  const labels = data.days.map((d) =>
    parseISODate(d.date).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" })
  );
  const categories = new Set();
  data.days.forEach((d) => Object.keys(d.by_category).forEach((c) => categories.add(c)));

  const datasets = Array.from(categories).map((category) => ({
    label: category,
    data: data.days.map((d) => Math.round(((d.by_category[category] || 0) / 3600) * 100) / 100),
    backgroundColor: stringToColor(category),
  }));

  renderChart("week-chart", {
    type: "bar",
    data: { labels, datasets },
    options: {
      responsive: true,
      plugins: {
        tooltip: {
          callbacks: {
            label: (item) => `${item.dataset.label}: ${formatDuration(item.raw * 3600)}`,
          },
        },
      },
      scales: {
        x: { stacked: true },
        y: { stacked: true, title: { display: true, text: "heures" } },
      },
    },
  });
}

async function loadWeek() {
  const res = await fetch(`/api/week?date=${fmtDate(currentDate)}`);
  const data = await res.json();
  renderSummary("week-summary", categorySummaryItems(data.by_category, data.total));
  renderWeekChart(data);
  renderTopAppsChart("week-top-apps", data.by_app);
}

// ---------- Vue Mois ----------

function renderMonthHeatmap(data) {
  const container = document.getElementById("month-heatmap");
  container.innerHTML = "";
  const grid = document.createElement("div");
  grid.className = "heatmap-grid";

  ["L", "M", "M", "J", "V", "S", "D"].forEach((h) => {
    const cell = document.createElement("div");
    cell.className = "heatmap-header";
    cell.textContent = h;
    grid.appendChild(cell);
  });

  const firstDate = parseISODate(data.days[0].date);
  const offset = (firstDate.getDay() + 6) % 7; // lundi = 0
  for (let i = 0; i < offset; i++) {
    const cell = document.createElement("div");
    cell.className = "heatmap-cell empty";
    grid.appendChild(cell);
  }

  const maxSeconds = 8 * 3600; // 8h = intensite max
  const today = fmtDate(new Date());
  data.days.forEach((day) => {
    const cell = document.createElement("div");
    cell.className = "heatmap-cell";
    if (day.date === today) cell.classList.add("today");
    const ratio = Math.min(day.total / maxSeconds, 1);
    cell.style.backgroundColor = `rgba(37, 99, 235, ${0.06 + ratio * 0.85})`;
    cell.title = `${day.date}: ${formatDuration(day.total)}`;
    const num = document.createElement("span");
    num.textContent = parseISODate(day.date).getDate();
    cell.appendChild(num);
    grid.appendChild(cell);
  });

  container.appendChild(grid);
}

function renderCategoryPie(byCategory) {
  const entries = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  renderChart("month-category-pie", {
    type: "pie",
    data: {
      labels: entries.map(([c]) => c),
      datasets: [
        {
          data: entries.map(([, sec]) => sec),
          backgroundColor: entries.map(([c]) => stringToColor(c)),
        },
      ],
    },
    options: {
      plugins: {
        tooltip: {
          callbacks: {
            label: (item) => `${item.label}: ${formatDuration(item.raw)}`,
          },
        },
      },
    },
  });
}

async function loadMonth() {
  const res = await fetch(`/api/month?date=${fmtDate(currentDate)}`);
  const data = await res.json();
  renderSummary("month-summary", categorySummaryItems(data.by_category, data.total));
  renderMonthHeatmap(data);
  renderCategoryPie(data.by_category);
  renderTopAppsChart("month-top-apps", data.by_app);
}

// ---------- Navigation ----------

function updatePeriodLabel() {
  const label = document.getElementById("period-label");
  if (currentView === "day") {
    label.textContent = currentDate.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } else if (currentView === "week") {
    const start = new Date(currentDate);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const fmt = (d) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    label.textContent = `Semaine du ${fmt(start)} au ${fmt(end)} ${end.getFullYear()}`;
  } else {
    label.textContent = currentDate.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  }
}

function loadCurrentView() {
  updatePeriodLabel();
  if (currentView === "day") loadDay();
  else if (currentView === "week") loadWeek();
  else loadMonth();
}

function switchView(view) {
  currentView = view;
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("hidden", v.id !== `view-${view}`));
  loadCurrentView();
}

function shiftDate(delta) {
  const d = new Date(currentDate);
  if (currentView === "day") d.setDate(d.getDate() + delta);
  else if (currentView === "week") d.setDate(d.getDate() + delta * 7);
  else d.setMonth(d.getMonth() + delta);
  currentDate = d;
  loadCurrentView();
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => switchView(tab.dataset.view));
});
document.getElementById("prev").addEventListener("click", () => shiftDate(-1));
document.getElementById("next").addEventListener("click", () => shiftDate(1));
document.getElementById("today").addEventListener("click", () => {
  currentDate = new Date();
  loadCurrentView();
});

loadCurrentView();
