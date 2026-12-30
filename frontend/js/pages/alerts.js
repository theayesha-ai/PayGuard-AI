import { api } from "../api.js";
import { esc, fmtDate, tag, toast, $, $$ } from "../ui.js";

const TABS = [["open", "Open"], ["resolved", "Resolved"], ["false_positive", "False positives"], ["", "All"]];

export async function render(root, { refreshBadge, go }) {
  let status = "open";
  root.innerHTML = `<h1 class="page-title">Fraud Alerts</h1><p class="page-sub">Payments the engine blocked or flagged for review. Close each alert once you have checked it.</p>
  <div class="pills" role="tablist" style="margin-bottom:16px">${TABS.map(([k, l]) => `<button role="tab" data-s="${k}" class="${k === status ? "on" : ""}">${l}</button>`).join("")}</div>
  <div class="stack" id="list"></div>`;
  $$(".pills button", root).forEach(b => b.onclick = () => { status = b.dataset.s; $$(".pills button", root).forEach(x => x.classList.toggle("on", x === b)); load(); });

  async function load() {
    try {
      const d = await api.alerts(status);
      $("#list").innerHTML = d.items.length ? d.items.map(a => `<article class="card alert-card ${a.status !== "open" ? "done" : ""}"><div class="sev ${esc(a.severity)}"></div>
        <div class="body"><b>${esc(a.title)}</b><p class="muted" style="margin:3px 0 8px">${fmtDate(a.created_at)} · risk ${a.risk_score.toFixed(1)}% · ${esc(a.transaction_id)}</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${tag(a.severity, a.severity)} ${tag(a.status, a.status.replace("_", " "))} ${a.reasons.slice(0, 3).map(r => `<span class="tag" style="background:var(--bg);color:var(--ink)">${esc(r)}</span>`).join("")}</div></div>
        <div class="acts">${a.status === "open"
          ? `<button class="btn sm" data-a="${a.id}" data-to="resolved">Mark resolved</button><button class="btn ghost sm" data-a="${a.id}" data-to="false_positive">False positive</button>`
          : `<button class="btn ghost sm" data-a="${a.id}" data-to="open">Reopen</button>`}
          <button class="link" data-tx="${esc(a.transaction_id)}">Details</button></div></article>`).join("")
        : `<div class="card empty"><h3>🎉 Nothing here</h3><p>No ${status ? status.replace("_", " ") : ""} alerts right now.</p></div>`;
      $$("[data-a]", root).forEach(b => b.onclick = async () => {
        try { await api.setAlert(b.dataset.a, b.dataset.to); toast("Alert updated"); await load(); refreshBadge(); } catch (ex) { toast(ex.message, true); }
      });
      $$("[data-tx]", root).forEach(b => b.onclick = () => go(`history?q=${encodeURIComponent(b.dataset.tx)}`));
    } catch (ex) { toast(ex.message, true); }
  }
  await load();
}
