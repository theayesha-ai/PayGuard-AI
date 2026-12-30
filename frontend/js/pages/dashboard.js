import { api } from "../api.js";
import { esc, icon, inr, num, fmtDate, merchantLogo, statusTag, toast, $, $$ } from "../ui.js";
import { shield, card } from "../art.js";
import { lineChart, donut, sparkline } from "../charts.js";

const RANGES = [["7d", "7D"], ["30d", "30D"], ["90d", "90D"], ["1y", "1Y"]];
const PROFILES = [  // used by the "Simulate payment" button
  { merchant: "Amazon", merchant_category: "Shopping", amount: 2499, payment_method: "CARD", transactions_last_10_min: 1 },
  { merchant: "Swiggy", merchant_category: "Food", amount: 640, payment_method: "UPI", transactions_last_10_min: 2 },
  { merchant: "IRCTC", merchant_category: "Travel", amount: 3150, payment_method: "NETBANKING", transactions_last_10_min: 1 },
  { merchant: "Unknown merchant", merchant_category: "Electronics", amount: 78000, payment_method: "UPI", transactions_last_10_min: 12, is_new_device: true, is_international: true },
  { merchant: "Crypto Exchange", merchant_category: "Crypto", amount: 54000, payment_method: "CARD", transactions_last_10_min: 6, is_new_device: true },
];

const change = (c, goodWhenUp = true) => {
  if (c == null) return `<span class="chg flat">no prior period</span>`;
  const good = (c >= 0) === goodWhenUp;
  return `<span class="chg ${c === 0 ? "flat" : good ? "up" : "down"}">${c >= 0 ? "↑" : "↓"} ${Math.abs(c)}%</span>`;
};

