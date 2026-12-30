import { api } from "../api.js";
import { esc, icon, inr, fmtDate, merchantLogo, statusTag, tag, toast, debounce, drawer, download, copyText, $ } from "../ui.js";
import { resultView } from "../result.js";

export async function render(root, { params }) {
  const state = { q: params.q || "", risk: "", decision: "", page: 1, page_size: 10 };
  root.innerHTML = `<h1 class="page-title">Transaction History</h1><p class="page-sub">Every analyzed payment, saved in the database. Click a row for the full explanation.</p>
  <section class="card">
    <div class="card-head" style="gap:12px">
      <div class="field" style="min-width:240px;flex:1"><label class="sr-only" for="q">Search</label><input id="q" placeholder="Search merchant, ID, city..." value="${esc(state.q)}"></div>
      <select id="risk" aria-label="Risk level" class="field" style="padding:10px;border-radius:11px;border:1.5px solid var(--line);background:var(--bg)"><option value="">All risk levels</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
      <select id="decision" aria-label="Decision" style="padding:10px;border-radius:11px;border:1.5px solid var(--line);background:var(--bg)"><option value="">All decisions</option><option value="allow">Allow</option><option value="review">Review</option><option value="block">Block</option></select>
      <button class="btn ghost" id="csv">${icon("download")} Export CSV</button></div>
    <div class="table-wrap"><table><thead><tr><th>Date &amp; Time</th><th>Merchant</th><th>Method</th><th>Amount</th><th>Risk</th><th>Decision</th><th>Score</th></tr></thead><tbody id="rows"></tbody></table></div>
    <div class="pager"><span class="muted" id="count"></span><span><button class="btn ghost sm" id="prev">Previous</button> <button class="btn ghost sm" id="next">Next</button></span></div>
  </section>`;

  async function load() {
    try {
      const d = await api.transactions(state);
      $("#rows").innerHTML = d.items.length ? d.items.map(t => `<tr class="click" data-id="${esc(t.id)}" tabindex="0"><td>${fmtDate(t.created_at)}</td>
        <td><span class="merchant">${merchantLogo(t.merchant)}${esc(t.merchant)}</span></td><td>${esc(t.payment_method)}</td><td>${inr(t.amount)}</td>
        <td>${tag(t.risk_level, t.risk_level)}</td><td>${statusTag(t.decision)}</td><td><b>${t.risk_score.toFixed(1)}%</b></td></tr>`).join("")
        : `<tr><td colspan="7" class="empty">No transactions match your filters.</td></tr>`;
      const pages = Math.max(1, Math.ceil(d.total / state.page_size));
      $("#count").textContent = `${d.total} transaction${d.total === 1 ? "" : "s"} · page ${state.page} of ${pages}`;
      $("#prev").disabled = state.page <= 1; $("#next").disabled = state.page >= pages;
      root.querySelectorAll("tr.click").forEach(tr => { const open = () => openDetail(tr.dataset.id); tr.onclick = open; tr.onkeydown = (e) => e.key === "Enter" && open(); });
    } catch (ex) { toast(ex.message, true); }
  }
  async function openDetail(id) {
    try {
      const t = await api.transaction(id);
      const d = drawer(`<div class="card-head"><h2>${esc(t.merchant)}</h2><button class="btn ghost sm right" data-close>Close</button></div>
        <p class="muted">${esc(t.id)} · ${esc(t.case_id)} · ${fmtDate(t.created_at)}</p>
        <p style="font-size:28px;font-weight:800;margin:8px 0">${inr(t.amount)} <small class="muted" style="font-size:14px">${esc(t.payment_method)} · ${esc(t.location)}</small></p>
        ${resultView({ ...t, ml_probability: t.ml_probability, recommended_action: "" }, { showAction: false })}
        <p class="sub-h">Incident report</p><pre class="report">${esc(t.report)}</pre>
        <div style="display:flex;gap:8px;margin-top:10px"><button class="btn ghost sm" id="dcp">${icon("copy")} Copy</button><button class="btn ghost sm" id="ddl">${icon("download")} Download</button></div>`);
      $("#dcp", d.el).onclick = () => copyText(t.report); $("#ddl", d.el).onclick = () => download(`${t.case_id}.txt`, t.report);
    } catch (ex) { toast(ex.message, true); }
  }
  const refilter = () => { state.page = 1; load(); };
  $("#q").addEventListener("input", debounce((e) => { state.q = e.target.value.trim(); refilter(); }));
  $("#risk").onchange = (e) => { state.risk = e.target.value; refilter(); };
  $("#decision").onchange = (e) => { state.decision = e.target.value; refilter(); };
  $("#prev").onclick = () => { state.page--; load(); };
  $("#next").onclick = () => { state.page++; load(); };
  $("#csv").onclick = async () => {
    try { const res = await api.exportCsv({ q: state.q, risk: state.risk, decision: state.decision }); download("payguard_transactions.csv", await res.text(), "text/csv"); }
    catch (ex) { toast(ex.message, true); }
  };
  await load();
}
