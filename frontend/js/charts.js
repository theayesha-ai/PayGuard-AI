// Tiny hand-made SVG charts (no external libraries, works offline).
import { esc } from "./ui.js";

const smooth = (pts) => pts.reduce((d, p, i, a) => {
  if (!i) return `M${p[0]},${p[1]}`;
  const q = a[i - 1], cx = (q[0] + p[0]) / 2;
  return d + ` C${cx},${q[1]} ${cx},${p[1]} ${p[0]},${p[1]}`;
}, "");

export function niceMax(v) {
  // 4 equal grid steps with whole-number labels, e.g. max 10 -> steps of 3 -> 12
  const raw = Math.max(1, v) / 4, pow = 10 ** Math.floor(Math.log10(raw)), n = raw / pow;
  const step = Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow);
  return Math.ceil(step) * 4;
}

/** Line chart with area fill + hover tooltip. series = [{name, values, color, area}] */
export function lineChart(host, { labels, series }) {
  const W = 640, H = 250, L = 44, R = 14, T = 12, B = 30;
  const max = niceMax(Math.max(1, ...series.flatMap(s => s.values)));
  const x = (i) => L + (i * (W - L - R)) / Math.max(1, labels.length - 1);
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const every = Math.ceil(labels.length / 8);
  const grid = [0, .25, .5, .75, 1].map(f => {
    const v = Math.round(max * f);
    return `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }).join("");
  const xl = labels.map((l, i) => i % every === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>` : "").join("");
  const paths = series.map((s, k) => {
    const pts = s.values.map((v, i) => [x(i), y(v)]);
    const d = smooth(pts);
    const area = s.area ? `<path d="${d} L${x(labels.length - 1)},${y(0)} L${x(0)},${y(0)} Z" fill="url(#ag${k})" opacity=".9"/>` : "";
    const dots = labels.length <= 14 ? pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="#fff" stroke="${s.color}" stroke-width="2.5"/>`).join("") : "";
    return `<defs><linearGradient id="ag${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".28"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs>${area}<path d="${d}" fill="none" stroke="${s.color}" stroke-width="3" stroke-linecap="round"/>${dots}`;
  }).join("");
  host.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">${grid}${xl}${paths}<line id="cur" y1="${T}" y2="${H - B}" stroke="#4c8fe8" stroke-dasharray="4 4" opacity="0"/><rect id="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/></svg><div class="tip"></div></div>`;
  const svg = host.querySelector("svg"), tip = host.querySelector(".tip"), cur = svg.querySelector("#cur");
  svg.querySelector("#hit").addEventListener("pointermove", (e) => {
    const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(labels.length - 1, Math.round(((px - L) / (W - L - R)) * (labels.length - 1))));
    cur.setAttribute("x1", x(i)); cur.setAttribute("x2", x(i)); cur.setAttribute("opacity", 1);
    tip.innerHTML = `<b>${esc(labels[i])}</b><br>` + series.map(s => `${esc(s.name)}: ${s.values[i]}`).join("<br>");
    tip.style.left = `${(x(i) / W) * 100}%`; tip.style.top = `${(y(Math.max(...series.map(s => s.values[i]))) / H) * 100}%`;
    tip.classList.add("show");
  });
  svg.querySelector("#hit").addEventListener("pointerleave", () => { tip.classList.remove("show"); cur.setAttribute("opacity", 0); });
}

/** Donut. segments = [{value, color}] */
export function donut(host, segments, centerBig, centerSmall) {
  const R = 58, C = 2 * Math.PI * R, total = segments.reduce((a, s) => a + s.value, 0) || 1;
  let off = 0;
  const arcs = segments.map(s => {
    const len = (s.value / total) * C, el = `<circle r="${R}" cx="80" cy="80" fill="none" stroke="${s.color}" stroke-width="20" stroke-dasharray="${Math.max(0, len - 2)} ${C - Math.max(0, len - 2)}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"/>`;
    off += len; return el;
  }).join("");
  host.innerHTML = `<svg viewBox="0 0 160 160" role="img" aria-label="Risk distribution"><circle r="${R}" cx="80" cy="80" fill="none" stroke="var(--line)" stroke-width="20"/>${arcs}
  <text x="80" y="82" text-anchor="middle" font-size="25" font-weight="800" fill="var(--ink)">${esc(centerBig)}</text><text x="80" y="102" text-anchor="middle" font-size="13" fill="var(--muted)">${esc(centerSmall)}</text></svg>`;
}

export function sparkline(values, color) {
  if (values.length < 2) return "";
  const W = 96, H = 38, max = Math.max(1, ...values), min = Math.min(...values);
  const pts = values.map((v, i) => [(i * (W - 4)) / (values.length - 1) + 2, H - 4 - ((v - min) / (max - min || 1)) * (H - 10)]);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${smooth(pts)}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/></svg>`;
}

/** Semi-circle risk gauge, score 0-100. */
export function gauge(score, level) {
  const color = level === "HIGH" ? "var(--danger)" : level === "MEDIUM" ? "var(--warn)" : "var(--safe)";
  const L = Math.PI * 80, filled = (Math.min(100, score) / 100) * L;
  return `<div class="gauge"><svg viewBox="0 0 200 118" role="img" aria-label="Risk score ${score} out of 100">
  <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="var(--line)" stroke-width="16" stroke-linecap="round"/>
  <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="${color}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${filled} ${L}"/>
  <text x="100" y="88" text-anchor="middle" font-size="38" font-weight="800" fill="var(--ink)">${Math.round(score)}</text>
  <text x="100" y="110" text-anchor="middle" font-size="12" fill="var(--muted)">risk score / 100</text></svg></div>`;
}