export async function render(root, { user, go, refreshBadge }) {
  let range = "7d", alive = true;
  root.innerHTML = `
  <section class="banner"><div>
    <h2>Welcome back, ${esc(user.full_name)}! 👋</h2>
    <p id="welcome-sub">Checking your payment security...</p>
    <div class="actions"><button class="btn" id="to-risk">View Security Overview ${icon("arrow")}</button>
    <button class="btn ghost" id="sim">${icon("bolt")} Simulate a payment</button></div></div>
    <div class="art">${shield()}${card()}</div></section>
  <div id="kpis" class="grid g-4"></div>
  <div class="grid g-main" style="margin-top:18px">
    <section class="card"><div class="card-head"><span class="ico">${icon("chart")}</span><h2>Transaction Analytics</h2>
      <span class="right pills" role="group" aria-label="Time range">${RANGES.map(([k, l]) => `<button data-r="${k}" class="${k === range ? "on" : ""}">${l}</button>`).join("")}</span></div>
      <div class="chart-legend"><span><i style="background:#174b8c"></i>All transactions</span><span><i style="background:#cf4435"></i>Flagged (review + blocked)</span></div>
      <div id="line"></div></section>
    <section class="card"><div class="card-head"><span class="ico">${icon("shieldCheck")}</span><h2>Fraud Risk Overview</h2><button class="link right" id="to-risk2">View Details</button></div>
      <div class="donut-wrap"><div id="donut"></div><div class="legend" id="legend"></div></div></section>
  </div>
  <div class="section-kicker section-gap">LATEST ACTIVITY</div>
  <section class="card recent-card"><div class="card-head"><span class="ico">${icon("list")}</span><h2>Recent Transactions</h2><button class="link right" id="to-hist">View All</button></div>
    <div class="table-wrap"><table><thead><tr><th>Date &amp; Time</th><th>Merchant</th><th>Amount</th><th>Status</th><th>Risk Score</th></tr></thead><tbody id="recent"></tbody></table></div></section>
  <div class="dashboard-shortcuts"><button class="shortcut" id="to-prot">${icon("shield")}<span><b>Protection centre</b><small>Check safety tips and scan suspicious messages</small></span>${icon("arrow")}</button>
    <button class="shortcut" id="to-support">${icon("phone")}<span><b>Bank support centre</b><small>Find official bank helplines and complaint channels</small></span>${icon("arrow")}</button></div>`;

  $("#to-risk").onclick = $("#to-risk2").onclick = () => go("risk");
  $("#to-hist").onclick = () => go("history");
  $("#to-prot").onclick = () => go("protection");
  $("#to-support").onclick = () => go("support");
  $$(".pills button", root).forEach(b => b.onclick = () => { range = b.dataset.r; $$(".pills button", root).forEach(x => x.classList.toggle("on", x === b)); load(); });

  $("#sim").onclick = async (e) => {
    const btn = e.currentTarget; btn.disabled = true;
    try {
      const base = PROFILES[Math.floor(Math.random() * PROFILES.length)];
      const r = await api.analyze({ ...base, amount: Math.round(base.amount * (0.8 + Math.random() * 0.4)), location: "Bengaluru" });
      toast(`${base.merchant} ${inr(base.amount)} → ${r.decision} (risk ${Math.round(r.risk_score)})`, r.decision === "BLOCK");
      await load(); refreshBadge();
    } catch (ex) { toast(ex.message, true); } finally { btn.disabled = false; }
  };

  async function load() {
    let d;
    try { d = await api.summary(range); } catch (ex) { toast(ex.message, true); return; }
    if (!alive) return;
    const k = d.kpis, s = d.series;
    const flagged = s.blocked.map((b, i) => b + s.suspicious[i]);
    $("#welcome-sub").textContent = d.open_alerts ? `${d.open_alerts} fraud alert${d.open_alerts > 1 ? "s need" : " needs"} your attention.` : "Your payments are safe with PayGuard AI";
    $("#kpis").innerHTML = [
      ["card", "blue", "Total Transactions", num(k.total.value), change(k.total.change), sparkline(s.total, "#174b8c")],
      ["shieldCheck", "green", "Fraud Blocked", num(k.blocked.value), change(k.blocked.change), sparkline(s.blocked, "#2e9a6a")],
      ["alert", "amber", "Suspicious Activity", num(k.suspicious.value), change(k.suspicious.change, false), sparkline(s.suspicious, "#dd8a1c")],
      ["pie", "tan", "Model Accuracy", d.model.accuracy != null ? (d.model.accuracy * 100).toFixed(1) + "%" : "n/a",
        `<span class="chg flat">on ${esc(d.model.dataset)} data</span>`, ""],
    ].map(([ic, tone, lbl, val, chg, spark]) => `<div class="card kpi"><span class="ic ${tone}">${icon(ic)}</span><span class="lbl">${lbl}</span>
      <div class="row"><div><div class="val">${val}</div>${chg}</div>${spark}</div></div>`).join("");
    $$(".kpi .ic svg", root).forEach((sv, i) => sv.style.stroke = ["#174b8c", "#2e9a6a", "#dd8a1c", "#4c8fe8"][i]);

    lineChart($("#line"), { labels: d.labels, series: [{ name: "Transactions", values: s.total, color: "#174b8c", area: true }, { name: "Flagged", values: flagged, color: "#cf4435" }] });
    const ds = d.distribution, safe = ds.low.pct;
    donut($("#donut"), [{ value: ds.low.count, color: "#2e9a6a" }, { value: ds.medium.count, color: "#dd8a1c" }, { value: ds.high.count, color: "#cf4435" }], safe.toFixed(1) + "%", "Safe");
    $("#legend").innerHTML = [["#2e9a6a", "Low Risk", ds.low], ["#dd8a1c", "Medium Risk", ds.medium], ["#cf4435", "High Risk", ds.high]]
      .map(([c, l, v]) => `<div><i style="background:${c}"></i>${l}<b>${v.pct}%</b></div>`).join("");
    $("#recent").innerHTML = d.recent.length ? d.recent.map(t => `<tr class="click" data-id="${esc(t.id)}"><td>${fmtDate(t.created_at)}</td>
      <td><span class="merchant">${merchantLogo(t.merchant)}${esc(t.merchant)}</span></td><td>${inr(t.amount)}</td><td>${statusTag(t.decision)}</td><td><b>${t.risk_score.toFixed(1)}%</b></td></tr>`).join("")
      : `<tr><td colspan="5" class="empty">No transactions yet</td></tr>`;
    $$("#recent tr.click", root).forEach(tr => tr.onclick = () => go(`history?q=${encodeURIComponent(tr.dataset.id)}`));
  }
  await load();
  return () => { alive = false; };
}
